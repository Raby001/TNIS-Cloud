import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { Asset } from 'src/modules/assets/entities/asset.entity';

@Entity('naps')
export class Nap {

  @PrimaryColumn('uuid', {name: 'asset_id'})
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

  @Column({
    type: 'int',
  })
  capacity: number;
}