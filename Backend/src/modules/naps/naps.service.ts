import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Nap } from './entities/nap.entity';
import { Asset } from '../assets/entities/asset.entity';
import { AssetType } from '../assets/entities/asset-type.entity';
import { CreateNapDto } from './dto/create-nap.dto';
import { UpdateNapDto } from './dto/update-nap.dto';
import { AssetsService } from '../assets/assets.service';
import { OpticalSplitter } from '../optical-splitters/entities/optical-splitter.entity';
import { FiberCoreSplitterConnection } from '../fiber-core-splitter-connections/entities/fiber-core-splitter-connection.entity';
import { InjectRepository } from '@nestjs/typeorm';

@Injectable()
export class NapsService {

  constructor(
    @InjectRepository(Nap)
    private readonly napRepository: Repository<Nap>,
    private readonly dataSource: DataSource,
    private readonly assetService: AssetsService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  async create(
    dto: CreateNapDto,
    userId: string,
  ): Promise<Nap> {
    const nap = await this.dataSource.transaction(
      async (manager) => {
        return this.createInternal(dto, userId, manager);
      },
    );

    return this.findOne(nap.assetId);
  }

  async createInternal(
    dto: CreateNapDto,
    userId: string,
    manager: EntityManager,
  ): Promise<Nap> {

        const napRepo = manager.getRepository(Nap);

        const assetTypeRepo = manager.getRepository(AssetType);

        // Validate Asset Type

        const assetType = await assetTypeRepo.findOne({
            where: {
              id: dto.assetTypeId,
            },
          });

        if (!assetType) {
          throw new NotFoundException(
            `Asset type with ID ${dto.assetTypeId} not found.`,
          );
        }

        if (assetType.qualifier.trim().toUpperCase() !== 'NAP') {
          throw new BadRequestException(
            `Asset type "${assetType.name}" is not a NAP asset type.`,
          );
        }

        // Create Asset through AssetService

        const asset = await this.assetService.createInternal(
            {
              parentAssetId: dto.parentAssetId,
              name: dto.name,
              siteId: dto.siteId,
              assetTypeId: dto.assetTypeId,
              manufacturer: dto.manufacturer,
              model: dto.model,
              lifecycleStatusId: dto.lifecycleStatusId,
              conditionId: dto.conditionId,
              description: dto.description,
              geometry: dto.geometry,

              assetTag: dto.assetTag,
              serialNumber: dto.serialNumber,
              purchaseDate: dto.purchaseDate,
              installationDate: dto.installationDate,
              warrantyStart: dto.warrantyStart,
              warrantyEnd: dto.warrantyEnd,
            },
            userId,
            manager,
          );

        // Create NAP

        const nap = napRepo.create({
          assetId: asset.id,
          asset,
          capacity: dto.capacity,
        });

        const savedNap = await napRepo.save(nap);

        // Return complete NAP

        const result = await napRepo.findOne({
            where: {
              assetId: savedNap.assetId,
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

        if (!result) {
          throw new NotFoundException(
            `NAP with ID ${savedNap.assetId} not found after creation.`,
          );
        }

        return result;

  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<Nap[]> {

    const napRepo = this.dataSource.getRepository(Nap);
    const opticalSplitterRepo = this.dataSource.getRepository(OpticalSplitter);
    const naps = await napRepo.find({
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
      },

      order: {
        assetId: 'ASC',
      },
    });

    return Promise.all(
      naps.map(async (nap) => {

        const splitters = await opticalSplitterRepo.find({
            where: {
              asset: {
                parentAssetId: nap.assetId,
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
          ...nap,
          splitters,
        };
      }),
    );
  }

  // ========================================================
  // Find One
  // ========================================================

  async findOne(id: string) {
    const nap = await this.napRepository.findOne({
      where: {
        assetId: id,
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

    if (!nap) {
      throw new NotFoundException(
        `NAP with ID ${id} not found.`,
      );
    }

    const portDetails = await this.findPorts(id);

    return {
      ...nap,
      ...portDetails,
    };
  }

  // ========================================================
  // Find Ports
  // ========================================================

  async findPorts(id: string) {
    // 1. Verify NAP exists
    const nap = await this.napRepository.findOne({
      where: {
        assetId: id,
      },
    });

    if (!nap) {
      throw new NotFoundException(
        `NAP with ID ${id} not found.`,
      );
    }

    // 2. Find child Optical Splitters
    const opticalSplitterRepo =
      this.dataSource.getRepository(OpticalSplitter);

    const splitters = await opticalSplitterRepo.find({
      where: {
        asset: {
          parentAssetId: id,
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

    // 3. Get child splitter IDs
    const splitterIds = splitters.map(
      (splitter) => splitter.assetId,
    );

    // 4. Find active Fiber Core connections
    const connectionRepo = this.dataSource.getRepository(
      FiberCoreSplitterConnection,
    );

    const connections = splitterIds.length
      ? await connectionRepo.find({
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

    // 5. Map connections by port ID
    const connectionByPortId = new Map(
      connections.map((connection) => [
        connection.opticalSplitterPortId,
        connection,
      ]),
    );

    // 6. Enrich splitter ports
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

    // 7. Aggregate all actual child splitter ports
    const allPorts = enrichedSplitters.flatMap(
      (splitter) => splitter.ports,
    );

    return {
      napAssetId: id,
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
  // Update
  // ========================================================

  async update(
    id: string,
    dto: UpdateNapDto,
    userId: string,
  ): Promise<Nap> {

    return this.dataSource.transaction(
      async (manager) => {

        const napRepo = manager.getRepository(Nap);

        // Find NAP

        const nap = await napRepo.findOne({
          where: {
            assetId: id,
          },
        });

        if (!nap) {
          throw new NotFoundException(
            `NAP with ID ${id} not found.`,
          );
        }

        // Update Asset through AssetService

        await this.assetService.updateInternal(
          nap.assetId,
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

            geometry: dto.geometry,

            purchaseDate: dto.purchaseDate,
            installationDate: dto.installationDate,
            warrantyStart: dto.warrantyStart,
            warrantyEnd: dto.warrantyEnd,
            siteId: dto.siteId,
          },
          userId,
          manager,
        );

        // Update NAP-specific fields

        if (dto.capacity !== undefined) {
          if (dto.capacity < 1) {
            throw new BadRequestException(
              'NAP capacity must be at least 1.',
            );
          }

          nap.capacity = dto.capacity;
        }

        // Save NAP

        await napRepo.save(nap);

        // Return complete NAP

        const result = await napRepo.findOne({
            where: {
              assetId: nap.assetId,
            },

            relations: {
              asset: {
                assetType: true,
                lifecycleStatus: true,
                condition: true,
              },
            },
          });

        if (!result) {
          throw new NotFoundException(
            `NAP with ID ${id} not found after update.`,
          );
        }

        return result;
      },
    );
  }
  // ========================================================
  // Delete
  // ========================================================

  async remove(
    assetId: string,
  ): Promise<{ message: string }> {
    const nap = await this.napRepository.findOne({
      where: {
        assetId,
      },
    });

    if (!nap) {
      throw new NotFoundException(
        `NAP with Asset ID ${assetId} not found.`,
      );
    }

    await this.assetService.remove(assetId);

    return {
      message: `Nap with Asset ID ${assetId} deleted successfully.`,
    }
  }
}