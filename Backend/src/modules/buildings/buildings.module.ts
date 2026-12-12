import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Building } from './entities/building.entity';
import { Site } from '../sites/entities/site.entity';
import { AssetType } from '../assets/entities/asset-type.entity';

import { AssetsModule } from '../assets/assets.module';
import { AccessControlModule } from '../access-control/access-control.module';

import { BuildingsController } from './buildings.controller';
import { BuildingsService } from './buildings.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Building,
      Site,
      AssetType,
    ]),
    AssetsModule,
    AccessControlModule,
  ],
  controllers: [BuildingsController],
  providers: [BuildingsService],
  exports: [BuildingsService],
})
export class BuildingsModule {}