import { Asset } from '../entities/asset.entity';

export type AssetTreeNode = Omit<
  Asset,
  'parentAsset' | 'childAssets'
> & {
  children: AssetTreeNode[];
};