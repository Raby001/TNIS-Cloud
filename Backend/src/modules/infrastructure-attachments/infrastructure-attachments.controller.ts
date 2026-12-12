import { BadRequestException, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Request, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { InfrastructureAttachmentsService } from './infrastructure-attachments.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { StreamableFile } from '@nestjs/common';
import { createReadStream } from 'fs';


const uploadRoot = join(process.cwd(), 'uploads');

const assetImageMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

const siteMimeTypes = [
  ...assetImageMimeTypes,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

function createUploadInterceptor(
  getDirectory: (request: any) => string,
  allowedMimeTypes: string[],
) {
  return FileInterceptor('file', {
    storage: diskStorage({
      destination: (request, file, callback) => {
        const directory = getDirectory(request);

        mkdirSync(directory, {
          recursive: true,
        });

        callback(null, directory);
      },

      filename: (_request, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();

        callback(
          null,
          `${randomUUID()}${extension}`,
        );
      },
    }),

    limits: {
      fileSize: 20 * 1024 * 1024,
      files: 1,
    },

    fileFilter: (_request, file, callback) => {
      if (!allowedMimeTypes.includes(file.mimetype)) {
        return callback(
          new BadRequestException(
            'Unsupported file type.',
          ),
          false,
        );
      }

      callback(null, true);
    },
  });
}

const assetImageInterceptor = createUploadInterceptor(
  (request) =>
    join(
      uploadRoot,
      'asset-images',
      request.params.assetId,
    ),
  assetImageMimeTypes,
);

const siteAttachmentInterceptor = createUploadInterceptor(
  (request) =>
    join(
      uploadRoot,
      'site-attachments',
      request.params.siteId,
    ),
  siteMimeTypes,
);

@ApiTags('Infrastructure Attachments')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller()
export class InfrastructureAttachmentsController {
  constructor(
    private readonly attachmentsService: InfrastructureAttachmentsService,
  ) {}

  // =========================================================
  // Asset images
  // =========================================================

  @Post('assets/:assetId/images')
  @Permissions('ASSET_UPDATE')
  @UseInterceptors(assetImageInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary: 'Upload an image to an asset',
  })
  uploadAssetImage(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() request: any,
  ) {
    if (!file) {
      throw new BadRequestException('Image file is required.');
    }

    return this.attachmentsService.uploadAssetImage(
      assetId,
      file,
      request.user.id,
    );
  }

  @Get('assets/:assetId/images')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get images attached to an asset',
  })
  findAssetImages(
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.attachmentsService.findAssetImages(assetId);
  }

  // =========================================================
  // Site attachments
  // =========================================================

  @Post('sites/:siteId/attachments')
  @Permissions('ASSET_UPDATE')
  @UseInterceptors(siteAttachmentInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary: 'Upload an image or document to a site',
  })
  uploadSiteAttachment(
    @Param('siteId', ParseUUIDPipe) siteId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() request: any,
  ) {
    if (!file) {
      throw new BadRequestException('Attachment file is required.');
    }

    return this.attachmentsService.uploadSiteAttachment(
      siteId,
      file,
      request.user.id,
    );
  }

  @Get('sites/:siteId/attachments')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get attachments for a site',
  })
  findSiteAttachments(
    @Param('siteId', ParseUUIDPipe) siteId: string,
  ) {
    return this.attachmentsService.findSiteAttachments(siteId);
  }


  @Get('attachments/:attachmentId/file')
  @ApiQuery({
    name: 'disposition',
    required: false,
    enum: ['inline', 'attachment'],
    description: 'Choose whether to preview the file inline or download it as an attachment.',
    example: 'inline',
  })  
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Preview or download an attachment',
  })
  async getAttachmentFile(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Query('disposition') disposition: 'inline' | 'attachment' = 'attachment',
  ) {
    if (!['inline', 'attachment'].includes(disposition)) {
      throw new BadRequestException(
        'Disposition must be inline or attachment.',
      );
    }

    const attachment =
      await this.attachmentsService.getAttachmentFile(attachmentId);

    const safeFilename = attachment.originalName
      .replace(/[\r\n"]/g, '')
      .replace(/[\\/]/g, '_');

    return new StreamableFile(
      createReadStream(attachment.filePath),
      {
        type: attachment.mimeType,
        disposition: `${disposition}; filename="${safeFilename}"`,
      },
    );
  }

  // =========================================================
  // Delete attachment
  // =========================================================

  @Delete('attachments/:attachmentId')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Delete an attachment',
  })
  deleteAttachment(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.attachmentsService.deleteAttachment(attachmentId);
  }
}
