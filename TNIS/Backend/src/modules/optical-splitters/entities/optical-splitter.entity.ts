import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryColumn } from 'typeorm';
import { SplitterRatio } from './splitter-ratio.entity';
import { OpticalSplitterPort } from './optical-splitter-port.entity';
import { Asset } from 'src/modules/assets/entities/asset.entity';

@Entity('optical_splitters')
export class OpticalSplitter {

  @PrimaryColumn('uuid', { name: 'asset_id' })
  assetId: string;

  @OneToOne(
    () => Asset,
    {
      nullable: false,
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  // ========================================================
  // Splitter Ratio
  // ========================================================

  @Column({
    name: 'splitter_ratio_id',
    type: 'uuid',
  })
  splitterRatioId: string;

  @ManyToOne(
    () => SplitterRatio,
    (splitterRatio) => splitterRatio.opticalSplitters,
    {
      nullable: false,
      onDelete: 'RESTRICT',
    },
  )
  @JoinColumn({
    name: 'splitter_ratio_id',
  })
  splitterRatio: SplitterRatio;

  // ========================================================
  // Ports
  // ========================================================

  @OneToMany(
    () => OpticalSplitterPort,
    (port) => port.opticalSplitter,
  )
  ports: OpticalSplitterPort[];
}