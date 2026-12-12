import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { MAP_FEATURE_PROVIDERS, MAP_FEATURE_TYPES } from './constants/map.constants';
import { MapFeatureProvider } from './interfaces/map-feature-provider.interface';
import { MapQueryDto } from './dto/map-query.dto';
import { MapSymbolsService } from '../map-symbols/map-symbols.service';
import { AssetGeometryService } from '../assets/services/asset-geometry.service';
import { isUUID } from 'class-validator';

@Injectable()
export class MapService {
  constructor(
    @Inject(MAP_FEATURE_PROVIDERS)
    private readonly providers: MapFeatureProvider[],

    private readonly mapSymbolsService: MapSymbolsService,

    private readonly assetGeometryService: AssetGeometryService,
  ) {}

  private parseUuidFilter(
    value: string | undefined,
    fieldName: string,
  ): string[] {
    if (!value) {
      return [];
    }

    const ids = value
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    const invalidIds = ids.filter((id) => !isUUID(id));

    if (invalidIds.length) {
      throw new BadRequestException(
        `Invalid UUID value in ${fieldName}: ${invalidIds.join(', ')}`,
      );
    }

    return [...new Set(ids)];
  }

  // ========================================================
  // Get Map Features
  // ========================================================
  async findFeatures(query: MapQueryDto) {
    const requestedTypes = this.parseTypes(query.types);

    this.validateTypes(requestedTypes);

    const assetTypeIds = this.parseUuidFilter(
      query.assetTypeIds,
      'assetTypeIds',
    );

    const assetIds = this.parseUuidFilter(
      query.assetIds,
      'assetIds',
    );

    const hasAssetFilters =
      assetTypeIds.length > 0 || assetIds.length > 0;

    const selectedProviders = this.getSelectedProviders(
      requestedTypes,
      hasAssetFilters,
    );

    const featureArrays = await Promise.all(
      selectedProviders.map((provider) =>
        provider.getFeatures(query),
      ),
    );

    let features = featureArrays.flat();

    // Find generic provider results.
    const genericProviderIndex = selectedProviders.findIndex(
      (provider) => provider.getType() === 'ASSET',
    );

    const genericFeatures =
      genericProviderIndex >= 0
        ? featureArrays[genericProviderIndex]
        : [];

    // When filters are active, retain only matching assets
    // and requested parent-context assets.
    if (hasAssetFilters) {
      const allowedAssetIds = new Set(
        genericFeatures
          .map((feature) => feature.properties?.assetId)
          .filter(Boolean),
      );

      features = features.filter((feature) => {
        const assetId = feature.properties?.assetId;

        // Non-asset features, such as Site, are unaffected.
        if (!assetId) {
          return true;
        }

        return allowedAssetIds.has(assetId);
      });
    }

    // Resolve inherited geometry for every asset feature.
    const assetIdsToResolve = [
      ...new Set(
        features
          .map((feature) => feature.properties?.assetId)
          .filter(Boolean),
      ),
    ];

    const geometryMap =
      await this.assetGeometryService.resolveMany(
        assetIdsToResolve,
      );

    const parentContextMap = new Map<string, boolean>(
      genericFeatures.map((feature) => [
        feature.properties.assetId,
        feature.properties.isParentContext ?? false,
      ]),
    );

    // Apply geometry and map visibility.
    features = features.flatMap((feature) => {
      const properties = feature.properties ?? {};
      const assetId = properties.assetId;

      // Non-asset feature: keep its own geometry.
      if (!assetId) {
        return feature.geometry
          ? [feature]
          : [];
      }

      const resolved = geometryMap.get(assetId);

      if (!resolved?.effectiveGeometry) {
        return [];
      }

      const isParentContext =
        parentContextMap.get(assetId) ?? false;

      const isExplicitlySelected =
        hasAssetFilters && !isParentContext;

      // Default mode: only assets with their own geometry.
      // Filtered mode: selected assets are visible even
      // when they inherit geometry.
      const showOnMap = hasAssetFilters
        ? isExplicitlySelected ||
          (query.includeParentContext === true && isParentContext)
        : resolved.geometrySource === 'CUSTOM';

      if (!showOnMap) {
        return [];
      }

      return [
        {
          ...feature,
          geometry: resolved.effectiveGeometry,
          properties: {
            ...properties,
            geometrySource: resolved.geometrySource,
            showOnMap: true,
            isParentContext,
          },
        },
      ];
    });

    // Prefer specialized features over generic features
    // when the same asset is returned by both providers.
    const seenAssetIds = new Set<string>();

    features = features.filter((feature) => {
      const assetId = feature.properties?.assetId;

      if (!assetId) {
        return true;
      }

      if (seenAssetIds.has(assetId)) {
        return false;
      }

      seenAssetIds.add(assetId);
      return true;
    });

    // Load icon configurations once.
    const {
      assetTypeIcons,
      siteOverrides,
      defaultSiteIcon,
    } = await this.mapSymbolsService.getMapIconConfigurations();

    const assetTypeIconMap = new Map(
      assetTypeIcons.map((item) => [
        item.assetTypeId,
        {
          url: item.iconUrl,
          mimeType: item.mimeType,
        },
      ]),
    );

    const siteIconOverrideMap = new Map(
      siteOverrides.map((item) => [
        item.siteId,
        {
          url: item.iconUrl,
          mimeType: item.mimeType,
        },
      ]),
    );

    const defaultSiteIconData = defaultSiteIcon
      ? {
          url: defaultSiteIcon.iconUrl,
          mimeType: defaultSiteIcon.mimeType,
        }
      : null;

    const enrichedFeatures = features.map((feature) => {
      const properties = feature.properties ?? {};

      if (properties.type === 'SITE') {
        const icon =
          siteIconOverrideMap.get(properties.id) ??
          defaultSiteIconData;

        return {
          ...feature,
          properties: {
            ...properties,
            icon,
          },
        };
      }

      const icon = properties.assetTypeId
        ? assetTypeIconMap.get(properties.assetTypeId) ?? null
        : null;

      return {
        ...feature,
        properties: {
          ...properties,
          icon,
        },
      };
    });

    return {
      type: 'FeatureCollection',
      features: enrichedFeatures,
    };
  }

  // ========================================================
  // Map Statistics
  // ========================================================

  async getStatistics(query: MapQueryDto) {
    const collection = await this.findFeatures({
      ...query,
      limit: undefined,
    });

    const layers: Record<string, number> = {};

    for (const feature of collection.features) {
      const type = feature.properties?.type ?? 'UNKNOWN';

      layers[type] = (layers[type] ?? 0) + 1;
    }

    const total = Object.values(layers).reduce(
      (sum, count) => sum + count,
      0,
    );

    return {
      total,
      layers,
    };
  }

  // ========================================================
  // Parse Requested Types
  // ========================================================

  private parseTypes(
    types?: string,
  ): string[] | undefined {
    return types
      ?.split(',')
      .map((type) =>
        type.trim().toUpperCase(),
      )
      .filter(Boolean);
  }

  // ========================================================
  // Validate Requested Types
  // ========================================================

  private validateTypes(
    requestedTypes?: string[],
  ): void {
    if (!requestedTypes?.length) {
      return;
    }

    const invalidTypes = requestedTypes.filter(
        (type) =>
          !MAP_FEATURE_TYPES.includes(
            type as (typeof MAP_FEATURE_TYPES)[number],
          ),
      );

    if (invalidTypes.length > 0) {
      throw new BadRequestException(
        `Unsupported map feature type(s): ${invalidTypes.join(', ')}`,
      );
    }
  }

  // ========================================================
  // Select Providers
  // ========================================================

  private getSelectedProviders(
    requestedTypes?: string[],
    hasAssetFilters = false,
  ): MapFeatureProvider[] {
    if (!requestedTypes?.length) {
      return this.providers;
    }

    const selected = this.providers.filter((provider) =>
      requestedTypes.includes(provider.getType()),
    );

    // Asset filters require the generic provider,
    // even when the user selected a specialized layer.
    if (hasAssetFilters) {
      const genericProvider = this.providers.find(
        (provider) => provider.getType() === 'ASSET',
      );

      if (
        genericProvider &&
        !selected.includes(genericProvider)
      ) {
        selected.push(genericProvider);
      }
    }

    return selected;
  }
}