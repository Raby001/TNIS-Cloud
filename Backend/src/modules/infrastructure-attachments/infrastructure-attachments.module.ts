import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { InfrastructureAttachment } from './entities/infrastructure-attachment.entity';
import { InfrastructureAttachmentsService } from './infrastructure-attachments.service';

import { Asset } from '../assets/entities/asset.entity';
import { Site } from '../sites/entities/site.entity';
import { InfrastructureAttachmentsController } from './infrastructure-attachments.controller';
import { AccessControlModule } from '../access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InfrastructureAttachment,
      Asset,
      Site,
    ]),
    AccessControlModule,
  ],
  providers: [
    InfrastructureAttachmentsService,
  ],
  controllers: [
    InfrastructureAttachmentsController
  ],
  exports: [
    InfrastructureAttachmentsService,
  ],
})
export class InfrastructureAttachmentsModule {}
