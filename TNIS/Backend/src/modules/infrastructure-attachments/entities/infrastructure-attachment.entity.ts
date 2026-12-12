import { Check, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Asset } from '../../assets/entities/asset.entity';
import { Site } from '../../sites/entities/site.entity';
import { User } from '../../users/entities/user.entity';

@Entity('infrastructure_attachments')
@Check(
  'CHK_infrastructure_attachment_single_parent',
  '(asset_id IS NOT NULL AND site_id IS NULL) OR (asset_id IS NULL AND site_id IS NOT NULL)',
)
export class InfrastructureAttachment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // =========================================================
  // Parent: Asset
  // =========================================================

  @Column({
    name: 'asset_id',
    type: 'uuid',
    nullable: true,
  })
  assetId: string | null;

  @ManyToOne(() => Asset, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'asset_id',
  })
  asset: Asset | null;

  // =========================================================
  // Parent: Site
  // =========================================================

  @Column({
    name: 'site_id',
    type: 'uuid',
    nullable: true,
  })
  siteId: string | null;

  @ManyToOne(() => Site, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'site_id',
  })
  site: Site | null;

  // =========================================================
  // File information
  // =========================================================

  @Column({
    name: 'original_name',
    type: 'varchar',
    length: 255,
  })
  originalName: string;

  @Column({
    name: 'stored_name',
    type: 'varchar',
    length: 255,
    unique: true,
  })
  storedName: string;

  @Column({
    name: 'file_url',
    type: 'text',
  })
  fileUrl: string;

  @Column({
    name: 'mime_type',
    type: 'varchar',
    length: 100,
  })
  mimeType: string;

  @Column({
    name: 'file_size',
    type: 'bigint',
  })
  fileSize: string;

  // =========================================================
  // Uploaded by
  // =========================================================

  @Column({
    name: 'uploaded_by_id',
    type: 'uuid',
    nullable: true,
  })
  uploadedById: string | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({
    name: 'uploaded_by_id',
  })
  uploadedBy: User | null;

  // =========================================================
  // Timestamp
  // =========================================================

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt: Date;
}