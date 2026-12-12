import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm';

import { Onu } from './onu.entity';
import { FiberCoreOnuConnection } from 'src/modules/fiber-core-onu-connections/entities/fiber-core-onu-connection.entity';

@Entity('onu_ports')
@Unique('UQ_onu_ports_onu_port_number', [
  'onuAssetId',
  'portNumber',
])
export class OnuPort {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // ========================================================
  // ONU
  // ========================================================

  @Column({
    name: 'onu_asset_id',
    type: 'uuid',
  })
  onuAssetId: string;

  @ManyToOne(
    () => Onu,
    (onu) => onu.ports,
    {
      nullable: false,
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({
    name: 'onu_asset_id',
    referencedColumnName: 'assetId',
  })
  onu: Onu;

  @OneToMany(
    () => FiberCoreOnuConnection,
    (connection) => connection.onuPort,
  )
  connections: FiberCoreOnuConnection[];

  // ========================================================
  // Port Number
  // ========================================================

  @Column({
    name: 'port_number',
    type: 'integer',
  })
  portNumber: number;
}