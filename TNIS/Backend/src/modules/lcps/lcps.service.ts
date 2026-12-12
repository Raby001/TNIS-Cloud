import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Lcp } from './entities/lcp.entity';
import { Asset } from '../assets/entities/asset.entity';
import { AssetType } from '../assets/entities/asset-type.entity';
import { OpticalSplitter } from '../optical-splitters/entities/optical-splitter.entity';
import { AssetsService } from '../assets/assets.service';
import { CreateLcpDto } from './dto/create-lcp.dto';
import { UpdateLcpDto } from './dto/update-lcp.dto';
import { DataSource } from 'typeorm';
import { FiberCoreSplitterConnection } from '../fiber-core-splitter-connections/entities/fiber-core-splitter-connection.entity';

@Injectable()
export class LcpsService {
  constructor(
    @InjectRepository(Lcp)
    private readonly lcpRepository: Repository<Lcp>,

    @InjectRepository(AssetType)
    private readonly assetTypeRepository: Repository<AssetType>,

    @InjectRepository(OpticalSplitter)
    private readonly opticalSplitterRepository: Repository<OpticalSplitter>,

    private readonly assetsService: AssetsService,

    private readonly dataSource: DataSource,
  ) {}

  // ========================================================
  // Helper
  // ========================================================

  private async validateLcpAssetType(
    assetTypeId: string,
    manager?: EntityManager,
  ): Promise<AssetType> {
    const assetTypeRepo =
      manager?.getRepository(AssetType) ??
      this.assetTypeRepository;

    const assetType = await assetTypeRepo.findOne({
      where: {
        id: assetTypeId,
      },
    });

    if (!assetType) {
      throw new NotFoundException(
        `Asset type with ID ${assetTypeId} not found.`,
      );
    }

    const qualifier = assetType.qualifier
      ?.trim()
      .toUpperCase();

    if (qualifier !== 'LCP') {
      throw new BadRequestException(
        'The selected asset type must be LCP.',
      );
    }

    return assetType;
  }

  // ========================================================
  // GET ALL
  // ========================================================

  async findAll() {
    const lcps = await this.lcpRepository.find({
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          site: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return Promise.all(
      lcps.map(async (lcp) => {
        const splitters = await this.opticalSplitterRepository.find({
            where: {
              asset: {
                parentAssetId: lcp.assetId,
              },
            },
            relations: {
              asset: {
                assetType: true,
                parentAsset: {
                  assetType: true,
                },
              },
              splitterRatio: true,
            },
            order: {
              assetId: 'ASC',
            },
          });

        return {
          ...lcp,
          splitters,
        };
      }),
    );
  }

  // ========================================================
  // GET ONE
  // ========================================================

  async findOne(assetId: string) {
    const lcp = await this.lcpRepository.findOne({
      where: {
        assetId,
      },
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          site: true,
          createdBy: true,
          updatedBy: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
      },
    });

    if (!lcp) {
      throw new NotFoundException(
        `LCP with Asset ID ${assetId} not found.`,
      );
    }

    const portDetails = await this.findPorts(assetId);

    return {
      ...lcp,
      ...portDetails,
    };
  }

  // ========================================================
  // FIND PORTS
  // ========================================================

  async findPorts(assetId: string) {
    // 1. Verify LCP exists
    const lcp = await this.lcpRepository.findOne({
      where: { assetId },
    });

    if (!lcp) {
      throw new NotFoundException(
        `LCP with Asset ID ${assetId} not found.`,
      );
    }

    // 2. Find all child Optical Splitters
    const splitters = await this.opticalSplitterRepository.find({
      where: {
        asset: {
          parentAssetId: assetId,
        },
      },
      relations: {
        asset: {
          assetType: true,
          parentAsset: {
            assetType: true,
          },
        },
        splitterRatio: true,
        ports: true,
      },
      order: {
        assetId: 'ASC',
      },
    });

    // 3. Get all child splitter IDs
    const splitterIds = splitters.map(
      (splitter) => splitter.assetId,
    );

    // 4. Find active Fiber Core connections
    const connectionRepository = this.dataSource.getRepository(
      FiberCoreSplitterConnection,
    );

    const connections = splitterIds.length
      ? await connectionRepository.find({
          where: splitterIds.map((splitterId) => ({
            opticalSplitterPort: {
              opticalSplitterId: splitterId,
            },
            status: {
              code: 'ACTIVE',
            },
          })),
          relations: {
            status: true,
            fiberCore: {
              fiberCable: true,
              status: true,
            },
            opticalSplitterPort: true,
          },
        })
      : [];

    // 5. Map connections by splitter port ID
    const connectionByPortId = new Map(
      connections.map((connection) => [
        connection.opticalSplitterPortId,
        connection,
      ]),
    );

    // 6. Enrich each child splitter's ports
    const enrichedSplitters = splitters.map((splitter) => {
      const ports = splitter.ports.map((port) => {
        const connection = connectionByPortId.get(port.id);

        if (!connection) {
          return {
            ...port,
            status: 'AVAILABLE',
            connection: null,
          };
        }

        return {
          ...port,
          status: 'USED',
          connection: {
            id: connection.id,
            fiberCoreId: connection.fiberCoreId,
            fiberCoreSide: connection.fiberCoreSide,
            status: connection.status.code,
            fiberCableId: connection.fiberCore.fiberCableId,
            coreNumber: connection.fiberCore.coreNumber,
            fiberCoreStatus: connection.fiberCore.status,
          },
        };
      });

      return {
        ...splitter,
        ports,
        portCount: ports.length,
        usedPortCount: ports.filter(
          (port) => port.status === 'USED',
        ).length,
        availablePortCount: ports.filter(
          (port) => port.status === 'AVAILABLE',
        ).length,
      };
    });

    // 7. Aggregate actual child splitter capacity
    const allPorts = enrichedSplitters.flatMap(
      (splitter) => splitter.ports,
    );

    return {
      lcpAssetId: assetId,
      splitters: enrichedSplitters,
      portCount: allPorts.length,
      usedPortCount: allPorts.filter(
        (port) => port.status === 'USED',
      ).length,
      availablePortCount: allPorts.filter(
        (port) => port.status === 'AVAILABLE',
      ).length,
    };
  }

  // ========================================================
  // POST
  // ========================================================

  async create(
    dto: CreateLcpDto,
    userId: string,
  ): Promise<Lcp> {
    const result = await this.dataSource.transaction(
      async (manager) => {
        return this.createInternal(
          dto,
          userId,
          manager,
        );
      },
    );

    return this.findOne(result.assetId);
  }

  async createInternal(
    dto: CreateLcpDto,
    userId: string,
    manager: EntityManager,
  ): Promise<Lcp>{

        // 1. Validate Asset Type
        await this.validateLcpAssetType(
          dto.assetTypeId,
          manager,
        );

        // 2. Create common Asset
        const asset = await this.assetsService.createInternal(
            {
              parentAssetId: dto.parentAssetId,
              name: dto.name,
              assetTypeId: dto.assetTypeId,
              manufacturer: dto.manufacturer,
              model: dto.model,
              lifecycleStatusId: dto.lifecycleStatusId,
              conditionId: dto.conditionId,
              siteId: dto.siteId,

              assetTag: dto.assetTag,
              serialNumber: dto.serialNumber,
              description: dto.description,

              purchaseDate: dto.purchaseDate,
              installationDate: dto.installationDate,

              warrantyStart: dto.warrantyStart,
              warrantyEnd: dto.warrantyEnd,

              geometry: dto.geometry,
            },
            userId,
            manager,
          );

        // 3. Create LCP-specific record
        const lcp = manager.getRepository(Lcp).create({
          assetId: asset.id,
          asset,

          splitterCapacity: dto.splitterCapacity,
        });

        await manager.getRepository(Lcp).save(lcp);

        // 4. Return complete LCP
        return this.findOneWithinTransaction(
          asset.id,
          manager,
        );

  }

  // ========================================================
  // PATCH
  // ========================================================

  async update(
    assetId: string,
    dto: UpdateLcpDto,
    userId: string,
  ) {
    return this.lcpRepository.manager.transaction(
      async (manager) => {
        const lcpRepo = manager.getRepository(Lcp);

        const lcp = await lcpRepo.findOne({
          where: {
            assetId,
          },
          relations: {
            asset: {
              assetType: true,
            },
          },
        });

        if (!lcp) {
          throw new NotFoundException(
            `LCP with Asset ID ${assetId} not found.`,
          );
        }

        // ================================================
        // Update common Asset
        // ================================================

        const updatedAsset = await this.assetsService.updateInternal(
            assetId,
            {
              parentAssetId: dto.parentAssetId,
              name: dto.name,
              manufacturer: dto.manufacturer,
              model: dto.model,
              lifecycleStatusId: dto.lifecycleStatusId,
              conditionId: dto.conditionId,
              assetTag: dto.assetTag,
              serialNumber: dto.serialNumber,
              description: dto.description,

              purchaseDate: dto.purchaseDate,
              installationDate: dto.installationDate,

              warrantyStart: dto.warrantyStart,
              warrantyEnd: dto.warrantyEnd,

              geometry: dto.geometry,
              siteId: dto.siteId,
            },
            userId,
            manager,
          );

        // ================================================
        // Update LCP-specific fields
        // ================================================
        if (dto.splitterCapacity !== undefined) {
          if (dto.splitterCapacity < 1) {
            throw new BadRequestException(
              'LCP splitter capacity must be at least 1.',
            );
          }

          const currentSplitterCount = await manager
            .getRepository(OpticalSplitter)
            .createQueryBuilder('splitter')
            .innerJoin('splitter.asset', 'asset')
            .where('asset.parent_asset_id = :assetId', { assetId })
            .getCount();

          if (dto.splitterCapacity < currentSplitterCount) {
            throw new BadRequestException(
              `Cannot reduce LCP splitter capacity below its current splitter count. Current splitters: ${currentSplitterCount}.`,
            );
          }

          lcp.splitterCapacity = dto.splitterCapacity;
        }

        await lcpRepo.save(lcp);

        return this.findOneWithinTransaction(
          assetId,
          manager,
        );
      },
    );
  }

  // ========================================================
  // DELETE
  // ========================================================

  async remove(
    assetId: string,
  ) {
    const lcp = await this.lcpRepository.findOne({
      where: {
        assetId,
      },
    });

    if (!lcp) {
      throw new NotFoundException(
        `LCP with Asset ID ${assetId} not found.`,
      );
    }

    await this.assetsService.remove(assetId);

    return {
      message: `LCP with Asset ID ${assetId} deleted successfully.`,
    };
  }

  // ========================================================
  // Internal findOne
  // ========================================================

  private async findOneWithinTransaction(
    assetId: string,
    manager: EntityManager,
  ) {
    const lcpRepo = manager.getRepository(Lcp);
    const splitterRepo = manager.getRepository(OpticalSplitter);

    const lcp = await lcpRepo.findOne({
      where: {
        assetId,
      },
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          site: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
      },
    });

    if (!lcp) {
      throw new NotFoundException(
        `LCP with Asset ID ${assetId} not found.`,
      );
    }

    const splitters = await splitterRepo.find({
      where: {
        asset: {
          parentAssetId: lcp.assetId,
        },
      },
      relations: {
        asset: {
          assetType: true,
          parentAsset: {
            assetType: true,
          },
        },
        splitterRatio: true,
        ports: true,
      },
      order: {
        assetId: 'ASC',
      },
    });

    return {
      ...lcp,
      splitters,
    };
  }
}