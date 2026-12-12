import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';

import { BuildingsService } from './buildings.service';
import { CreateBuildingDto } from './dto/create-building.dto';
import { UpdateBuildingDto } from './dto/update-building.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { User } from '../users/entities/user.entity';
import { Asset } from '../assets/entities/asset.entity';

@ApiTags('Buildings')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('buildings')
export class BuildingsController {
  constructor(
    private readonly buildingsService: BuildingsService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  @Post()
  @Permissions('ASSET_CREATE')
  @ApiOperation({
    summary: 'Create a building',
    description:
      'Creates a building under an existing site and automatically generates its hierarchical code.',
  })
  @ApiResponse({
    status: 201,
    description: 'Building created successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Site not found.',
  })
  async create(
    @Body() dto: CreateBuildingDto,
    @Req() request: { user: User },
  ): Promise<Asset> {
    return this.buildingsService.create(
      dto,
      request.user.id,
    );
  }

  // ========================================================
  // Get All
  // ========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all buildings',
  })
  async findAll(): Promise<Asset[]> {
    return this.buildingsService.findAll();
  }

  // ========================================================
  // Get One
  // ========================================================

  @Get(':assetId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get a building',
  })
  @ApiParam({
    name: 'assetId',
    description: 'UUID of the building.',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({
    status: 404,
    description: 'Building not found.',
  })
  async findOne(
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ): Promise<Asset> {
    return this.buildingsService.findOne(assetId);
  }

  // ========================================================
  // Update
  // ========================================================

  @Patch(':assetId')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update a building',
  })
  @ApiParam({
    name: 'assetId',
    description: 'UUID of the building.',
    type: String,
    format: 'uuid',
  })
  async update(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: UpdateBuildingDto,
    @Req() request: { user: User },
  ): Promise<Asset> {
    return this.buildingsService.update(
      assetId,
      dto,
      request.user.id,
    );
  }

  // ========================================================
  // Delete
  // ========================================================

  @Delete(':assetId')
  @Permissions('ASSET_DELETE')
  @ApiOperation({
    summary: 'Delete a building',
  })
  @ApiParam({
    name: 'assetId',
    description: 'UUID of the building.',
    type: String,
    format: 'uuid',
  })
  async remove(
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ): Promise<{ message: string }> {
    return this.buildingsService.remove(assetId);
  }
}
