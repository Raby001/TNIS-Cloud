import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OpticalSplittersService } from './optical-splitters.service';
import { CreateOpticalSplitterDto } from './dto/create-optical-splitter.dto';
import { UpdateOpticalSplitterDto } from './dto/update-optical-splitter.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import type { Request } from 'express';
import { User } from '../users/entities/user.entity';

@ApiTags('Optical Splitters')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('optical-splitters')
export class OpticalSplittersController {

  constructor(
    private readonly opticalSplittersService: OpticalSplittersService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  @Post()
  @Permissions('ASSET_CREATE')
  @ApiOperation({
    summary: 'Create an optical splitter',
  })
  @ApiResponse({
    status: 201,
    description: 'Optical splitter created successfully.',
  })
  create(
    @Body() dto: CreateOpticalSplitterDto,
    @Req() request: Request,
  ) {
  const user = request.user as User;

    return this.opticalSplittersService.create(dto, user.id);
  }

  // ========================================================
  // Find All
  // ========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all optical splitters',
  })
  findAll() {
    return this.opticalSplittersService.findAll();
  }


  // ========================================================
  // Find Ports
  // ========================================================

  @Get(':id/ports')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all ports of an Optical Splitter',
    description:
      'Returns input and output ports with their availability and active fiber-core connections.',
  })
  @ApiParam({
    name: 'id',
    description: 'Optical Splitter Asset ID.',
  })
  @ApiResponse({
    status: 200,
    description: 'Optical Splitter ports retrieved successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Optical Splitter not found.',
  })
  findPorts(
    @Param('id') id: string,
  ) {
    return this.opticalSplittersService.findPorts(id);
  }

  // ========================================================
  // Find One
  // ========================================================


  @Get(':id')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get an optical splitter by ID',
  })
  @ApiParam({
    name: 'id',
    description: 'Optical splitter UUID',
  })
  findOne(
    @Param('id') id: string,
  ) {
    return this.opticalSplittersService.findOne(id);
  }

  // ========================================================
  // Update
  // ========================================================

  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update an optical splitter',
  })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateOpticalSplitterDto,
    @Req() request: Request,
  ) {
    const user = request.user as User;
    return this.opticalSplittersService.update(
      id,
      dto,
      user.id,
    );
  }

  // ========================================================
  // Delete
  // ========================================================

  @Delete(':id')
  @Permissions('ASSET_DELETE')
  @ApiOperation({
    summary: 'Delete an optical splitter',
  })
  remove(
    @Param('id') id: string,
  ): Promise<{ message: string }> {
    return this.opticalSplittersService.remove(id);
  }
}