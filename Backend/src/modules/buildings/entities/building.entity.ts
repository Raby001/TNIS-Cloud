import { Entity, JoinColumn, OneToOne, PrimaryColumn} from 'typeorm';
import { Asset } from 'src/modules/assets/entities/asset.entity';

@Entity('buildings')
export class Building {
  @PrimaryColumn({
    name: 'asset_id',
    type: 'uuid',
  })
  assetId: string;

  @OneToOne(
    () => Asset,
    {
      nullable: false,
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({
    name: 'asset_id',
  })
  asset: Asset;
}