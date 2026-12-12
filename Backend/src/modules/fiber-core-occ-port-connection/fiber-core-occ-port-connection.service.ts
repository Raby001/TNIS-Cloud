import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FiberCoreOccPortConnection } from './entities/fiber-core-occ-port-connection.entity';
import { FiberCoreOccPortConnectionStatus } from './entities/fiber-core-occ-port-connection-status.entity';
import { OccPort } from '../occs/entities/occ-port.entity';
import { FiberCore } from '../cables/entities/fiber-core.entity';
import { CreateFiberCoreOccPortConnectionDto } from './dto/create-fiber-core-occ-port-connection.dto';
import { Occ } from '../occs/entities/occ.entity';
import { FiberCoreConnectionService } from '../fiber-core-connection/fiber-core-connection.service';
import { UpdateFiberCoreOccPortConnectionDto } from './dto/update-fiber-core-occ-port-connection.dto';
import { BulkFiberCoreOccPortConnectionDto, BulkUpdateFiberCoreOccPortConnectionItemDto } from './dto/bulk-fiber-core-occ-port-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';

@Injectable()
export class FiberCoreOccPortConnectionService {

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
  ): Promise<FiberCoreOccPortConnectionStatus> {

    const statusRepo = manager.getRepository(FiberCoreOccPortConnectionStatus);

    const status = await statusRepo.findOne({
      where: {
        code,
      },
    });

    if (!status) {
      throw new NotFoundException(
        `Fiber core OCC port connection status "${code}" not found.`,
      );
    }

    return status;
  }

  // ========================================================
  // Helper: increment the portcount
  // ========================================================

  private async incrementOccUsedPortCount(
    occAssetId: string,
    manager: EntityManager,
  ): Promise<void> {

    const occRepository = manager.getRepository(Occ);

    const occ = await occRepository.findOne({
      where: {
        assetId: occAssetId,
      },
    });

    if (!occ) {
      throw new NotFoundException(
        `OCC with Asset ID ${occAssetId} not found.`,
      );
    }

    if (
      occ.portCount !== null &&
      occ.usedPortCount >= occ.portCount
    ) {
      throw new BadRequestException(
        `OCC with Asset ID ${occAssetId} has no available ports.`,
      );
    }

    occ.usedPortCount += 1;

    await occRepository.save(occ);
  }

  // ========================================================
  // Helper: decrement the portcount
  // ========================================================

  private async decrementOccUsedPortCount(
    occAssetId: string,
    manager: EntityManager,
  ): Promise<void> {

    const occRepository = manager.getRepository(Occ);

    const occ = await occRepository.findOne({
      where: {
        assetId: occAssetId,
      },
    });

    if (!occ) {
      throw new NotFoundException(
        `OCC with Asset ID ${occAssetId} not found.`,
      );
    }

    if (occ.usedPortCount <= 0) {
      throw new BadRequestException(
        `OCC with Asset ID ${occAssetId} has an invalid used port count.`,
      );
    }

    occ.usedPortCount -= 1;

    await occRepository.save(occ);
  }

  // ========================================================
  // Create
  // ========================================================

  
  async create(
    dto: CreateFiberCoreOccPortConnectionDto,
  ): Promise<FiberCoreOccPortConnection> {
    return this.dataSource.transaction(async (manager) => {
      return this.createInternal(dto, manager);
    });
  }

  // ========================================================
  // Create Internal
  // ========================================================

  private async createInternal(
    dto: CreateFiberCoreOccPortConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreOccPortConnection> {
    const connectionRepo = manager.getRepository(
      FiberCoreOccPortConnection,
    );

    const fiberCoreRepo = manager.getRepository(FiberCore);
    const occPortRepo = manager.getRepository(OccPort);

    // --------------------------------------------------
    // 1. Find Fiber Core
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
    // 2. Find OCC Port
    // --------------------------------------------------

    const occPort = await occPortRepo.findOne({
      where: {
        id: dto.occPortId,
      },
      relations: {
        occ: {
          asset: {
            assetType: true,
            lifecycleStatus: true,
            condition: true,
            site: true,
          },
        },
      },
    });

    if (!occPort) {
      throw new NotFoundException(
        `OCC port with ID ${dto.occPortId} not found.`,
      );
    }

    // --------------------------------------------------
    // 3. Validate OCC
    // --------------------------------------------------

    if (!occPort.occ) {
      throw new BadRequestException(
        `OCC port ${dto.occPortId} is not associated with an OCC.`,
      );
    }

    if (
      occPort.occ.asset?.assetType?.qualifier
        ?.trim()
        .toUpperCase() !== 'OCC'
    ) {
      throw new BadRequestException(
        `Asset "${occPort.occAssetId}" is not an OCC asset.`,
      );
    }

    // --------------------------------------------------
    // 4. Validate Fiber Core Side
    // --------------------------------------------------

    await this.fiberCoreConnectionService.validateCoreSideAvailable(
      dto.fiberCoreId,
      dto.fiberCoreSide,
      manager,
    );

    // --------------------------------------------------
    // 5. Find Active Status
    // --------------------------------------------------

    const activeStatus = await this.getStatus(
      'ACTIVE',
      manager,
    );

    // --------------------------------------------------
    // 6. Check OCC Port Availability
    // --------------------------------------------------

    const existingConnection = await connectionRepo.findOne({
      where: {
        occPortId: dto.occPortId,
        statusId: activeStatus.id,
      },
    });

    if (existingConnection) {
      throw new BadRequestException(
        `OCC port ${occPort.portNumber} is already connected.`,
      );
    }

    // --------------------------------------------------
    // 7. Create Connection
    // --------------------------------------------------

    const connection = connectionRepo.create({
      fiberCoreId: dto.fiberCoreId,
      fiberCore,

      fiberCoreSide: dto.fiberCoreSide,

      occPortId: dto.occPortId,
      occPort,

      statusId: activeStatus.id,
      status: activeStatus,

      description: dto.description ?? null,
    });

    const savedConnection = await connectionRepo.save(connection);

    // --------------------------------------------------
    // 8. Update OCC Used Port Count
    // --------------------------------------------------

    await this.incrementOccUsedPortCount(
      occPort.occAssetId,
      manager,
    );

    // --------------------------------------------------
    // 9. Update Fiber Core Status
    // --------------------------------------------------

    await this.fiberCoreConnectionService.updateCoreStatus(
      dto.fiberCoreId,
      manager,
    );

    // --------------------------------------------------
    // 10. Return Complete Connection
    // --------------------------------------------------

    const result = await connectionRepo.findOne({
      where: {
        id: savedConnection.id,
      },
      relations: {
        status: true,

        occPort: {
          occ: {
            asset: {
              assetType: true,
              lifecycleStatus: true,
              condition: true,
              site: true,
            },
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
        `Fiber core OCC port connection with ID ${savedConnection.id} not found after creation.`,
      );
    }

    return result;
  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<FiberCoreOccPortConnection[]> {

    return this.dataSource
      .getRepository(FiberCoreOccPortConnection)
      .find({
        relations: {
          status: true,

          occPort: {
            occ: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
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
  // Find By OCC Port
  // ========================================================

  async findByOccPort(
    occPortId: string,
  ): Promise<FiberCoreOccPortConnection[]> {

    return this.dataSource
      .getRepository(FiberCoreOccPortConnection)
      .find({
        where: {
          occPortId,
        },

        relations: {
          status: true,

          occPort: {
            occ: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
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
  ): Promise<FiberCoreOccPortConnection> {

    const connection =
      await this.dataSource
        .getRepository(FiberCoreOccPortConnection)
        .findOne({
          where: {
            id,
          },

          relations: {
            status: true,

            occPort: {
              occ: {
                asset: {
                  assetType: true,
                  lifecycleStatus: true,
                  condition: true,
                  site: true,
                },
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
        `Fiber core OCC port connection with ID ${id} not found.`,
      );
    }

    return connection;
  }

  // ========================================================
  // Remove
  // ========================================================

  async remove(id: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreOccPortConnection,
      );

      // --------------------------------------------------
      // 1. Find Existing Connection
      // --------------------------------------------------

      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          occPort: {
            occ: true,
          },
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core OCC port connection with ID ${id} not found.`,
        );
      }

      // --------------------------------------------------
      // 2. Store Original Information
      // --------------------------------------------------

      const oldFiberCoreId = connection.fiberCoreId;
      const oldOccAssetId = connection.occPort.occAssetId;

      const activeStatus = await this.getStatus('ACTIVE', manager);

      const wasActive = connection.statusId === activeStatus.id;

      // --------------------------------------------------
      // 3. Delete Connection
      // --------------------------------------------------

      await connectionRepo.remove(connection);

      // --------------------------------------------------
      // 4. Update OCC Used Port Count
      // --------------------------------------------------

      if (wasActive) {
        await this.decrementOccUsedPortCount(
          oldOccAssetId,
          manager,
        );
      }

      // --------------------------------------------------
      // 5. Recalculate Fiber Core Status
      // --------------------------------------------------

      await this.fiberCoreConnectionService.updateCoreStatus(
        oldFiberCoreId,
        manager,
      );
    });
  }

  // ========================================================
  // Update
  // ========================================================

  async update(
    id: string,
    dto: UpdateFiberCoreOccPortConnectionDto,
  ): Promise<FiberCoreOccPortConnection> {
    return this.dataSource.transaction(async (manager) => {
      return this.updateInternal(id, dto, manager);
    });
  }

  private async updateInternal(
    id: string,
    dto: UpdateFiberCoreOccPortConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreOccPortConnection> {

      const connectionRepo = manager.getRepository(
        FiberCoreOccPortConnection,
      );

      const fiberCoreRepo = manager.getRepository(FiberCore);
      const occPortRepo = manager.getRepository(OccPort);

      // --------------------------------------------------
      // 1. Find Existing Connection
      // --------------------------------------------------

      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          occPort: {
            occ: true,
          },
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core OCC port connection with ID ${id} not found.`,
        );
      }
      const oldFiberCoreId = connection.fiberCoreId;

      const activeStatus = await this.getStatus('ACTIVE', manager);

      if (connection.statusId !== activeStatus.id) {
        throw new BadRequestException(
          `Only active connections can be updated.`,
        );
      }

      // --------------------------------------------------
      // 2. Resolve Target Fiber Core
      // --------------------------------------------------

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

      // --------------------------------------------------
      // 3. Resolve Target OCC Port
      // --------------------------------------------------

      const targetOccPortId =
        dto.occPortId ?? connection.occPortId;

      const targetOccPort =
        targetOccPortId === connection.occPortId
          ? connection.occPort
          : await occPortRepo.findOne({
              where: { id: targetOccPortId },
              relations: {
                occ: {
                  asset: {
                    assetType: true,
                  },
                },
              },
            });

      if (!targetOccPort) {
        throw new NotFoundException(
          `OCC port with ID ${targetOccPortId} not found.`,
        );
      }

      if (!targetOccPort.occ) {
        throw new BadRequestException(
          `OCC port ${targetOccPortId} is not associated with an OCC.`,
        );
      }

      if (
        targetOccPort.occ.asset?.assetType?.qualifier
          ?.trim()
          .toUpperCase() !== 'OCC'
      ) {
        throw new BadRequestException(
          `Asset "${targetOccPort.occAssetId}" is not an OCC asset.`,
        );
      }

      // --------------------------------------------------
      // 4. Check Fiber Core Side Availability
      // --------------------------------------------------

      const coreSideChanged =
        targetFiberCoreId !== connection.fiberCoreId ||
        targetFiberCoreSide !== connection.fiberCoreSide;

      if (coreSideChanged) {
        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          targetFiberCoreId,
          targetFiberCoreSide,
          manager,
        );
      }

      // --------------------------------------------------
      // 5. Check Target OCC Port Availability
      // --------------------------------------------------

      const occPortChanged =
        targetOccPortId !== connection.occPortId;

      if (occPortChanged) {
        const existingConnection = await connectionRepo
          .createQueryBuilder('connection')
          .where('connection.occPortId = :occPortId', {
            occPortId: targetOccPortId,
          })
          .andWhere('connection.statusId = :statusId', {
            statusId: activeStatus.id,
          })
          .andWhere('connection.id != :id', { id })
          .getOne();

        if (existingConnection) {
          throw new BadRequestException(
            `OCC port ${targetOccPort.portNumber} is already connected.`,
          );
        }
      }

      // --------------------------------------------------
      // 6. Update OCC Used Port Count
      // --------------------------------------------------

      const oldOccAssetId = connection.occPort.occAssetId;
      const newOccAssetId = targetOccPort.occAssetId;

      if (oldOccAssetId !== newOccAssetId) {
        await this.decrementOccUsedPortCount(
          oldOccAssetId,
          manager,
        );

        await this.incrementOccUsedPortCount(
          newOccAssetId,
          manager,
        );
      }

      // --------------------------------------------------
      // 7. Update Connection
      // --------------------------------------------------

      connection.fiberCoreId = targetFiberCoreId;
      connection.fiberCore = targetFiberCore;
      connection.fiberCoreSide = targetFiberCoreSide;

      connection.occPortId = targetOccPortId;
      connection.occPort = targetOccPort;

      if (dto.description !== undefined) {
        connection.description = dto.description;
      }

      const updatedConnection = await connectionRepo.save(connection);

      // --------------------------------------------------
      // 8. Recalculate Fiber Core Status
      // --------------------------------------------------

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

      // --------------------------------------------------
      // 9. Return Complete Connection
      // --------------------------------------------------

      const result = await connectionRepo.findOne({
        where: {
          id: updatedConnection.id,
        },
        relations: {
          status: true,

          occPort: {
            occ: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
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
          `Fiber core OCC port connection with ID ${id} not found after update.`,
        );
      }

      return result;

  }


  // ========================================================
  // Bulk Create + Update
  // ========================================================

  async bulkUpsert(
    dto: BulkFiberCoreOccPortConnectionDto,
  ): Promise<BulkUpsertResponseDto<FiberCoreOccPortConnection>> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreOccPortConnection,
      );
      const fiberCoreRepo = manager.getRepository(FiberCore);
      const occPortRepo = manager.getRepository(OccPort);
      const occRepo = manager.getRepository(Occ);

      const updates = dto.updates ?? [];
      const creates = dto.creates ?? [];

      if (updates.length === 0 && creates.length === 0) {
        throw new BadRequestException(
          'At least one update or create operation is required.',
        );
      }

      // --------------------------------------------------
      // 1. Validate duplicate update IDs
      // --------------------------------------------------

      const updateIds = updates.map((item) => item.id);

      if (new Set(updateIds).size !== updateIds.length) {
        throw new BadRequestException(
          'Duplicate connection IDs are not allowed in updates.',
        );
      }

      // --------------------------------------------------
      // 2. Load and resolve all updates
      // --------------------------------------------------

      const activeStatus = await this.getStatus('ACTIVE', manager);

      const resolvedUpdates: Array<{
        item: BulkUpdateFiberCoreOccPortConnectionItemDto;
        connection: FiberCoreOccPortConnection;
        targetFiberCore: FiberCore;
        targetFiberCoreId: string;
        targetFiberCoreSide: FiberCoreOccPortConnection['fiberCoreSide'];
        targetOccPort: OccPort;
        targetOccPortId: string;
      }> = [];

      for (const item of updates) {
        const connection = await connectionRepo.findOne({
          where: { id: item.id },
          relations: {
            status: true,
            fiberCore: true,
            occPort: {
              occ: true,
            },
          },
        });

        if (!connection) {
          throw new NotFoundException(
            `Fiber core OCC port connection with ID ${item.id} not found.`,
          );
        }

        if (connection.statusId !== activeStatus.id) {
          throw new BadRequestException(
            `Only active connections can be updated. Connection ID: ${item.id}`,
          );
        }

        const targetFiberCoreId =
          item.fiberCoreId ?? connection.fiberCoreId;

        const targetFiberCoreSide =
          item.fiberCoreSide ?? connection.fiberCoreSide;

        const targetOccPortId =
          item.occPortId ?? connection.occPortId;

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

        const targetOccPort =
          targetOccPortId === connection.occPortId
            ? connection.occPort
            : await occPortRepo.findOne({
                where: { id: targetOccPortId },
                relations: {
                  occ: {
                    asset: {
                      assetType: true,
                      lifecycleStatus: true,
                      condition: true,
                      site: true,
                    },
                  },
                },
              });

        if (!targetOccPort) {
          throw new NotFoundException(
            `OCC port with ID ${targetOccPortId} not found.`,
          );
        }

        if (!targetOccPort.occ) {
          throw new BadRequestException(
            `OCC port ${targetOccPortId} is not associated with an OCC.`,
          );
        }

        if (
          targetOccPort.occ.asset?.assetType?.qualifier
            ?.trim()
            .toUpperCase() !== 'OCC'
        ) {
          throw new BadRequestException(
            `Asset "${targetOccPort.occAssetId}" is not an OCC asset.`,
          );
        }

        resolvedUpdates.push({
          item,
          connection,
          targetFiberCore,
          targetFiberCoreId,
          targetFiberCoreSide,
          targetOccPort,
          targetOccPortId,
        });
      }

      // --------------------------------------------------
      // 3. Validate duplicate target Fiber Core sides
      // --------------------------------------------------

      const targetSides = resolvedUpdates.map(
        (item) =>
          `${item.targetFiberCoreId}:${item.targetFiberCoreSide}`,
      );

      if (new Set(targetSides).size !== targetSides.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same Fiber Core side.',
        );
      }

      // --------------------------------------------------
      // 4. Validate duplicate target OCC ports
      // --------------------------------------------------

      const targetOccPorts = resolvedUpdates.map(
        (item) => item.targetOccPortId,
      );

      if (new Set(targetOccPorts).size !== targetOccPorts.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same OCC port.',
        );
      }

      // --------------------------------------------------
      // 5. Validate target Fiber Core sides
      // Exclude all connections being updated so swaps work.
      // --------------------------------------------------

      for (const item of resolvedUpdates) {
        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          item.targetFiberCoreId,
          item.targetFiberCoreSide,
          manager,
          {
            excludeOccConnectionIds: updateIds,
          },
        );
      }

      // --------------------------------------------------
      // 6. Validate target OCC ports against other records
      // --------------------------------------------------

      for (const item of resolvedUpdates) {
        const existingConnection = await connectionRepo
          .createQueryBuilder('connection')
          .where('connection.occPortId = :occPortId', {
            occPortId: item.targetOccPortId,
          })
          .andWhere('connection.statusId = :statusId', {
            statusId: activeStatus.id,
          })
          .andWhere('connection.id NOT IN (:...updateIds)', {
            updateIds,
          })
          .getOne();

        if (existingConnection) {
          throw new BadRequestException(
            `OCC port ${item.targetOccPort.portNumber} is already connected.`,
          );
        }
      }

      // --------------------------------------------------
      // 7. Calculate OCC usedPortCount changes
      // --------------------------------------------------

      const occDeltas = new Map<string, number>();

      for (const item of resolvedUpdates) {
        const oldOccAssetId = item.connection.occPort.occAssetId;
        const newOccAssetId = item.targetOccPort.occAssetId;

        if (oldOccAssetId !== newOccAssetId) {
          occDeltas.set(
            oldOccAssetId,
            (occDeltas.get(oldOccAssetId) ?? 0) - 1,
          );

          occDeltas.set(
            newOccAssetId,
            (occDeltas.get(newOccAssetId) ?? 0) + 1,
          );
        }
      }

      // Validate and save final OCC counts.
      for (const [occAssetId, delta] of occDeltas) {
        const occ = await occRepo.findOne({
          where: { assetId: occAssetId },
        });

        if (!occ) {
          throw new NotFoundException(
            `OCC with Asset ID ${occAssetId} not found.`,
          );
        }

        const finalUsedPortCount = occ.usedPortCount + delta;

        if (finalUsedPortCount < 0) {
          throw new BadRequestException(
            `OCC with Asset ID ${occAssetId} has an invalid used port count.`,
          );
        }

        if (
          occ.portCount !== null &&
          finalUsedPortCount > occ.portCount
        ) {
          throw new BadRequestException(
            `OCC with Asset ID ${occAssetId} does not have enough available ports.`,
          );
        }

        occ.usedPortCount = finalUsedPortCount;

        await occRepo.save(occ);
      }

      // --------------------------------------------------
      // 8. Apply all updates
      // --------------------------------------------------

      const affectedFiberCoreIds = new Set<string>();

      const updatedConnections: FiberCoreOccPortConnection[] = [];

      for (const item of resolvedUpdates) {
        const {
          item: updateDto,
          connection,
          targetFiberCore,
          targetFiberCoreId,
          targetFiberCoreSide,
          targetOccPort,
          targetOccPortId,
        } = item;

        affectedFiberCoreIds.add(connection.fiberCoreId);
        affectedFiberCoreIds.add(targetFiberCoreId);

        connection.fiberCoreId = targetFiberCoreId;
        connection.fiberCore = targetFiberCore;
        connection.fiberCoreSide = targetFiberCoreSide;

        connection.occPortId = targetOccPortId;
        connection.occPort = targetOccPort;

        if (updateDto.description !== undefined) {
          connection.description = updateDto.description;
        }

        updatedConnections.push(
          await connectionRepo.save(connection),
        );
      }

      // --------------------------------------------------
      // 9. Recalculate affected Fiber Core statuses
      // --------------------------------------------------

      for (const fiberCoreId of affectedFiberCoreIds) {
        await this.fiberCoreConnectionService.updateCoreStatus(
          fiberCoreId,
          manager,
        );
      }

      // --------------------------------------------------
      // 10. Apply all creates after updates
      // --------------------------------------------------

      const createdConnections: FiberCoreOccPortConnection[] = [];

      for (const createDto of creates) {
        const created = await this.createInternal(
          createDto,
          manager,
        );

        createdConnections.push(created);
      }

      // --------------------------------------------------
      // 11. Reload updated connections with relations
      // --------------------------------------------------

      const completeUpdatedConnections: FiberCoreOccPortConnection[] = [];

      for (const connection of updatedConnections) {
        const result = await connectionRepo.findOne({
          where: { id: connection.id },
          relations: {
            status: true,
            occPort: {
              occ: {
                asset: {
                  assetType: true,
                  lifecycleStatus: true,
                  condition: true,
                  site: true,
                },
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
            `Connection ${connection.id} not found after update.`,
          );
        }

        completeUpdatedConnections.push(result);
      }

      return {
        createdCount: createdConnections.length,
        updatedCount: completeUpdatedConnections.length,
        created: createdConnections,
        updated: completeUpdatedConnections,
      };
    });
  }


}