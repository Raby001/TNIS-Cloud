import { Column, CreateDateColumn, Entity, JoinColumn, OneToMany, OneToOne, PrimaryColumn, Unique, UpdateDateColumn } from 'typeorm';
import { Router } from 'src/modules/routers/entities/router.entity';
import { Asset } from 'src/modules/assets/entities/asset.entity';

@Entity('racks')
@Unique(['code'])
export class Rack {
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

  @Column({
    type: 'varchar',
    length: 250,
  })
  code: string;

  @OneToMany(
    () => Router,
    (router) => router.rack,
  )
  routers: Router[];

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt: Date;
}