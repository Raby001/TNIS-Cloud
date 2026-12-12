import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FiberCoreSplitterConnection } from './entities/fiber-core-splitter-connection.entity';
import { FiberCoreSplitterConnectionStatus } from './entities/fiber-core-splitter-connection-status.entity';
import { OpticalSplitterPort, OpticalSplitterPortType } from '../optical-splitters/entities/optical-splitter-port.entity';
import { FiberCore } from '../cables/entities/fiber-core.entity';
import { CreateFiberCoreSplitterConnectionDto } from './dto/create-fiber-core-splitter-connection.dto';
import { FiberCoreConnectionService } from '../fiber-core-connection/fiber-core-connection.service';
import { UpdateFiberCoreSplitterConnectionDto } from './dto/update-fiber-core-splitter-connection.dto';
import { BulkFiberCoreSplitterConnectionDto } from './dto/bulk-fiber-core-splitter-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';

@Injectable()
export class FiberCoreSplitterConnectionsService {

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
  ): Promise<FiberCoreSplitterConnectionStatus> {

    const statusRepo = manager.getRepository(
        FiberCoreSplitterConnectionStatus,
      );

    const status = await statusRepo.findOne({
      where: {
        code,
      },
    });

    if (!status) {
      throw new NotFoundException(
        `Fiber core splitter connection status "${code}" not found.`,
      );
    }

    return status;
  }


  // ========================================================
  // Create
  // ========================================================


  async create(
    dto: CreateFiberCoreSplitterConnectionDto,
  ): Promise<FiberCoreSplitterConnection> {
    return this.dataSource.transaction((manager) =>
      this.createInternal(dto, manager),
    );
  }

  private async createInternal(
    dto: CreateFiberCoreSplitterConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreSplitterConnection> {

        const connectionRepo = manager.getRepository(FiberCoreSplitterConnection);

        const splitterPortRepo = manager.getRepository(OpticalSplitterPort);

        const fiberCoreRepo = manager.getRepository(FiberCore);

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
        // Find Splitter Port
        // --------------------------------------------------

        const splitterPort = await splitterPortRepo.findOne({
            where: {
              id: dto.opticalSplitterPortId,
            },

            relations: {
              opticalSplitter: {
                splitterRatio: true,
              },
            },
          });

        if (!splitterPort) {
          throw new NotFoundException(
            `Optical splitter port with ID ${dto.opticalSplitterPortId} not found.`,
          );
        }

        // --------------------------------------------------
        // Validate Splitter Port Type
        // --------------------------------------------------

        if (
          splitterPort.portType !== OpticalSplitterPortType.INPUT &&
          splitterPort.portType !== OpticalSplitterPortType.OUTPUT
        ) {
          throw new BadRequestException(
            'Invalid optical splitter port type.',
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
        // Active status
        // --------------------------------------------------

        const activeStatus = await this.getStatus(
            'ACTIVE',
            manager,
          );

        // --------------------------------------------------
        // Check Splitter Input
        // --------------------------------------------------

        const existingInputConnection = await connectionRepo.findOne({
            where: {
              opticalSplitterPortId:
                dto.opticalSplitterPortId,

              statusId:
                activeStatus.id,
            },
          });

        if (existingInputConnection) {
          throw new BadRequestException(
            'Optical splitter port is already connected to a fiber core.',
          );
        }

        // --------------------------------------------------
        // Create
        // --------------------------------------------------

        const connection = connectionRepo.create({
            fiberCoreId: dto.fiberCoreId,
            fiberCore,
            fiberCoreSide: dto.fiberCoreSide,
            opticalSplitterPortId: dto.opticalSplitterPortId,
            opticalSplitterPort: splitterPort,
            statusId: activeStatus.id,
            status: activeStatus,
            description: dto.description ?? null,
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
        // Return
        // --------------------------------------------------

        const result = await connectionRepo.findOne({
            where: {
              id: savedConnection.id,
            },

            relations: {
              fiberCore: {
                fiberCable: {
                  asset: true,
                },

                status: true,
              },

              opticalSplitterPort: {
                opticalSplitter: {
                  splitterRatio: true,
                },
              },

              status: true,
            },
          });

        if (!result) {
          throw new NotFoundException(
            `Fiber core splitter connection with ID ${savedConnection.id} not found after creation.`,
          );
        }

        return result;
      
  }


  // ========================================================
  // Bulk: create and update at the same time
  // ========================================================


  async bulkUpsert(
    dto: BulkFiberCoreSplitterConnectionDto,
  ): Promise<BulkUpsertResponseDto<FiberCoreSplitterConnection>> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreSplitterConnection,
      );

      const updates = dto.updates ?? [];
      const creates = dto.creates ?? [];

      if (!updates.length && !creates.length) {
        throw new BadRequestException(
          'At least one update or create operation is required.',
        );
      }

      // 1. Reject duplicate update IDs
      const updateIds = updates.map((item) => item.id);

      if (new Set(updateIds).size !== updateIds.length) {
        throw new BadRequestException(
          'Duplicate connection IDs are not allowed in updates.',
        );
      }

      // 2. Find ACTIVE status
      const activeStatus = await manager
        .getRepository(FiberCoreSplitterConnectionStatus)
        .findOne({
          where: { code: 'ACTIVE' },
        });

      if (!activeStatus) {
        throw new NotFoundException(
          'Fiber Core Splitter Connection status "ACTIVE" not found.',
        );
      }

      // 3. Resolve update targets
      const resolved: Array<{
        id: string;
        fiberCoreId: string;
        fiberCoreSide: FiberCoreSplitterConnection['fiberCoreSide'];
        opticalSplitterPortId: string;
      }> = [];

      for (const item of updates) {
        const existing = await connectionRepo.findOne({
          where: { id: item.id },
        });

        if (!existing) {
          throw new NotFoundException(
            `Connection with ID ${item.id} not found.`,
          );
        }

        if (existing.statusId !== activeStatus.id) {
          throw new BadRequestException(
            `Only active connections can be updated. ID: ${item.id}`,
          );
        }

        resolved.push({
          id: item.id,
          fiberCoreId: item.fiberCoreId ?? existing.fiberCoreId,
          fiberCoreSide:
            item.fiberCoreSide ?? existing.fiberCoreSide,
          opticalSplitterPortId:
            item.opticalSplitterPortId ??
            existing.opticalSplitterPortId,
        });
      }

      // 4. Prevent duplicate target Fiber Core sides
      const targetCoreSides = resolved.map(
        (item) => `${item.fiberCoreId}:${item.fiberCoreSide}`,
      );

      if (new Set(targetCoreSides).size !== targetCoreSides.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same Fiber Core side.',
        );
      }

      // 5. Prevent duplicate target splitter ports
      const targetPorts = resolved.map(
        (item) => item.opticalSplitterPortId,
      );

      if (new Set(targetPorts).size !== targetPorts.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same Optical Splitter Port.',
        );
      }

      // 6. Validate core-side availability excluding updated connections
      for (const item of resolved) {
        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          item.fiberCoreId,
          item.fiberCoreSide,
          manager,
          {
            excludeSplitterConnectionIds: updateIds,
          },
        );
      }

      // 7. Check splitter ports occupied outside this update batch
      for (const item of resolved) {
        const query = connectionRepo
          .createQueryBuilder('connection')
          .where(
            'connection.opticalSplitterPortId = :portId',
            { portId: item.opticalSplitterPortId },
          )
          .andWhere('connection.statusId = :statusId', {
            statusId: activeStatus.id,
          });

        if (updateIds.length) {
          query.andWhere(
            'connection.id NOT IN (:...updateIds)',
            { updateIds },
          );
        }

        if (await query.getOne()) {
          throw new BadRequestException(
            `Optical Splitter Port ${item.opticalSplitterPortId} is already connected.`,
          );
        }
      }

      // 8. Apply updates
      const updated: FiberCoreSplitterConnection[] = [];

      for (const item of updates) {
        updated.push(
          await this.updateInternal(item.id, item, manager, {
            excludeConnectionIds: updateIds,
          }),
        );
      }

      // 9. Create new connections
      const created: FiberCoreSplitterConnection[] = [];

      for (const item of creates) {
        created.push(await this.createInternal(item, manager));
      }

      // 10. Return bulk response
      return {
        createdCount: created.length,
        updatedCount: updated.length,
        created,
        updated,
      };
    });
  }

  // ========================================================
  // Update
  // ========================================================


  async update(
    id: string,
    dto: UpdateFiberCoreSplitterConnectionDto,
  ): Promise<FiberCoreSplitterConnection> {
    return this.dataSource.transaction((manager) =>
      this.updateInternal(id, dto, manager),
    );
  }

  private async updateInternal(
    id: string,
    dto: UpdateFiberCoreSplitterConnectionDto,
    manager: EntityManager,
    options?: {
      excludeConnectionIds?: string[];
    },
  ): Promise<FiberCoreSplitterConnection> {
    const connectionRepo = manager.getRepository(
      FiberCoreSplitterConnection,
    );

    const fiberCoreRepo = manager.getRepository(FiberCore);
    const splitterPortRepo = manager.getRepository(OpticalSplitterPort);

    // 1. Find existing connection
    const connection = await connectionRepo.findOne({
      where: { id },
      relations: {
        status: true,
      },
    });

    if (!connection) {
      throw new NotFoundException(
        `Fiber core splitter connection with ID ${id} not found.`,
      );
    }

    if (connection.status.code !== 'ACTIVE') {
      throw new BadRequestException(
        `Connection with ID ${id} is not active.`,
      );
    }

    const activeStatus = await this.getStatus('ACTIVE', manager);

    // 2. Resolve target values
    const newFiberCoreId = dto.fiberCoreId ?? connection.fiberCoreId;
    const newFiberCoreSide = dto.fiberCoreSide ?? connection.fiberCoreSide;
    const newSplitterPortId =
      dto.opticalSplitterPortId ?? connection.opticalSplitterPortId;

    // 3. Validate Fiber Core
    const fiberCore = await fiberCoreRepo.findOne({
      where: { id: newFiberCoreId },
    });

    if (!fiberCore) {
      throw new NotFoundException(
        `Fiber Core with ID ${newFiberCoreId} not found.`,
      );
    }

    // 4. Validate Optical Splitter Port
    const splitterPort = await splitterPortRepo.findOne({
      where: { id: newSplitterPortId },
      relations: {
        opticalSplitter: {
          splitterRatio: true,
        },
      },
    });

    if (!splitterPort) {
      throw new NotFoundException(
        `Optical splitter port with ID ${newSplitterPortId} not found.`,
      );
    }

    if (
      splitterPort.portType !== OpticalSplitterPortType.INPUT &&
      splitterPort.portType !== OpticalSplitterPortType.OUTPUT
    ) {
      throw new BadRequestException(
        'Invalid optical splitter port type.',
      );
    }

    // 5. Exclude current / batch-updated connections
    const excludedConnectionIds =
      options?.excludeConnectionIds ?? [connection.id];

    // 6. Validate Fiber Core side availability
    await this.fiberCoreConnectionService.validateCoreSideAvailable(
      newFiberCoreId,
      newFiberCoreSide,
      manager,
      {
        excludeSplitterConnectionIds: excludedConnectionIds,
      },
    );

    // 7. Validate splitter port is not occupied
    const portConflictQuery = connectionRepo
      .createQueryBuilder('connection')
      .where(
        'connection.opticalSplitterPortId = :portId',
        { portId: newSplitterPortId },
      )
      .andWhere('connection.statusId = :statusId', {
        statusId: activeStatus.id,
      });

    if (excludedConnectionIds.length > 0) {
      portConflictQuery.andWhere(
        'connection.id NOT IN (:...excludedConnectionIds)',
        { excludedConnectionIds },
      );
    }

    const portConflict = await portConflictQuery.getOne();

    if (portConflict) {
      throw new BadRequestException(
        `Optical splitter port ${newSplitterPortId} is already connected to a fiber core.`,
      );
    }

    // 8. Save updates
    const oldFiberCoreId = connection.fiberCoreId;

    connection.fiberCoreId = newFiberCoreId;
    connection.fiberCoreSide = newFiberCoreSide;
    connection.opticalSplitterPortId = newSplitterPortId;

    if (dto.description !== undefined) {
      connection.description = dto.description ?? null;
    }

    await connectionRepo.save(connection);

    // 9. Recalculate core statuses
    await this.fiberCoreConnectionService.updateCoreStatus(
      oldFiberCoreId,
      manager,
    );

    if (newFiberCoreId !== oldFiberCoreId) {
      await this.fiberCoreConnectionService.updateCoreStatus(
        newFiberCoreId,
        manager,
      );
    }

    // 10. Return updated connection with relations
    const updated = await connectionRepo.findOne({
      where: { id: connection.id },
      relations: {
        fiberCore: {
          fiberCable: {
            asset: true,
          },
          status: true,
        },
        opticalSplitterPort: {
          opticalSplitter: {
            splitterRatio: true,
          },
        },
        status: true,
      },
    });

    if (!updated) {
      throw new NotFoundException(
        `Fiber core splitter connection with ID ${id} not found after update.`,
      );
    }

    return updated;
  }


  // ========================================================
  // Find One
  // ========================================================

  async findOne(
    id: string,
  ): Promise<FiberCoreSplitterConnection> {

    const repo = this.dataSource.getRepository(FiberCoreSplitterConnection);

    const connection = await repo.findOne({
        where: {
          id,
        },

        relations: {
          fiberCore: {
            fiberCable: {
              asset: true,
            },

            status: true,
          },

          opticalSplitterPort: {
            opticalSplitter: {
              splitterRatio: true,
            },
          },

          status: true,
        },
      });

    if (!connection) {
      throw new NotFoundException(
        `Fiber core splitter connection with ID ${id} not found.`,
      );
    }

    return connection;
  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<FiberCoreSplitterConnection[]> {

    return this.dataSource
      .getRepository(FiberCoreSplitterConnection)
      .find({
        relations: {
          fiberCore: {
            fiberCable: {
              asset: true,
            },

            status: true,
          },

          opticalSplitterPort: {
            opticalSplitter: {
              splitterRatio: true,
            },
          },

          status: true,
        },

        order: {
          createdAt: 'DESC',
        },
      });
  }


  // ========================================================
  // Find By Optical Splitter Port
  // ========================================================

  async findByOpticalSplitterPort(
    opticalSplitterPortId: string,
  ): Promise<FiberCoreSplitterConnection[]> {
    return this.dataSource
      .getRepository(FiberCoreSplitterConnection)
      .find({
        where: {
          opticalSplitterPortId,
        },
        relations: {
          status: true,

          opticalSplitterPort: {
            opticalSplitter: {
              splitterRatio: true,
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
  // Delete
  // ========================================================

  async delete(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreSplitterConnection,
      );

      const connection = await connectionRepo.findOne({
        where: { id },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core splitter connection with ID ${id} not found.`,
        );
      }

      const fiberCoreId = connection.fiberCoreId;

      await connectionRepo.remove(connection);

      await this.fiberCoreConnectionService.updateCoreStatus(
        fiberCoreId,
        manager,
      );
    });
  }

}