import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { FiberCore } from '../../cables/entities/fiber-core.entity';
import { FiberCoreSide } from '../../cables/enums/fiber-core-side.enum';
import { Onu } from '../../onus/entities/onu.entity';
import { FiberCoreOnuConnectionStatus } from './fiber-core-onu-connection-status.entity';
import { OnuPort } from 'src/modules/onus/entities/onu-port.entity';

@Entity('fiber_core_onu_connections')
export class FiberCoreOnuConnection {

  @PrimaryGeneratedColumn('uuid')
  id: string;

  // ========================================================
  // Fiber Core
  // ========================================================

  @Column({
    name: 'fiber_core_id',
    type: 'uuid',
  })
  fiberCoreId: string;

  @ManyToOne(
    () => FiberCore,
    {
      nullable: false,
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({
    name: 'fiber_core_id',
  })
  fiberCore: FiberCore;

  // ========================================================
  // Fiber Core Side
  // ========================================================

  @Column({
    name: 'fiber_core_side',
    type: 'enum',
    enum: FiberCoreSide,
  })
  fiberCoreSide: FiberCoreSide;


  // ========================================================
  // ONU Port
  // ========================================================

  @Column({
    name: 'onu_port_id',
    type: 'uuid',
  })
  onuPortId: string;

  @ManyToOne(
    () => OnuPort,
    (onuPort) => onuPort.connections,
    {
      nullable: false,
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({
    name: 'onu_port_id',
  })
  onuPort: OnuPort;

  // ========================================================
  // Description
  // ========================================================

  @Column({
    type: 'text',
    nullable: true,
  })
  description: string | null;

  // ========================================================
  // Status
  // ========================================================

  @Column({
    name: 'status_id',
    type: 'uuid',
  })
  statusId: string;

  @ManyToOne(
    () => FiberCoreOnuConnectionStatus,
    {
      nullable: false,
      onDelete: 'RESTRICT',
    },
  )
  @JoinColumn({
    name: 'status_id',
  })
  status: FiberCoreOnuConnectionStatus;

  // ========================================================
  // Timestamps
  // ========================================================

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