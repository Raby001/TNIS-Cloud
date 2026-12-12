import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { existsSync, unlinkSync } from 'fs';
import { basename, join } from 'path';

import { InfrastructureAttachment } from './entities/infrastructure-attachment.entity';
import { Asset } from '../assets/entities/asset.entity';
import { Site } from '../sites/entities/site.entity';

@Injectable()
export class InfrastructureAttachmentsService {
  private readonly uploadRoot = join(
    process.cwd(),
    'uploads',
  );

  private readonly assetImageDirectory = join(
    this.uploadRoot,
    'asset-images',
  );

  private readonly siteAttachmentDirectory = join(
    this.uploadRoot,
    'site-attachments',
  );

  private readonly assetImageMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  private readonly siteMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  constructor(
    @InjectRepository(InfrastructureAttachment)
    private readonly attachmentRepository: Repository<InfrastructureAttachment>,

    @InjectRepository(Asset)
    private readonly assetRepository: Repository<Asset>,

    @InjectRepository(Site)
    private readonly siteRepository: Repository<Site>,
  ) {}


  // =========================================================
  // Validate file
  // =========================================================

  validateAssetImage(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Image file is required.');
    }

    if (!this.assetImageMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Assets only support JPEG, PNG, and WebP images.',
      );
    }
  }

  validateSiteAttachment(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Attachment file is required.');
    }

    if (!this.siteMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Sites support JPEG, PNG, WebP, PDF, DOC, and DOCX files.',
      );
    }
  }

  // =========================================================
  // Get the attachfile in download way
  // =========================================================

  async getAttachmentFile(attachmentId: string) {
    const attachment = await this.attachmentRepository.findOne({
      where: { id: attachmentId },
    });

    if (!attachment) {
      throw new NotFoundException('Attachment not found.');
    }

    const parentId = attachment.assetId || attachment.siteId;

    if (!parentId) {
      throw new BadRequestException(
        'Attachment does not have a valid parent.',
      );
    }

    const folder = attachment.assetId
      ? 'asset-images'
      : 'site-attachments';

    const filePath = join(
      process.cwd(),
      'uploads',
      folder,
      parentId,
      basename(attachment.storedName),
    );

    if (!existsSync(filePath)) {
      throw new NotFoundException('Attachment file not found.');
    }

    return {
      filePath,
      mimeType: attachment.mimeType,
      originalName: basename(attachment.originalName),
    };
  }

  // =========================================================
  // Upload asset image
  // =========================================================

  async uploadAssetImage(
    assetId: string,
    file: Express.Multer.File,
    userId: string,
  ) {
    this.validateAssetImage(file);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException(
        `Asset with ID ${assetId} not found.`,
      );
    }

    const attachment = this.attachmentRepository.create({
      assetId,
      siteId: null,
      originalName: file.originalname,
      storedName: file.filename,
      fileUrl: '',
      mimeType: file.mimetype,
      fileSize: String(file.size),
      uploadedById: userId,
    });

    const saved = await this.attachmentRepository.save(attachment);

    saved.fileUrl = `/api/v2/attachments/${saved.id}/file`;

    return this.attachmentRepository.save(saved);
  }

  // =========================================================
  // Upload site attachment
  // =========================================================

  async uploadSiteAttachment(
    siteId: string,
    file: Express.Multer.File,
    userId: string,
  ) {
    this.validateSiteAttachment(file);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException(
        `Site with ID ${siteId} not found.`,
      );
    }

    const attachment = this.attachmentRepository.create({
      assetId: null,
      siteId,
      originalName: file.originalname,
      storedName: file.filename,
      fileUrl: '',
      mimeType: file.mimetype,
      fileSize: String(file.size),
      uploadedById: userId,
    });

    const saved = await this.attachmentRepository.save(attachment);

    saved.fileUrl = `/api/v2/attachments/${saved.id}/file`;

    return this.attachmentRepository.save(saved);
  }

  // =========================================================
  // List asset images
  // =========================================================

  async findAssetImages(assetId: string) {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException(
        `Asset with ID ${assetId} not found.`,
      );
    }

    return this.attachmentRepository.find({
      where: { assetId },
      order: { createdAt: 'DESC' },
    });
  }

  // =========================================================
  // List site attachments
  // =========================================================

  async findSiteAttachments(siteId: string) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException(
        `Site with ID ${siteId} not found.`,
      );
    }

    return this.attachmentRepository.find({
      where: { siteId },
      order: { createdAt: 'DESC' },
    });
  }

  // =========================================================
  // Delete attachment
  // =========================================================

  async deleteAttachment(attachmentId: string) {
    const attachment = await this.attachmentRepository.findOne({
      where: { id: attachmentId },
    });

    if (!attachment) {
      throw new NotFoundException(
        `Attachment with ID ${attachmentId} not found.`,
      );
    }

    await this.attachmentRepository.remove(attachment);

    const directory = attachment.assetId
      ? join(this.assetImageDirectory, attachment.assetId)
      : join(this.siteAttachmentDirectory, attachment.siteId!);

    const filePath = join(
      directory,
      basename(attachment.storedName),
    );

    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }

    return {
      message: 'Attachment deleted successfully.',
      id: attachmentId,
    };
  }
}
