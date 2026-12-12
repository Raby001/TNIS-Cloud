import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Rack } from './entities/rack.entity';
import { Asset } from '../assets/entities/asset.entity';
import { RacksController } from './racks.controller';
import { RacksService } from './racks.service';
import { AssetsModule } from '../assets/assets.module';
import { AccessControlModule } from '../access-control/access-control.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Rack,
      Asset,
    ]),
    AssetsModule,
    AccessControlModule,
  ],
  controllers: [RacksController],
  providers: [RacksService],
  exports: [RacksService],
})
export class RacksModule {}