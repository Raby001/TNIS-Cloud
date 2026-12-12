import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asset } from 'src/modules/assets/entities/asset.entity';
import { MapFeatureProvider } from '../interfaces/map-feature-provider.interface';
import { MapQueryDto } from '../dto/map-query.dto';

@Injectable()
export class AssetMapFeatureProvider implements MapFeatureProvider {
  constructor(
    @InjectRepository(Asset)
    private readonly assetRepository: Repository<Asset>,
  ) {}

  getType(): string {
    return 'ASSET';
  }

  async getFeatures(query: MapQueryDto): Promise<any[]> {
    const assetTypeIds = this.parseIds(query.assetTypeIds);
    const assetIds = this.parseIds(query.assetIds);

    let visibleIds: string[] | null = null;

    // If the user selects asset types or individual assets,
    // retrieve those assets and optionally their ancestors.
    if (assetTypeIds.length || assetIds.length) {
      const rows: {
        id: string;
        isParentContext: boolean;
      }[] = await this.assetRepository.manager.query(
        `
          WITH RECURSIVE matched_assets AS (
            SELECT id
            FROM assets
            WHERE
              (
                cardinality($1::uuid[]) = 0
                OR asset_type_id = ANY($1::uuid[])
              )
              AND (
                cardinality($2::uuid[]) = 0
                OR id = ANY($2::uuid[])
              )
          ),

          visible_assets AS (
            SELECT
              id,
              false AS is_parent_context
            FROM matched_assets

            UNION

            SELECT
              parent.id,
              true AS is_parent_context
            FROM assets parent
            INNER JOIN visible_assets child
              ON child.id = parent.parent_asset_id
            WHERE $3::boolean = true
          )

          SELECT
            id,
            bool_and(is_parent_context) AS "isParentContext"
          FROM visible_assets
          GROUP BY id
        `,
        [
          assetTypeIds,
          assetIds,
          query.includeParentContext ?? false,
        ],
      );

      visibleIds = rows.map((row) => row.id);

      if (!visibleIds.length) {
        return [];
      }
    }

    const qb = this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.assetType', 'assetType')
      .leftJoinAndSelect('asset.lifecycleStatus', 'lifecycleStatus')
      .leftJoinAndSelect('asset.condition', 'condition')
      .leftJoinAndSelect('asset.site', 'site')
      .leftJoinAndSelect('site.city', 'city')
      .leftJoin('city.province', 'province')
      .addSelect('province.id');

    if (visibleIds) {
      qb.andWhere('asset.id IN (:...visibleIds)', { visibleIds });
    }

    if (query.search) {
      const search = `%${query.search.trim()}%`;

      qb.andWhere(
        `(
          asset.name ILIKE :search
          OR asset.code ILIKE :search
          OR asset.asset_tag ILIKE :search
          OR asset.serial_number ILIKE :search
        )`,
        { search },
      );
    }

    if (query.provinceId) {
      qb.andWhere('province.id = :provinceId', {
        provinceId: query.provinceId,
      });
    }

    if (query.cityId) {
      qb.andWhere('city.id = :cityId', {
        cityId: query.cityId,
      });
    }

    if (query.siteId) {
      qb.andWhere('site.id = :siteId', {
        siteId: query.siteId,
      });
    }

    if (query.lifecycleStatusId) {
      qb.andWhere('lifecycleStatus.id = :lifecycleStatusId', {
        lifecycleStatusId: query.lifecycleStatusId,
      });
    }

    if (query.conditionId) {
      qb.andWhere('condition.id = :conditionId', {
        conditionId: query.conditionId,
      });
    }

    qb.orderBy('asset.code', 'ASC');

    if (query.limit) {
      qb.take(query.limit);
    }

    const assets = await qb.getMany();

    const parentContextIds = new Set<string>();

    if (visibleIds) {
      const rows: {
        id: string;
        isParentContext: boolean;
      }[] = await this.assetRepository.manager.query(
        `
          WITH RECURSIVE matched_assets AS (
            SELECT id
            FROM assets
            WHERE
              (
                cardinality($1::uuid[]) = 0
                OR asset_type_id = ANY($1::uuid[])
              )
              AND (
                cardinality($2::uuid[]) = 0
                OR id = ANY($2::uuid[])
              )
          ),

          visible_assets AS (
            SELECT id, false AS is_parent_context
            FROM matched_assets

            UNION

            SELECT parent.id, true AS is_parent_context
            FROM assets parent
            INNER JOIN visible_assets child
              ON child.id = parent.parent_asset_id
            WHERE $3::boolean = true
          )

          SELECT
            id,
            bool_and(is_parent_context) AS "isParentContext"
          FROM visible_assets
          GROUP BY id
        `,
        [
          assetTypeIds,
          assetIds,
          query.includeParentContext ?? false,
        ],
      );

      for (const row of rows) {
        if (row.isParentContext) {
          parentContextIds.add(row.id);
        }
      }
    }

    return assets.map((asset) => ({
      type: 'Feature',
      geometry: asset.geometry,

      properties: {
        id: asset.id,
        assetId: asset.id,

        type: asset.assetType?.qualifier?.toUpperCase() ?? 'ASSET',

        assetTypeId: asset.assetTypeId,
        assetTypeName: asset.assetType?.name ?? null,
        assetTypeCode: asset.assetType?.code ?? null,

        name: asset.name,
        code: asset.code,
        description: asset.description,

        assetTag: asset.assetTag,
        serialNumber: asset.serialNumber,

        manufacturer: asset.manufacturer,
        model: asset.model,

        parentAssetId: asset.parentAssetId ?? null,

        lifecycleStatusId: asset.lifecycleStatusId,
        lifecycleStatus: asset.lifecycleStatus?.name ?? null,

        conditionId: asset.conditionId,
        condition: asset.condition?.name ?? null,

        siteId: asset.siteId,
        site: asset.site?.name ?? null,

        cityId: asset.site?.city?.id ?? null,
        city: asset.site?.city?.name ?? null,

        provinceId: asset.site?.city?.province?.id ?? null,

        isParentContext: parentContextIds.has(asset.id),
      },
    }));
  }

  private parseIds(value?: string): string[] {
    return value
      ?.split(',')
      .map((id) => id.trim())
      .filter(Boolean) ?? [];
  }
}