
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Building } from './entities/building.entity';
import { Site } from '../sites/entities/site.entity';
import { Asset } from '../assets/entities/asset.entity';
import { AssetType } from '../assets/entities/asset-type.entity';

import { AssetsService } from '../assets/assets.service';
import { CreateBuildingDto } from './dto/create-building.dto';
import { UpdateBuildingDto } from './dto/update-building.dto';

@Injectable()
export class BuildingsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly assetsService: AssetsService,

    @InjectRepository(Building)
    private readonly buildingRepository: Repository<Building>,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  async create(dto: CreateBuildingDto, userId: string): Promise<Asset> {
    return this.dataSource.transaction(async (manager) => {
      const siteRepo = manager.getRepository(Site);
      const assetTypeRepo = manager.getRepository(AssetType);
      const buildingRepo = manager.getRepository(Building);

      let site: Site | null = null;

      if (dto.siteId) {
        site = await siteRepo.findOne({
          where: { id: dto.siteId },
        });

        if (!site) {
          throw new NotFoundException(
            `Site with ID ${dto.siteId} not found.`,
          );
        }
      }

      const buildingType = await assetTypeRepo.findOne({
        where: { code: 'BUILDING' },
      });

      if (!buildingType) {
        throw new NotFoundException(
          'Building asset type was not found.',
        );
      }

      const asset = await this.assetsService.createInternal(
        {
          name: dto.name,
          description: dto.description,
          siteId: site?.id,
          assetTypeId: buildingType.id,
          geometry: dto.geometry,
        },
        userId,
        manager,
      );

      const building = buildingRepo.create({
        assetId: asset.id,
        asset,
      });

      await buildingRepo.save(building);

      return asset;
    });
  }

  // ========================================================
  // Find All
  // ========================================================

  async findAll(): Promise<Asset[]> {
    const buildings = await this.buildingRepository.find({
      relations: {
        asset: {
          assetType: true,
          site: true,
        },
      },
      order: {
        asset: {
          code: 'ASC',
        },
      },
    });

    return buildings.map((building) => building.asset);
  }

  // ========================================================
  // Find One
  // ========================================================

  async findOne(id: string): Promise<Asset> {
    const building = await this.buildingRepository.findOne({
      where: { assetId: id },
      relations: {
        asset: {
          assetType: true,
          site: true,
          parentAsset: true,
          childAssets: true,
        },
      },
    });

    if (!building) {
      throw new NotFoundException(
        `Building with ID ${id} not found.`,
      );
    }

    return building.asset;
  }

  // ========================================================
  // Update
  // ========================================================

  async update(
    id: string,
    dto: UpdateBuildingDto,
    userId: string,
  ): Promise<Asset> {
    await this.dataSource.transaction(async (manager) => {
      const buildingRepo = manager.getRepository(Building);

      const building = await buildingRepo.findOne({
        where: { assetId: id },
      });

      if (!building) {
        throw new NotFoundException(
          `Building with ID ${id} not found.`,
        );
      }

      await this.assetsService.updateInternal(
        id,
        {
          name: dto.name,
          description: dto.description,
          geometry: dto.geometry,
          siteId: dto.siteId,
        },
        userId,
        manager,
      );
    });

    return this.findOne(id);
  }

  // ========================================================
  // Delete
  // ========================================================
  async remove(id: string): Promise<{ message: string }> {
    const building = await this.buildingRepository.findOne({
      where: { assetId: id },
    });

    if (!building) {
      throw new NotFoundException(
        `Building with ID ${id} not found.`,
      );
    }

    await this.assetsService.remove(id);

    return {
      message: `Building with Asset ID ${id} deleted successfully.`,
    };
  }
}
