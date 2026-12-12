import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { FiberCoreOnuConnection } from './entities/fiber-core-onu-connection.entity';
import { FiberCoreOnuConnectionStatus } from './entities/fiber-core-onu-connection-status.entity';
import { FiberCore } from '../cables/entities/fiber-core.entity';
import { Onu } from '../onus/entities/onu.entity';
import { CreateFiberCoreOnuConnectionDto } from './dto/create-fiber-core-onu-connection.dto';
import { FiberCoreConnectionService } from '../fiber-core-connection/fiber-core-connection.service';
import { OnuPort } from '../onus/entities/onu-port.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { BulkFiberCoreOnuConnectionDto } from './dto/bulk-fiber-core-onu-connection.dto';
import { UpdateFiberCoreOnuConnectionDto } from './dto/update-fiber-core-onu-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';

@Injectable()
export class FiberCoreOnuConnectionsService {
 constructor(
    private readonly dataSource: DataSource,
    private readonly fiberCoreConnectionService: FiberCoreConnectionService,

  ) {}

  // ========================================================
  // Helper: Get Status
  // ========================================================

  private async getStatus(
    code: string,
    manager: EntityManager,
  ): Promise<FiberCoreOnuConnectionStatus> {

    const statusRepo = manager.getRepository(FiberCoreOnuConnectionStatus);

    const status = await statusRepo.findOne({
      where: {
        code,
      },
    });

    if (!status) {
      throw new NotFoundException(
        `Fiber core ONU connection status "${code}" not found.`,
      );
    }

    return status;
  }

  // ========================================================
  // Create
  // ========================================================

  async create(
    dto: CreateFiberCoreOnuConnectionDto,
  ): Promise<FiberCoreOnuConnection> {
    return this.dataSource.transaction((manager) =>
      this.createInternal(dto, manager),
    );
  }
  
  private async createInternal(
    dto: CreateFiberCoreOnuConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreOnuConnection> {

      const connectionRepo = manager.getRepository(FiberCoreOnuConnection);
      const fiberCoreRepo = manager.getRepository(FiberCore);
      const onuPortRepo = manager.getRepository(OnuPort);

      // --------------------------------------------------
      // Find Fiber Core
      // --------------------------------------------------

      const fiberCore = await fiberCoreRepo.findOne({
        where: {
          id: dto.fiberCoreId,
        },
        relations: {
          fiberCable: {
            asset: true,
          },
          status: true,
        },
      });

      if (!fiberCore) {
        throw new NotFoundException(
          `Fiber Core with ID ${dto.fiberCoreId} not found.`,
        );
      }

      // --------------------------------------------------
      // Find ONU Port
      // --------------------------------------------------

      const onuPort = await onuPortRepo.findOne({
        where: {
          id: dto.onuPortId,
        },
        relations: {
          onu: {
            asset: {
              assetType: true,
            },
            customer: true,
          },
        },
      });

      if (!onuPort) {
        throw new NotFoundException(
          `ONU port with ID ${dto.onuPortId} not found.`,
        );
      }

      // --------------------------------------------------
      // Validate ONU Asset Type
      // --------------------------------------------------

      if (
        onuPort.onu?.asset?.assetType?.qualifier?.trim().toUpperCase() !==
        'ONU'
      ) {
        throw new BadRequestException(
          `Port "${dto.onuPortId}" does not belong to a valid ONU.`,
        );
      }

      // --------------------------------------------------
      // Validate Core Side
      // --------------------------------------------------

      await this.fiberCoreConnectionService.validateCoreSideAvailable(
        dto.fiberCoreId,
        dto.fiberCoreSide,
        manager,
      );

      // --------------------------------------------------
      // Find Active Status
      // --------------------------------------------------

      const activeStatus = await this.getStatus('ACTIVE', manager);

      // --------------------------------------------------
      // Check ONU Port Already Connected
      // --------------------------------------------------

      const existingPortConnection = await connectionRepo.findOne({
        where: {
          onuPortId: dto.onuPortId,
          statusId: activeStatus.id,
        },
      });

      if (existingPortConnection) {
        throw new BadRequestException(
          `ONU port "${dto.onuPortId}" is already connected to an active fiber core.`,
        );
      }

      // --------------------------------------------------
      // Create Connection
      // --------------------------------------------------

      const connection = connectionRepo.create({
        fiberCoreId: dto.fiberCoreId,
        fiberCore,
        fiberCoreSide: dto.fiberCoreSide,

        onuPortId: dto.onuPortId,
        onuPort,

        description: dto.description ?? null,

        statusId: activeStatus.id,
        status: activeStatus,
      });

      const savedConnection = await connectionRepo.save(connection);

      // --------------------------------------------------
      // Update Core Status
      // --------------------------------------------------

      await this.fiberCoreConnectionService.updateCoreStatus(
        dto.fiberCoreId,
        manager,
      );

      // --------------------------------------------------
      // Return Complete Connection
      // --------------------------------------------------

      const result = await connectionRepo.findOne({
        where: {
          id: savedConnection.id,
        },
        relations: {
          status: true,

          onuPort: {
            onu: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
              customer: true,
            },
          },

          fiberCore: {
            fiberCable: {
              asset: true,
            },
            status: true,
          },
        },
      });

      if (!result) {
        throw new NotFoundException(
          `Fiber core ONU connection with ID ${savedConnection.id} not found after creation.`,
        );
      }

      return result;
    
  }


  // ========================================================
  // Update
  // ========================================================

  async update(
    id: string,
    dto: UpdateFiberCoreOnuConnectionDto,
  ): Promise<FiberCoreOnuConnection> {
    return this.dataSource.transaction(async (manager) => {
      return this.updateInternal(id, dto, manager);
    });
  }

  private async updateInternal(
    id: string,
    dto: UpdateFiberCoreOnuConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreOnuConnection> {
    const connectionRepo = manager.getRepository(
      FiberCoreOnuConnection,
    );

    const fiberCoreRepo = manager.getRepository(FiberCore);
    const onuPortRepo = manager.getRepository(OnuPort);

    // 1. Find existing connection
    const connection = await connectionRepo.findOne({
      where: { id },
      relations: {
        status: true,
        fiberCore: true,
        onuPort: {
          onu: {
            asset: {
              assetType: true,
            },
            customer: true,
          },
        },
      },
    });

    if (!connection) {
      throw new NotFoundException(
        `Fiber core ONU connection with ID ${id} not found.`,
      );
    }

    const oldFiberCoreId = connection.fiberCoreId;

    const activeStatus = await this.getStatus('ACTIVE', manager);

    if (connection.statusId !== activeStatus.id) {
      throw new BadRequestException(
        'Only active connections can be updated.',
      );
    }

    // 2. Resolve target Fiber Core
    const targetFiberCoreId =
      dto.fiberCoreId ?? connection.fiberCoreId;

    const targetFiberCoreSide =
      dto.fiberCoreSide ?? connection.fiberCoreSide;

    const targetFiberCore =
      targetFiberCoreId === connection.fiberCoreId
        ? connection.fiberCore
        : await fiberCoreRepo.findOne({
            where: { id: targetFiberCoreId },
            relations: {
              fiberCable: {
                asset: true,
              },
              status: true,
            },
          });

    if (!targetFiberCore) {
      throw new NotFoundException(
        `Fiber Core with ID ${targetFiberCoreId} not found.`,
      );
    }

    // 3. Resolve target ONU Port
    const targetOnuPortId =
      dto.onuPortId ?? connection.onuPortId;

    const targetOnuPort =
      targetOnuPortId === connection.onuPortId
        ? connection.onuPort
        : await onuPortRepo.findOne({
            where: { id: targetOnuPortId },
            relations: {
              onu: {
                asset: {
                  assetType: true,
                },
                customer: true,
              },
            },
          });

    if (!targetOnuPort) {
      throw new NotFoundException(
        `ONU port ${targetOnuPortId} not found.`,
      );
    }

    if (
      targetOnuPort.onu?.asset?.assetType?.qualifier
        ?.trim()
        .toUpperCase() !== 'ONU'
    ) {
      throw new BadRequestException(
        `Port ${targetOnuPortId} does not belong to a valid ONU.`,
      );
    }

    // 4. Validate Fiber Core side availability
    const coreSideChanged =
      targetFiberCoreId !== connection.fiberCoreId ||
      targetFiberCoreSide !== connection.fiberCoreSide;

    if (coreSideChanged) {
      await this.fiberCoreConnectionService.validateCoreSideAvailable(
        targetFiberCoreId,
        targetFiberCoreSide,
        manager,
        {
          excludeOnuConnectionIds: [id],
        },
      );
    }

    // 5. Validate ONU port availability
    const onuPortChanged =
      targetOnuPortId !== connection.onuPortId;

    if (onuPortChanged) {
      const existingConnection = await connectionRepo
        .createQueryBuilder('connection')
        .where('connection.onuPortId = :onuPortId', {
          onuPortId: targetOnuPortId,
        })
        .andWhere('connection.statusId = :statusId', {
          statusId: activeStatus.id,
        })
        .andWhere('connection.id != :id', { id })
        .getOne();

      if (existingConnection) {
        throw new BadRequestException(
          `ONU port ${targetOnuPortId} is already connected.`,
        );
      }
    }

    // 6. Update connection
    connection.fiberCoreId = targetFiberCoreId;
    connection.fiberCore = targetFiberCore;
    connection.fiberCoreSide = targetFiberCoreSide;

    connection.onuPortId = targetOnuPortId;
    connection.onuPort = targetOnuPort;

    if (dto.description !== undefined) {
      connection.description = dto.description;
    }

    const updatedConnection = await connectionRepo.save(connection);

    // 7. Recalculate Fiber Core status
    if (oldFiberCoreId !== targetFiberCoreId) {
      await this.fiberCoreConnectionService.updateCoreStatus(
        oldFiberCoreId,
        manager,
      );
    }

    await this.fiberCoreConnectionService.updateCoreStatus(
      targetFiberCoreId,
      manager,
    );

    // 8. Return complete connection
    const result = await connectionRepo.findOne({
      where: {
        id: updatedConnection.id,
      },
      relations: {
        status: true,
        onuPort: {
          onu: {
            asset: {
              assetType: true,
              lifecycleStatus: true,
              condition: true,
              site: true,
            },
            customer: true,
          },
        },
        fiberCore: {
          fiberCable: {
            asset: true,
          },
          status: true,
        },
      },
    });

    if (!result) {
      throw new NotFoundException(
        `Fiber core ONU connection with ID ${id} not found after update.`,
      );
    }

    return result;
  }

  // ========================================================
  // Create & update the connection in transaction
  // ========================================================


  async bulkUpsert(
    dto: BulkFiberCoreOnuConnectionDto,
  ): Promise<BulkUpsertResponseDto<FiberCoreOnuConnection>> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(FiberCoreOnuConnection);
      const activeStatus = await this.getStatus('ACTIVE', manager);

      const updates = dto.updates ?? [];
      const creates = dto.creates ?? [];

      if (!updates.length && !creates.length) {
        throw new BadRequestException(
          'At least one update or create operation is required.',
        );
      }

      const updateIds = updates.map((item) => item.id);

      if (new Set(updateIds).size !== updateIds.length) {
        throw new BadRequestException(
          'Duplicate connection IDs found in updates.',
        );
      }

      // Load existing connections
      const existingConnections = await connectionRepo.find({
        where: updateIds.map((id) => ({ id })),
        relations: {
          status: true,
        },
      });

      if (existingConnections.length !== updates.length) {
        throw new NotFoundException(
          'One or more connections to update were not found.',
        );
      }

      const existingById = new Map(
        existingConnections.map((connection) => [
          connection.id,
          connection,
        ]),
      );

      // Validate active connections
      for (const item of updates) {
        const existing = existingById.get(item.id);

        if (!existing) {
          throw new NotFoundException(
            `Connection ${item.id} not found.`,
          );
        }

        if (existing.status.code !== 'ACTIVE') {
          throw new BadRequestException(
            `Connection ${item.id} is not active.`,
          );
        }
      }

      // Build final target values for updated connections
      const targets = updates.map((item) => {
        const existing = existingById.get(item.id)!;

        return {
          id: item.id,
          fiberCoreId: item.fiberCoreId ?? existing.fiberCoreId,
          fiberCoreSide: item.fiberCoreSide ?? existing.fiberCoreSide,
          onuPortId: item.onuPortId ?? existing.onuPortId,
        };
      });

      // Prevent multiple connections targeting the same ONU port
      const targetPortIds = targets.map((item) => item.onuPortId);

      if (new Set(targetPortIds).size !== targetPortIds.length) {
        throw new BadRequestException(
          'Multiple updates target the same ONU port.',
        );
      }

      // Validate ONU ports and core-side occupancy
      const onuPortRepo = manager.getRepository(OnuPort);
      const fiberCoreRepo = manager.getRepository(FiberCore);

      for (const target of targets) {
        const onuPort = await onuPortRepo.findOne({
          where: { id: target.onuPortId },
          relations: {
            onu: {
              asset: {
                assetType: true,
              },
            },
          },
        });

        if (!onuPort) {
          throw new NotFoundException(
            `ONU port ${target.onuPortId} not found.`,
          );
        }

        if (
          onuPort.onu?.asset?.assetType?.qualifier?.trim().toUpperCase() !==
          'ONU'
        ) {
          throw new BadRequestException(
            `Port ${target.onuPortId} does not belong to a valid ONU.`,
          );
        }

        const fiberCore = await fiberCoreRepo.findOne({
          where: { id: target.fiberCoreId },
        });

        if (!fiberCore) {
          throw new NotFoundException(
            `Fiber Core ${target.fiberCoreId} not found.`,
          );
        }

        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          target.fiberCoreId,
          target.fiberCoreSide,
          manager,
          {
            excludeOnuConnectionIds: updateIds,
          },
        );
      }

      // Check target ONU ports against active connections
      // outside the update group.
      for (const target of targets) {
        const occupied = await connectionRepo
          .createQueryBuilder('connection')
          .where('connection.onuPortId = :onuPortId', {
            onuPortId: target.onuPortId,
          })
          .andWhere('connection.statusId = :statusId', {
            statusId: activeStatus.id,
          })
          .andWhere('connection.id NOT IN (:...updateIds)', {
            updateIds,
          })
          .getOne();

        if (occupied) {
          throw new BadRequestException(
            `ONU port ${target.onuPortId} is already connected.`,
          );
        }
      }

      // Apply updates
      const affectedCoreIds = new Set<string>();

      for (const item of updates) {
        const connection = existingById.get(item.id)!;

        affectedCoreIds.add(connection.fiberCoreId);

        const targetById = new Map(
          targets.map((target) => [target.id, target]),
        );

        const target = targets.find((t) => t.id === item.id)!;

        connection.fiberCoreId = target.fiberCoreId;
        connection.fiberCoreSide = target.fiberCoreSide;
        connection.onuPortId = target.onuPortId;

        if (item.description !== undefined) {
          connection.description = item.description;
        }

        affectedCoreIds.add(target.fiberCoreId);

        await connectionRepo.save(connection);
      }

      // Recalculate affected cores after updates
      for (const coreId of affectedCoreIds) {
        await this.fiberCoreConnectionService.updateCoreStatus(
          coreId,
          manager,
        );
      }

      // Create new connections after updates
      const created: FiberCoreOnuConnection[] = [];

      for (const createDto of creates) {
        created.push(await this.createInternal(createDto, manager));
      }

      // Reload updated rows with complete relations
      const updated = updates.length
        ? await connectionRepo.find({
            where: updateIds.map((id) => ({ id })),
            relations: {
              status: true,
              onuPort: {
                onu: {
                  asset: {
                    assetType: true,
                    lifecycleStatus: true,
                    condition: true,
                    site: true,
                  },
                  customer: true,
                },
              },
              fiberCore: {
                fiberCable: {
                  asset: true,
                },
                status: true,
              },
            },
          })
        : [];

      const updatedById = new Map(
        updated.map((connection) => [connection.id, connection]),
      );

      const orderedUpdated = updates
        .map((item) => updatedById.get(item.id))
        .filter(
          (connection): connection is FiberCoreOnuConnection =>
            connection !== undefined,
        );

        return {
          updatedCount: orderedUpdated.length,
          createdCount: created.length,
          updated: orderedUpdated,
          created,
        };
    });
  }


  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<FiberCoreOnuConnection[]> {

    return this.dataSource
      .getRepository(FiberCoreOnuConnection)
      .find({
        relations: {
          status: true,

          onuPort: {
            onu: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
              customer: true,
            },
          },

          fiberCore: {
            fiberCable: {
              asset: true,
            },
            status: true,
          },
        },

        order: {
          createdAt: 'DESC',
        },
      });
  }

  // ========================================================
  // Find One
  // ========================================================

  async findOne(
    id: string,
  ): Promise<FiberCoreOnuConnection> {

    const connection = await this.dataSource
        .getRepository(FiberCoreOnuConnection)
        .findOne({
          where: {
            id,
          },

          relations: {
            status: true,

            onuPort: {
              onu: {
                asset: {
                  assetType: true,
                  lifecycleStatus: true,
                  condition: true,
                  site: true,
                },
                customer: true,
              },
            },

            fiberCore: {
              fiberCable: {
                asset: true,
              },
              status: true,
            },
          },
        });

    if (!connection) {
      throw new NotFoundException(
        `Fiber core ONU connection with ID ${id} not found.`,
      );
    }

    return connection;
  }

  // ========================================================
  // Find By ONU Port
  // ========================================================

  async findByOnuPort(
    onuPortId: string,
  ): Promise<FiberCoreOnuConnection[]> {
    return this.dataSource
      .getRepository(FiberCoreOnuConnection)
      .find({
        where: {
          onuPortId,
        },
        relations: {
          status: true,
          onuPort: {
            onu: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
              customer: true,
            },
          },
          fiberCore: {
            fiberCable: {
              asset: true,
            },
            status: true,
          },
        },
        order: {
          createdAt: 'DESC',
        },
      });
  }


  // ========================================================
  // Remove
  // ========================================================

  async remove(id: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreOnuConnection,
      );

      // 1. Find existing connection
      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          onuPort: true,
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core ONU connection with ID ${id} not found.`,
        );
      }

      // 2. Store Fiber Core ID
      const oldFiberCoreId = connection.fiberCoreId;

      // 3. Delete connection
      await connectionRepo.remove(connection);

      // 4. Recalculate Fiber Core status
      await this.fiberCoreConnectionService.updateCoreStatus(
        oldFiberCoreId,
        manager,
      );
    });
  }
}