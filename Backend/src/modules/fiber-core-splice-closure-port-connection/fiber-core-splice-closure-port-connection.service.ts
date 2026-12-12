import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FiberCore } from '../cables/entities/fiber-core.entity';
import { SpliceClosurePort } from '../splice-closures/entities/splice-closure-port.entity';
import { FiberCoreSpliceClosurePortConnection } from './entities/fiber-core-splice-closure-port-connection.entity';
import { FiberCoreSpliceClosurePortConnectionStatus } from './entities/fiber-core-splice-closure-port-connection-status.entity';
import { CreateFiberCoreSpliceClosurePortConnectionDto } from './dto/create-fiber-core-splice-closure-port-connection.dto';
import { FiberCoreConnectionService } from '../fiber-core-connection/fiber-core-connection.service';
import { UpdateFiberCoreSpliceClosurePortConnectionDto } from './dto/update-fiber-core-splice-closure-port-connection.dto';
import { BulkFiberCoreSpliceClosurePortConnectionDto } from './dto/bulk-fiber-core-splice-closure-port-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';

@Injectable()
export class FiberCoreSpliceClosurePortConnectionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly fiberCoreConnectionService: FiberCoreConnectionService,
  ) {}

  // =========================================================
  // Create
  // =========================================================

  async create(
    dto: CreateFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    return this.dataSource.transaction((manager) =>
      this.createInternal(dto, manager),
    );
  }

  private async createInternal(
    dto: CreateFiberCoreSpliceClosurePortConnectionDto,
    manager: EntityManager,
  ): Promise<FiberCoreSpliceClosurePortConnection> {

        const connectionRepo = manager.getRepository(FiberCoreSpliceClosurePortConnection);

        const fiberCoreRepo = manager.getRepository(FiberCore);

        const portRepo = manager.getRepository(SpliceClosurePort);

        const statusRepo = manager.getRepository(FiberCoreSpliceClosurePortConnectionStatus);

        // ---------------------------------------------------
        // Validate Fiber Core
        // ---------------------------------------------------

        const fiberCore = await fiberCoreRepo.findOne({
            where: {
              id: dto.fiberCoreId,
            }
          });

        if (!fiberCore) {
          throw new NotFoundException(
            `Fiber Core with ID ${dto.fiberCoreId} not found.`,
          );
        }

        // ---------------------------------------------------
        // Validate Splice Closure Port
        // ---------------------------------------------------

        const port = await portRepo.findOne({
            where: {
              id: dto.spliceClosurePortId,
            }
          });

        if (!port) {
          throw new NotFoundException(
            `Splice Closure Port with ID ${dto.spliceClosurePortId} not found.`,
          );
        }

        // ---------------------------------------------------
        // Validate core side
        // ---------------------------------------------------

        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          fiberCore.id,
          dto.fiberCoreSide,
          manager,
        );

        // ---------------------------------------------------
        // Get ACTIVE connection status
        // ---------------------------------------------------

        const activeStatus = await statusRepo.findOne({
            where: {
              code: 'ACTIVE',
            },
          });

        if (!activeStatus) {
          throw new NotFoundException(
            'Fiber Core Splice Closure Port Connection status "ACTIVE" not found.',
          );
        }

        // ---------------------------------------------------
        // Validate port is not already connected
        // ---------------------------------------------------

        const existingConnection = await connectionRepo.findOne({
            where: {
              spliceClosurePortId:
                dto.spliceClosurePortId,
              statusId: activeStatus.id,
            },
          });

        if (existingConnection) {
          throw new BadRequestException(
            `Splice Closure Port ${dto.spliceClosurePortId} is already connected.`,
          );
        }

        // ---------------------------------------------------
        // Create connection
        // ---------------------------------------------------

        const connection = connectionRepo.create({
            fiberCoreId: dto.fiberCoreId,
            fiberCoreSide: dto.fiberCoreSide,
            spliceClosurePortId: dto.spliceClosurePortId,
            description: dto.description ?? null,
            statusId: activeStatus.id,
          });

        const saved = await connectionRepo.save(connection);

        // ---------------------------------------------------
        // Recalculate Fiber Core status
        // ---------------------------------------------------

        await this.fiberCoreConnectionService.updateCoreStatus(
          fiberCore.id,
          manager,
        );

        return this.findOne(
          saved.id,
          manager,
        );

  }

  // =========================================================
  // Create & update at once
  // =========================================================

  async bulkUpsert(
    dto: BulkFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<
    BulkUpsertResponseDto<FiberCoreSpliceClosurePortConnection>
  > {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreSpliceClosurePortConnection,
      );

      const updates = dto.updates ?? [];
      const creates = dto.creates ?? [];

      if (!updates.length && !creates.length) {
        throw new BadRequestException(
          'At least one update or create operation is required.',
        );
      }

      // 1. Reject duplicate update IDs.
      const updateIds = updates.map((item) => item.id);

      if (new Set(updateIds).size !== updateIds.length) {
        throw new BadRequestException(
          'Duplicate connection IDs are not allowed in updates.',
        );
      }

      // 2. Resolve update targets and validate active records.
      const activeStatus = await manager
        .getRepository(FiberCoreSpliceClosurePortConnectionStatus)
        .findOne({ where: { code: 'ACTIVE' } });

      if (!activeStatus) {
        throw new NotFoundException(
          'Fiber Core Splice Closure Port Connection status "ACTIVE" not found.',
        );
      }

      const resolved: Array<{
        id: string;
        fiberCoreId: string;
        fiberCoreSide: FiberCoreSpliceClosurePortConnection['fiberCoreSide'];
        spliceClosurePortId: string;
      }> = [];

      for (const item of updates) {
        const existing = await connectionRepo.findOne({
          where: { id: item.id },
          relations: {
            status: true,
          },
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
          spliceClosurePortId:
            item.spliceClosurePortId ??
            existing.spliceClosurePortId,
        });
      }

      // 3. Prevent two updates targeting the same core side.
      const targetCoreSides = resolved.map(
        (item) => `${item.fiberCoreId}:${item.fiberCoreSide}`,
      );

      if (new Set(targetCoreSides).size !== targetCoreSides.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same Fiber Core side.',
        );
      }

      // 4. Prevent two updates targeting the same closure port.
      const targetPorts = resolved.map(
        (item) => item.spliceClosurePortId,
      );

      if (new Set(targetPorts).size !== targetPorts.length) {
        throw new BadRequestException(
          'Multiple updates cannot use the same Splice Closure Port.',
        );
      }

      // 5. Validate core-side availability, excluding all update IDs.
      for (const item of resolved) {
        await this.fiberCoreConnectionService.validateCoreSideAvailable(
          item.fiberCoreId,
          item.fiberCoreSide,
          manager,
          {
            excludeSpliceClosureConnectionIds: updateIds,
          },
        );
      }

      // 6. Validate target ports against connections outside this batch.
      for (const item of resolved) {
        const query = connectionRepo
          .createQueryBuilder('connection')
          .where(
            'connection.spliceClosurePortId = :portId',
            { portId: item.spliceClosurePortId },
          )
          .andWhere('connection.statusId = :statusId', {
            statusId: activeStatus.id,
          });

        if (updateIds.length) {
          query.andWhere('connection.id NOT IN (:...updateIds)', {
            updateIds,
          });
        }

        if (await query.getOne()) {
          throw new BadRequestException(
            `Splice Closure Port ${item.spliceClosurePortId} is already connected.`,
          );
        }
      }

      // 7. Apply all updates first.
      const updated: FiberCoreSpliceClosurePortConnection[] = [];

      for (const item of updates) {
        updated.push(
          await this.updateInternal(item.id, item, manager, {
            excludeConnectionIds: updateIds,
          }),
        );
      }

      // 8. Create new records after updates.
      const created: FiberCoreSpliceClosurePortConnection[] = [];

      for (const item of creates) {
        created.push(await this.createInternal(item, manager));
      }

      return {
        createdCount: created.length,
        updatedCount: updated.length,
        created,
        updated,
      };
    });
  }

  // =========================================================
  // Find All
  // =========================================================

  async findAll(): Promise<FiberCoreSpliceClosurePortConnection[]> {
    const repo = this.dataSource.getRepository(FiberCoreSpliceClosurePortConnection);

    return repo.find({
      relations: {
        fiberCore: {
          fiberCable: true,
          status: true,
        },
        spliceClosurePort: {
          spliceClosure: true,
        },
        status: true,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  // =========================================================
  // Find One
  // =========================================================

  async findOne(
    id: string,
    manager?: EntityManager,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    const repo = manager ? manager.getRepository(FiberCoreSpliceClosurePortConnection) : this.dataSource.getRepository(FiberCoreSpliceClosurePortConnection);

    const connection = await repo.findOne({
        where: {
          id,
        },
        relations: {
          fiberCore: {
            fiberCable: true,
            status: true,
          },
          spliceClosurePort: {
            spliceClosure: true,
          },
          status: true,
        },
      });

    if (!connection) {
      throw new NotFoundException(
        `Fiber Core Splice Closure Port Connection with ID ${id} not found.`,
      );
    }

    return connection;
  }

  // =========================================================
  // Find by Fiber Core
  // =========================================================

  async findByFiberCore(
    fiberCoreId: string,
  ): Promise<FiberCoreSpliceClosurePortConnection[]> {
    const repo = this.dataSource.getRepository(FiberCoreSpliceClosurePortConnection);

    return repo.find({
      where: {
        fiberCoreId,
      },
      relations: {
        fiberCore: true,
        spliceClosurePort: {
          spliceClosure: true,
        },
        status: true,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  // =========================================================
  // Find by Splice Closure Port
  // =========================================================

  async findBySpliceClosurePort(
    spliceClosurePortId: string,
  ): Promise<FiberCoreSpliceClosurePortConnection[]> {
    const repo = this.dataSource.getRepository(FiberCoreSpliceClosurePortConnection);

    return repo.find({
      where: {
        spliceClosurePortId,
      },
      relations: {
        fiberCore: true,
        spliceClosurePort: {
          spliceClosure: true,
        },
        status: true,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  // =========================================================
  // Update 
  // =========================================================

  async update(
    id: string,
    dto: UpdateFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    return this.dataSource.transaction((manager) =>
      this.updateInternal(id, dto, manager),
    );
  }

  private async updateInternal(
    id: string,
    dto: UpdateFiberCoreSpliceClosurePortConnectionDto,
    manager: EntityManager,
    options?: {
      excludeConnectionIds?: string[];
    },
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    
      const connectionRepo = manager.getRepository(FiberCoreSpliceClosurePortConnection);
      const fiberCoreRepo = manager.getRepository(FiberCore);
      const portRepo = manager.getRepository(SpliceClosurePort);
      const statusRepo = manager.getRepository(FiberCoreSpliceClosurePortConnectionStatus);

      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          status: true,
          fiberCore: true,
          spliceClosurePort: true,
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber Core Splice Closure Port Connection with ID ${id} not found.`,
        );
      }

      if (connection.status.code !== 'ACTIVE') {
        throw new BadRequestException(
          `Connection with ID ${id} is not active.`,
        );
      }

      const activeStatus = await statusRepo.findOne({
        where: { code: 'ACTIVE' },
      });

      if (!activeStatus) {
        throw new NotFoundException(
          'Fiber Core Splice Closure Port Connection status "ACTIVE" not found.',
        );
      }

      const newFiberCoreId = dto.fiberCoreId ?? connection.fiberCoreId;
      const newFiberCoreSide =
        dto.fiberCoreSide ?? connection.fiberCoreSide;
      const newPortId =
        dto.spliceClosurePortId ?? connection.spliceClosurePortId;

      const fiberCore = await fiberCoreRepo.findOne({
        where: { id: newFiberCoreId },
      });

      if (!fiberCore) {
        throw new NotFoundException(
          `Fiber Core with ID ${newFiberCoreId} not found.`,
        );
      }

      const port = await portRepo.findOne({
        where: { id: newPortId },
      });

      if (!port) {
        throw new NotFoundException(
          `Splice Closure Port with ID ${newPortId} not found.`,
        );
      }

      // Ensure the selected core side isn't used by another active connection.
      const excludedConnectionIds = options?.excludeConnectionIds ?? [connection.id];

      await this.fiberCoreConnectionService.validateCoreSideAvailable(
        newFiberCoreId,
        newFiberCoreSide,
        manager,
        {
          excludeSpliceClosureConnectionIds: excludedConnectionIds,
        },
      );

      // Ensure the selected port isn't occupied by another active connection.
      const portConflictQuery = connectionRepo
        .createQueryBuilder('connection')
        .where('connection.spliceClosurePortId = :portId', {
          portId: newPortId,
        })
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
          `Splice Closure Port ${newPortId} is already connected.`,
        );
      }

      const oldFiberCoreId = connection.fiberCoreId;

      connection.fiberCoreId = newFiberCoreId;
      connection.fiberCore = fiberCore;

      connection.fiberCoreSide = newFiberCoreSide;

      connection.spliceClosurePortId = newPortId;
      connection.spliceClosurePort = port;

      if (dto.description !== undefined) {
        connection.description = dto.description ?? null;
      }

      await connectionRepo.save(connection);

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

      return this.findOne(connection.id, manager);
    
  }

  // =========================================================
  // Remove
  // =========================================================

  async remove(id: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const connectionRepo = manager.getRepository(
        FiberCoreSpliceClosurePortConnection,
      );

      const connection = await connectionRepo.findOne({
        where: { id },
        relations: {
          fiberCore: true,
          spliceClosurePort: {
            spliceClosure: true,
          },
          status: true,
        },
      });

      if (!connection) {
        throw new NotFoundException(
          `Fiber Core Splice Closure Port Connection with ID ${id} not found.`,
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