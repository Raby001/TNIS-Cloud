import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FiberCoreRouterPortConnection } from './entities/fiber-core-router-port-connection.entity';
import { FiberCoreRouterPortConnectionStatus } from './entities/fiber-core-router-port-connection-status.entity';
import { RouterPort } from '../routers/entities/router-port.entity';
import { FiberCore } from '../cables/entities/fiber-core.entity';
import { CreateFiberCoreRouterPortConnectionDto } from './dto/create-fiber-core-router-port-connection.dto';
import { Router } from '../routers/entities/router.entity';
import { FiberCoreConnectionService } from '../fiber-core-connection/fiber-core-connection.service';
import { UpdateFiberCoreRouterPortConnectionDto } from './dto/update-fiber-core-router-port-connection.dto';
import { BulkFiberCoreRouterPortConnectionDto } from './dto/bulk-fiber-core-router-port-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';

@Injectable()
export class FiberCoreRouterPortConnectionService {

  constructor(
    private readonly dataSource: DataSource,
    private readonly fiberCoreConnectionService: FiberCoreConnectionService,
  ) {}

  // ========================================================
  // Get Status
  // ========================================================

  private async getStatus(
    code: string,
    manager: EntityManager,
  ): Promise<FiberCoreRouterPortConnectionStatus> {

    const status = await manager
      .getRepository(FiberCoreRouterPortConnectionStatus)
      .findOne({
        where: { code },
      });

    if (!status) {
      throw new NotFoundException(
        `Fiber core router port connection status "${code}" not found.`,
      );
    }

    return status;
  }


  // ========================================================
  // Increment Router Used Port Count
  // ========================================================

  private async incrementUsedPortCount(
    routerAssetId: string,
    manager: EntityManager,
  ): Promise<void> {

    const router = await manager
      .getRepository(Router)
      .findOne({
        where: {
          assetId: routerAssetId,
        },
      });

    if (!router) {
      throw new NotFoundException(
        `Router with Asset ID ${routerAssetId} not found.`,
      );
    }

    if (router.usedPortCount >= router.portCount) {
      throw new BadRequestException(
        `Router with Asset ID ${routerAssetId} has no available ports.`,
      );
    }

    router.usedPortCount += 1;

    await manager
      .getRepository(Router)
      .save(router);
  }

  // ========================================================
  // Decrement Router Used Port Count
  // ========================================================

  private async decrementUsedPortCount(
    routerAssetId: string,
    manager: EntityManager,
  ): Promise<void> {

    const router = await manager
      .getRepository(Router)
      .findOne({
        where: {
          assetId: routerAssetId,
        },
      });

    if (!router) {
      throw new NotFoundException(
        `Router with Asset ID ${routerAssetId} not found.`,
      );
    }

    if (router.usedPortCount <= 0) {
      throw new BadRequestException(
        `Router with Asset ID ${routerAssetId} has an invalid used port count.`,
      );
    }

    router.usedPortCount -= 1;

    await manager
      .getRepository(Router)
      .save(router);
  }

  // ========================================================
  // Create
  // ========================================================

  async create(
    dto: CreateFiberCoreRouterPortConnectionDto,
  ): Promise<FiberCoreRouterPortConnection> {
    return this.dataSource.transaction(async (manager) => {
      return this.createInternal(dto, manager);
    });
  }

  private async createInternal(
    dto: CreateFiberCoreRouterPortConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreRouterPortConnection> {

        const connectionRepo = manager.getRepository(FiberCoreRouterPortConnection);

        const fiberCoreRepo = manager.getRepository(FiberCore);

        const routerPortRepo = manager.getRepository(RouterPort);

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
        // Find Router Port
        // --------------------------------------------------

        const routerPort = await routerPortRepo.findOne({
          where: {
            id: dto.routerPortId,
          },
          relations: {
            router: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
            },
          },
        });

        if (!routerPort) {
          throw new NotFoundException(
            `Router port with ID ${dto.routerPortId} not found.`,
          );
        }

        if (!routerPort.router) {
          throw new BadRequestException(
            `Router port ${dto.routerPortId} is not associated with a router.`,
          );
        }

        if (
          routerPort.router.asset?.assetType?.qualifier
            ?.trim()
            .toUpperCase() !== 'RTR'
        ) {
          throw new BadRequestException(
            `Asset "${routerPort.router.assetId}" is not a Router asset.`,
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
        // Active Status
        // --------------------------------------------------

        const activeStatus = await this.getStatus(
          'ACTIVE',
          manager,
        );

        // --------------------------------------------------
        // Check Router Port Availability
        // --------------------------------------------------

        const existingConnection = await connectionRepo.findOne({
          where: {
            routerPortId: dto.routerPortId,
            statusId: activeStatus.id,
          },
        });

        if (existingConnection) {
          throw new BadRequestException(
            `Router port ${routerPort.portNumber} is already connected.`,
          );
        }

        // --------------------------------------------------
        // Create Connection
        // --------------------------------------------------

        const connection = connectionRepo.create({
          fiberCoreId: dto.fiberCoreId,
          fiberCore,
          fiberCoreSide: dto.fiberCoreSide,

          routerPortId: dto.routerPortId,
          routerPort,

          statusId: activeStatus.id,
          status: activeStatus,

          description: dto.description ?? null,
        });

        const savedConnection =
          await connectionRepo.save(connection);

        // --------------------------------------------------
        // Update Router Used Port Count
        // --------------------------------------------------

        await this.incrementUsedPortCount(
          routerPort.routerAssetId,
          manager,
        );

        // --------------------------------------------------
        // Update Fiber Core Status
        // --------------------------------------------------

        await this.fiberCoreConnectionService.updateCoreStatus(
          dto.fiberCoreId,
          manager,
        );

        // --------------------------------------------------
        // Return Created Connection
        // --------------------------------------------------

        const result = await manager
          .getRepository(FiberCoreRouterPortConnection)
          .findOne({
            where: {
              id: savedConnection.id,
            },
            relations: {
              status: true,
              routerPort: {
                router: {
                  asset: true,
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
            `Fiber core router port connection with ID ${savedConnection.id} not found.`,
          );
        }

        return result;
      
  }

  // ========================================================
  // Update
  // ========================================================
  async update(
    id: string,
    dto: UpdateFiberCoreRouterPortConnectionDto,
  ): Promise<FiberCoreRouterPortConnection> {
    return this.dataSource.transaction(async (manager) => {
      return this.updateInternal(id, dto, manager);
    });
  }

  private async updateInternal(
    id: string,
    dto: UpdateFiberCoreRouterPortConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreRouterPortConnection> {
      const connectionRepo = manager.getRepository(FiberCoreRouterPortConnection);

      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          routerPort: {
            router: true,
          },
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core router port connection with ID ${id} not found.`,
        );
      }

      if (connection.status.code !== 'ACTIVE') {
        throw new BadRequestException(
          `Only ACTIVE router connections can be updated.`,
        );
      }

      const targetFiberCoreId =
        dto.fiberCoreId ?? connection.fiberCoreId;

      const targetFiberCoreSide =
        dto.fiberCoreSide ?? connection.fiberCoreSide;

      const targetRouterPortId =
        dto.routerPortId ?? connection.routerPortId;

      // Load target Fiber Core
      const targetFiberCore = await manager
        .getRepository(FiberCore)
        .findOne({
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

      // Load target Router Port
      const targetRouterPort = await manager
        .getRepository(RouterPort)
        .findOne({
          where: { id: targetRouterPortId },
          relations: {
            router: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
            },
          },
        });

      if (!targetRouterPort) {
        throw new NotFoundException(
          `Router Port with ID ${targetRouterPortId} not found.`,
        );
      }

      if (!targetRouterPort.router) {
        throw new BadRequestException(
          `Router Port ${targetRouterPortId} is not associated with a Router.`,
        );
      }

      if (
        targetRouterPort.router.asset?.assetType?.qualifier
          ?.trim()
          .toUpperCase() !== 'RTR'
      ) {
        throw new BadRequestException(
          `Asset "${targetRouterPort.router.assetId}" is not a Router asset.`,
        );
      }

      // Validate Fiber Core side, excluding this connection
      await this.fiberCoreConnectionService.validateCoreSideAvailable(
        targetFiberCoreId,
        targetFiberCoreSide,
        manager,
        {
          excludeRouterConnectionIds: [connection.id],
        },
      );

      // Check target Router Port availability, excluding this connection
      const activeStatus = await this.getStatus('ACTIVE', manager);

      const existingPortConnection = await connectionRepo
        .createQueryBuilder('connection')
        .where('connection.routerPortId = :routerPortId', {
          routerPortId: targetRouterPortId,
        })
        .andWhere('connection.statusId = :statusId', {
          statusId: activeStatus.id,
        })
        .andWhere('connection.id != :id', { id })
        .getOne();

      if (existingPortConnection) {
        throw new BadRequestException(
          `Router port ${targetRouterPort.portNumber} is already connected.`,
        );
      }

      const oldFiberCoreId = connection.fiberCoreId;
      const oldRouterAssetId = connection.routerPort.routerAssetId;
      const newRouterAssetId = targetRouterPort.routerAssetId;

      // Change router usage only when moving to another Router asset
      if (oldRouterAssetId !== newRouterAssetId) {
        await this.decrementUsedPortCount(oldRouterAssetId, manager);
        await this.incrementUsedPortCount(newRouterAssetId, manager);
      }

      connection.fiberCoreId = targetFiberCoreId;
      connection.fiberCore = targetFiberCore;
      connection.fiberCoreSide = targetFiberCoreSide;

      connection.routerPortId = targetRouterPortId;
      connection.routerPort = targetRouterPort;

      if (dto.description !== undefined) {
        connection.description = dto.description ?? null;
      }

      await connectionRepo.save(connection);

      // Recalculate affected Fiber Core statuses
      await this.fiberCoreConnectionService.updateCoreStatus(
        oldFiberCoreId,
        manager,
      );

      if (targetFiberCoreId !== oldFiberCoreId) {
        await this.fiberCoreConnectionService.updateCoreStatus(
          targetFiberCoreId,
          manager,
        );
      }

      const result = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          routerPort: {
            router: {
              asset: true,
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
          `Fiber Core Router Port Connection ${id} not found.`,
        );
      }

      return result;
    
  }

  // ========================================================
  // Bulk, create & update at once
  // ========================================================


  async bulkUpsert(
    dto: BulkFiberCoreRouterPortConnectionDto,
  ): Promise<BulkUpsertResponseDto<FiberCoreRouterPortConnection>> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreRouterPortConnection,
      );
      const coreRepo = manager.getRepository(FiberCore);
      const portRepo = manager.getRepository(RouterPort);
      const routerRepo = manager.getRepository(Router);

      const updates = dto.updates ?? [];
      const creates = dto.creates ?? [];

      if (!updates.length && !creates.length) {
        throw new BadRequestException(
          'At least one update or create item is required.',
        );
      }

      const updateIds = updates.map((item) => item.id);

      if (new Set(updateIds).size !== updateIds.length) {
        throw new BadRequestException(
          'Duplicate connection IDs found in updates.',
        );
      }

      const activeStatus = await this.getStatus('ACTIVE', manager);

      const existingUpdates = await connectionRepo.find({
        where: updateIds.map((id) => ({ id })),
        relations: {
          status: true,
          routerPort: true,
        },
      });

      if (existingUpdates.length !== updateIds.length) {
        throw new NotFoundException(
          'One or more router connections were not found.',
        );
      }

      const existingById = new Map(
        existingUpdates.map((connection) => [
          connection.id,
          connection,
        ]),
      );

      for (const connection of existingUpdates) {
        if (connection.status.code !== 'ACTIVE') {
          throw new BadRequestException(
            `Only ACTIVE router connections can be updated.`,
          );
        }
      }

      const excludedIds = new Set(updateIds);

      const affectedCoreIds = new Set<string>();
      const routerUsageDelta = new Map<string, number>();

      const addRouterDelta = (
        routerAssetId: string,
        delta: number,
      ) => {
        routerUsageDelta.set(
          routerAssetId,
          (routerUsageDelta.get(routerAssetId) ?? 0) + delta,
        );
      };

      type PlannedConnection = {
        id?: string;
        fiberCoreId: string;
        fiberCoreSide: any;
        routerPortId: string;
        description?: string | null;
        fiberCore: FiberCore;
        routerPort: RouterPort;
        existing?: FiberCoreRouterPortConnection;
      };

      const planned: PlannedConnection[] = [];

      // --------------------------------------------------
      // Resolve updates
      // --------------------------------------------------

      for (const item of updates) {
        const existing = existingById.get(item.id)!;

        const fiberCoreId =
          item.fiberCoreId ?? existing.fiberCoreId;
        const fiberCoreSide =
          item.fiberCoreSide ?? existing.fiberCoreSide;
        const routerPortId =
          item.routerPortId ?? existing.routerPortId;

        const fiberCore = await coreRepo.findOne({
          where: { id: fiberCoreId },
          relations: {
            fiberCable: { asset: true },
            status: true,
          },
        });

        if (!fiberCore) {
          throw new NotFoundException(
            `Fiber Core ${fiberCoreId} not found.`,
          );
        }

        const routerPort = await portRepo.findOne({
          where: { id: routerPortId },
          relations: {
            router: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
            },
          },
        });

        if (!routerPort?.router) {
          throw new NotFoundException(
            `Router Port ${routerPortId} not found or has no Router.`,
          );
        }

        if (
          routerPort.router.asset?.assetType?.qualifier
            ?.trim()
            .toUpperCase() !== 'RTR'
        ) {
          throw new BadRequestException(
            `Asset "${routerPort.router.assetId}" is not a Router asset.`,
          );
        }

        affectedCoreIds.add(existing.fiberCoreId);
        affectedCoreIds.add(fiberCoreId);

        addRouterDelta(
          existing.routerPort.routerAssetId,
          -1,
        );

        addRouterDelta(routerPort.routerAssetId, 1);

        planned.push({
          id: item.id,
          fiberCoreId,
          fiberCoreSide,
          routerPortId,
          description: item.description,
          fiberCore,
          routerPort,
          existing,
        });
      }

      // --------------------------------------------------
      // Resolve creates
      // --------------------------------------------------

      for (const item of creates) {
        const fiberCore = await coreRepo.findOne({
          where: { id: item.fiberCoreId },
          relations: {
            fiberCable: { asset: true },
            status: true,
          },
        });

        if (!fiberCore) {
          throw new NotFoundException(
            `Fiber Core ${item.fiberCoreId} not found.`,
          );
        }

        const routerPort = await portRepo.findOne({
          where: { id: item.routerPortId },
          relations: {
            router: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
                site: true,
              },
            },
          },
        });

        if (!routerPort?.router) {
          throw new NotFoundException(
            `Router Port ${item.routerPortId} not found or has no Router.`,
          );
        }

        if (
          routerPort.router.asset?.assetType?.qualifier
            ?.trim()
            .toUpperCase() !== 'RTR'
        ) {
          throw new BadRequestException(
            `Asset "${routerPort.router.assetId}" is not a Router asset.`,
          );
        }

        affectedCoreIds.add(item.fiberCoreId);
        addRouterDelta(routerPort.routerAssetId, 1);

        planned.push({
          fiberCoreId: item.fiberCoreId,
          fiberCoreSide: item.fiberCoreSide,
          routerPortId: item.routerPortId,
          description: item.description,
          fiberCore,
          routerPort,
        });
      }

      // --------------------------------------------------
      // Detect duplicate target ports and core sides
      // --------------------------------------------------

      const targetPortIds = planned.map(
        (item) => item.routerPortId,
      );

      if (new Set(targetPortIds).size !== targetPortIds.length) {
        throw new BadRequestException(
          'The batch contains duplicate Router Port assignments.',
        );
      }

      const coreSideKeys = planned.map(
        (item) => `${item.fiberCoreId}:${item.fiberCoreSide}`,
      );

      if (new Set(coreSideKeys).size !== coreSideKeys.length) {
        throw new BadRequestException(
          'The batch contains duplicate Fiber Core side assignments.',
        );
      }

      // --------------------------------------------------
      // Validate core sides excluding all updated records
      // --------------------------------------------------

      for (const item of planned) {
        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          item.fiberCoreId,
          item.fiberCoreSide,
          manager,
          {
            excludeRouterConnectionIds: updateIds,
          },
        );
      }

      // --------------------------------------------------
      // Check active port occupancy excluding updated IDs
      // --------------------------------------------------

      const portQuery = connectionRepo
        .createQueryBuilder('connection')
        .where('connection.routerPortId IN (:...portIds)', {
          portIds: targetPortIds,
        })
        .andWhere('connection.statusId = :statusId', {
          statusId: activeStatus.id,
        });

      if (updateIds.length) {
        portQuery.andWhere(
          'connection.id NOT IN (:...excludedIds)',
          { excludedIds: updateIds },
        );
      }

      const occupiedPorts = await portQuery.getMany();

      if (occupiedPorts.length) {
        throw new BadRequestException(
          'One or more target Router Ports are already connected.',
        );
      }

      // --------------------------------------------------
      // Validate Router port usage deltas
      // --------------------------------------------------

      for (const [routerAssetId, delta] of routerUsageDelta) {
        const router = await routerRepo.findOne({
          where: { assetId: routerAssetId },
        });

        if (!router) {
          throw new NotFoundException(
            `Router with Asset ID ${routerAssetId} not found.`,
          );
        }

        const nextUsedCount = router.usedPortCount + delta;

        if (nextUsedCount < 0) {
          throw new BadRequestException(
            `Router ${routerAssetId} has an invalid used port count.`,
          );
        }

        if (nextUsedCount > router.portCount) {
          throw new BadRequestException(
            `Router ${routerAssetId} has insufficient available ports.`,
          );
        }

        router.usedPortCount = nextUsedCount;
        await routerRepo.save(router);
      }

      // --------------------------------------------------
      // Save planned connections
      // --------------------------------------------------


      // --------------------------------------------------
      // Save updates first
      // --------------------------------------------------

      const updatedIds: string[] = [];
      const createdIds: string[] = [];

      for (const item of planned.filter((item) => item.existing)) {
        const connection = item.existing!;

        connection.fiberCoreId = item.fiberCoreId;
        connection.fiberCore = item.fiberCore;

        connection.fiberCoreSide = item.fiberCoreSide;

        connection.routerPortId = item.routerPortId;
        connection.routerPort = item.routerPort;

        if (item.description !== undefined) {
          connection.description = item.description ?? null;
        }

        const saved = await connectionRepo.save(connection);
        updatedIds.push(saved.id);
      }

      // --------------------------------------------------
      // Save creates second
      // --------------------------------------------------

      for (const item of planned.filter((item) => !item.existing)) {
        const connection = connectionRepo.create({
          fiberCoreId: item.fiberCoreId,
          fiberCore: item.fiberCore,
          fiberCoreSide: item.fiberCoreSide,

          routerPortId: item.routerPortId,
          routerPort: item.routerPort,

          statusId: activeStatus.id,
          status: activeStatus,

          description: item.description ?? null,
        });

        const saved = await connectionRepo.save(connection);
        createdIds.push(saved.id);
      }

      // --------------------------------------------------
      // Recalculate affected Fiber Core statuses
      // --------------------------------------------------

      for (const coreId of affectedCoreIds) {
        await this.fiberCoreConnectionService.updateCoreStatus(
          coreId,
          manager,
        );
      }

      // --------------------------------------------------
      // Reload fully populated results
      // --------------------------------------------------

      const reloadConnection = async (id: string) => {
        const result = await connectionRepo.findOne({
          where: { id },
          relations: {
            status: true,
            routerPort: {
              router: {
                asset: true,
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
            `Fiber Core Router Port Connection ${id} not found.`,
          );
        }

        return result;
      };

      const updated = await Promise.all(
        updatedIds.map((id) => reloadConnection(id)),
      );

      const created = await Promise.all(
        createdIds.map((id) => reloadConnection(id)),
      );

      return {
        createdCount: created.length,
        updatedCount: updated.length,
        created,
        updated,
      };
    });
  }

  // ========================================================
  // Find by port
  // ========================================================

  async findByPort(
    portId: string,
  ): Promise<FiberCoreRouterPortConnection[]> {
    return this.dataSource
      .getRepository(FiberCoreRouterPortConnection)
      .find({
        where: {
          routerPortId: portId,
        },
        relations: {
          status: true,
          routerPort: {
            router: {
              asset: true,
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
  ): Promise<FiberCoreRouterPortConnection> {

    const connection = await this.dataSource
      .getRepository(FiberCoreRouterPortConnection)
      .findOne({
        where: {
          id,
        },
        relations: {
          status: true,
          routerPort: {
            router: {
              asset: true,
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
        `Fiber core router port connection with ID ${id} not found.`,
      );
    }

    return connection;
  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<FiberCoreRouterPortConnection[]> {

    return this.dataSource
      .getRepository(FiberCoreRouterPortConnection)
      .find({
        relations: {
          status: true,
          routerPort: {
            router: {
              asset: true,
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
        FiberCoreRouterPortConnection,
      );

      // 1. Find existing connection
      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          routerPort: {
            router: true,
          },
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber core router port connection with ID ${id} not found.`,
        );
      }

      // 2. Store related IDs
      const fiberCoreId = connection.fiberCoreId;
      const routerAssetId = connection.routerPort.routerAssetId;

      // 3. Check whether connection is active
      const activeStatus = await this.getStatus(
        'ACTIVE',
        manager,
      );

      const wasActive =
        connection.statusId === activeStatus.id;

      // 4. Delete connection directly
      await connectionRepo.remove(connection);

      // 5. Decrement Router used port count only if active
      if (wasActive) {
        await this.decrementUsedPortCount(
          routerAssetId,
          manager,
        );
      }

      // 6. Recalculate Fiber Core status
      await this.fiberCoreConnectionService.updateCoreStatus(
        fiberCoreId,
        manager,
      );
    });
  }
}