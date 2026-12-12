import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Geometry } from 'src/common/types/geometry.type';

export type GeometrySource = 'CUSTOM' | 'PARENT' | 'SITE' | 'NONE';

export interface EffectiveAssetGeometry {
  effectiveGeometry: Geometry | null;
  geometrySource: GeometrySource;
}

@Injectable()
export class AssetGeometryService {
  constructor(
    private readonly dataSource: DataSource,
  ) {}

  async resolveMany(
    assetIds: string[],
  ): Promise<Map<string, EffectiveAssetGeometry>> {
    const result = new Map<string, EffectiveAssetGeometry>();

    if (assetIds.length === 0) {
      return result;
    }

    const rows = await this.dataSource.query(
      `
        WITH RECURSIVE ancestry AS (
          -- Start with each requested asset.
          SELECT
            a.id AS requested_asset_id,
            a.id AS ancestor_asset_id,
            a.parent_asset_id,
            a.geometry AS custom_geometry,
            a.site_id,
            0 AS depth,
            ARRAY[a.id] AS visited_ids
          FROM assets a
          WHERE a.id = ANY($1::uuid[])

          UNION ALL

          -- Walk upward through physical parents.
          SELECT
            ancestry.requested_asset_id,
            parent.id,
            parent.parent_asset_id,
            parent.geometry,
            parent.site_id,
            ancestry.depth + 1,
            ancestry.visited_ids || parent.id
          FROM ancestry
          INNER JOIN assets parent
            ON parent.id = ancestry.parent_asset_id
          WHERE
            ancestry.depth < 100
            AND NOT parent.id = ANY(ancestry.visited_ids)
        ),

        -- Closest custom geometry wins.
        custom_candidates AS (
          SELECT DISTINCT ON (requested_asset_id)
            requested_asset_id,
            depth,
            ST_AsGeoJSON(custom_geometry)::json AS geometry
          FROM ancestry
          WHERE custom_geometry IS NOT NULL
          ORDER BY requested_asset_id, depth ASC
        ),

        -- Otherwise, use the closest ancestor's Site geometry.
        parent_site_candidates AS (
          SELECT DISTINCT ON (ancestry.requested_asset_id)
            ancestry.requested_asset_id,
            ST_AsGeoJSON(site.geometry)::json AS geometry
          FROM ancestry
          INNER JOIN sites site
            ON site.id = ancestry.site_id
          WHERE
            ancestry.depth > 0
            AND site.geometry IS NOT NULL
          ORDER BY ancestry.requested_asset_id, ancestry.depth ASC
        ),

        -- Finally, use the requested asset's own Site geometry.
        own_site_candidates AS (
          SELECT
            a.id AS requested_asset_id,
            ST_AsGeoJSON(site.geometry)::json AS geometry
          FROM assets a
          INNER JOIN sites site
            ON site.id = a.site_id
          WHERE
            a.id = ANY($1::uuid[])
            AND site.geometry IS NOT NULL
        )

        SELECT
          requested.id AS "assetId",

          COALESCE(
            custom.geometry,
            parent_site.geometry,
            own_site.geometry
          ) AS "effectiveGeometry",

          CASE
            WHEN custom.geometry IS NOT NULL
              AND custom.depth = 0
              THEN 'CUSTOM'

            WHEN custom.geometry IS NOT NULL
              THEN 'PARENT'

            WHEN parent_site.geometry IS NOT NULL
              THEN 'PARENT'

            WHEN own_site.geometry IS NOT NULL
              THEN 'SITE'

            ELSE 'NONE'
          END AS "geometrySource"

        FROM unnest($1::uuid[]) AS requested(id)

        LEFT JOIN custom_candidates custom
          ON custom.requested_asset_id = requested.id

        LEFT JOIN parent_site_candidates parent_site
          ON parent_site.requested_asset_id = requested.id

        LEFT JOIN own_site_candidates own_site
          ON own_site.requested_asset_id = requested.id
      `,
      [assetIds],
    );

    for (const row of rows) {
      result.set(row.assetId, {
        effectiveGeometry: row.effectiveGeometry,
        geometrySource: row.geometrySource,
      });
    }

    return result;
  }
}