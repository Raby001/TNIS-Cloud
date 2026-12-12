import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';

import { Rack } from './entities/rack.entity';
import { Asset } from '../assets/entities/asset.entity';
import { AssetType } from '../assets/entities/asset-type.entity';
import { AssetLifecycleStatus } from '../assets/entities/asset-lifecycle-status.entity';
import { AssetCondition } from '../assets/entities/asset-condition.entity';

import { CreateRackDto } from './dto/create-rack.dto';
import { UpdateRackDto } from './dto/update-rack.dto';

import { AssetsService } from '../assets/assets.service';

@Injectable()
export class RacksService {
  constructor(
    private readonly dataSource: DataSource,

    @InjectRepository(Rack)
    private readonly rackRepository: Repository<Rack>,

    private readonly assetsService: AssetsService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  async create(
    dto: CreateRackDto,
    userId: string,
  ): Promise<Rack> {
    const result = await this.dataSource.transaction(
      async (manager) => {
        return this.createInternal(dto, userId, manager);
      },
    );

    return this.findOne(result.assetId);
  }

  async createInternal(
    dto: CreateRackDto,
    userId: string,
    manager: EntityManager,
  ): Promise<Rack> {
    const rackRepo = manager.getRepository(Rack);
    const assetRepo = manager.getRepository(Asset);
    const assetTypeRepo = manager.getRepository(AssetType);
    const lifecycleStatusRepo = manager.getRepository(AssetLifecycleStatus);
    const conditionRepo = manager.getRepository(AssetCondition);

    // --------------------------------------------------
    // 1. Find parent Building
    // --------------------------------------------------

    const parentAsset = await assetRepo.findOne({
      where: {
        id: dto.parentAssetId,
      },
      relations: {
        assetType: true,
      },
    });

    if (!parentAsset) {
      throw new NotFoundException(
        `Parent Asset with ID ${dto.parentAssetId} not found.`,
      );
    }

    if (parentAsset.assetType.code !== 'BUILDING') {
      throw new BadRequestException(
        'A Rack must be contained by a Building.',
      );
    }

    // --------------------------------------------------
    // 2. Find Rack Asset Type
    // --------------------------------------------------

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

    if (assetType.code !== 'RACK') {
      throw new BadRequestException(
        'The Asset Type must be RACK.',
      );
    }

    // --------------------------------------------------
    // 3. Validate lifecycle status and condition
    // --------------------------------------------------

    const lifecycleStatus = await lifecycleStatusRepo.findOne({
      where: {
        id: dto.lifecycleStatusId,
      },
    });

    if (!lifecycleStatus) {
      throw new NotFoundException(
        `Lifecycle status with ID ${dto.lifecycleStatusId} not found.`,
      );
    }

    const condition = await conditionRepo.findOne({
      where: {
        id: dto.conditionId,
      },
    });

    if (!condition) {
      throw new NotFoundException(
        `Asset condition with ID ${dto.conditionId} not found.`,
      );
    }

    // --------------------------------------------------
    // 4. Generate Rack structural code
    // --------------------------------------------------

    const existingRacks = await rackRepo
      .createQueryBuilder('rack')
      .innerJoin('rack.asset', 'asset')
      .where('asset.parent_asset_id = :parentAssetId', {
        parentAssetId: parentAsset.id,
      })
      .select(['rack.code'])
      .getMany();

    const rackCodePrefix = `${parentAsset.code}.${assetType.qualifier}`;

    const rackNumbers = existingRacks
      .map((rack) => {
        if (!rack.code.startsWith(`${rackCodePrefix}`)) {
          return 0;
        }

        const suffix = rack.code.slice(rackCodePrefix.length);

        return /^\d+$/.test(suffix) ? Number(suffix) : 0;
      });

    const nextRackNumber = Math.max(0, ...rackNumbers) + 1;

    const rackCode = `${rackCodePrefix}${String(nextRackNumber).padStart(2, '0')}`;
    // --------------------------------------------------
    // 5. Create base Asset
    // --------------------------------------------------

    const asset = await this.assetsService.createInternal(
      {
        name: dto.name,
        description: dto.description,

        assetTypeId: dto.assetTypeId,
        parentAssetId: dto.parentAssetId,
        siteId: dto.siteId,

        manufacturer: dto.manufacturer,
        model: dto.model,

        lifecycleStatusId: dto.lifecycleStatusId,
        conditionId: dto.conditionId,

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

    // --------------------------------------------------
    // 6. Create Rack subtype
    // --------------------------------------------------

    const rack = rackRepo.create({
      assetId: asset.id,
      asset,
      code: rackCode,
    });

    await rackRepo.save(rack);

    // --------------------------------------------------
    // 7. Return
    // --------------------------------------------------

    const result = await rackRepo.findOne({
      where: {
        assetId: rack.assetId,
      },
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          site: true,
          parentAsset: {
            assetType: true,
            site: true,
          },
        },
        routers: true,
      },
    });

    if (!result) {
      throw new NotFoundException(
        `Rack with ID ${rack.assetId} not found after creation.`,
      );
    }

    return result;
  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<Rack[]> {
    return this.rackRepository.find({
      relations: {
        asset: {
          assetType: true,
          lifecycleStatus: true,
          condition: true,
          site: true,
          parentAsset: {
            assetType: true,
            site: true,
          },
        },
        routers: true,
      },
      order: {
        code: 'ASC',
      },
    });
  }

  // ========================================================
  // Find One
  // ========================================================

  async findOne(id: string): Promise<Rack> {
    const rack = await this.rackRepository.findOne({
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
            site: true,
          },
        },
        routers: true,
      },
    });

    if (!rack) {
      throw new NotFoundException(
        `Rack with ID ${id} not found.`,
      );
    }

    return rack;
  }

  // ========================================================
  // Update
  // ========================================================

  async update(
    id: string,
    dto: UpdateRackDto,
    userId: string,
  ): Promise<Rack> {
    return this.dataSource.transaction(async (manager) => {
      const rackRepo = manager.getRepository(Rack);

      const rack = await rackRepo.findOne({
        where: {
          assetId: id,
        },
      });

      if (!rack) {
        throw new NotFoundException(
          `Rack with ID ${id} not found.`,
        );
      }

      await this.assetsService.updateInternal(
        rack.assetId,
        {
          name: dto.name,
          description: dto.description,
          assetTag: dto.assetTag,
          serialNumber: dto.serialNumber,

          purchaseDate: dto.purchaseDate,
          installationDate: dto.installationDate,

          warrantyStart: dto.warrantyStart,
          warrantyEnd: dto.warrantyEnd,

          manufacturer: dto.manufacturer,
          model: dto.model,

          lifecycleStatusId: dto.lifecycleStatusId,
          conditionId: dto.conditionId,
          siteId: dto.siteId,
        },
        userId,
        manager,
      );

      const result = await rackRepo.findOne({
        where: {
          assetId: rack.assetId,
        },
        relations: {
          asset: {
            assetType: true,
            lifecycleStatus: true,
            condition: true,
            site: true,
            parentAsset: {
              assetType: true,
              site: true,
            },
          },
          routers: true,
        },
      });

      if (!result) {
        throw new NotFoundException(
          `Rack with ID ${id} not found after update.`,
        );
      }

      return result;
    });
  }

  // ========================================================
  // Delete
  // ========================================================

  async remove(id: string): Promise<{ message: string }> {
    const rack = await this.rackRepository.findOne({
      where: {
        assetId: id,
      },
    });

    if (!rack) {
      throw new NotFoundException(
        `Rack with Asset ID ${id} not found.`,
      );
    }

    await this.assetsService.remove(id);

    return {
      message: `Rack with Asset ID ${id} deleted successfully.`,
    };
  }
}