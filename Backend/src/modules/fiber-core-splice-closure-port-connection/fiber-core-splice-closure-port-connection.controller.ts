import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { FiberCoreSpliceClosurePortConnection } from './entities/fiber-core-splice-closure-port-connection.entity';
import { CreateFiberCoreSpliceClosurePortConnectionDto } from './dto/create-fiber-core-splice-closure-port-connection.dto';
import { FiberCoreSpliceClosurePortConnectionsService } from './fiber-core-splice-closure-port-connection.service';
import { UpdateFiberCoreSpliceClosurePortConnectionDto } from './dto/update-fiber-core-splice-closure-port-connection.dto';
import { BulkUpsertResponseDto } from 'src/common/dto/bulk-upsert-response.dto';
import { BulkFiberCoreSpliceClosurePortConnectionDto } from './dto/bulk-fiber-core-splice-closure-port-connection.dto';

@ApiTags('Fiber Core - Splice Closure Port Connections')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('fiber-core-splice-closure-port-connections')
export class FiberCoreSpliceClosurePortConnectionsController {
  constructor(
    private readonly service: FiberCoreSpliceClosurePortConnectionsService,
  ) {}

  // =========================================================
  // Get All
  // =========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary:'Get all Fiber Core - Splice Closure Port connections',
  })
  @ApiResponse({
    status: 200,
    description:'Connections retrieved successfully.',
  })
  async findAll(): Promise<FiberCoreSpliceClosurePortConnection[]> {
    return this.service.findAll();
  }

  // =========================================================
  // Get One
  // =========================================================

  @Get(':id')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary:'Get a Fiber Core - Splice Closure Port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Connection UUID.',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({
    status: 200,
    description:'Connection retrieved successfully.',
  })
  @ApiResponse({
    status: 404,
    description: 'Connection not found.',
  })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    return this.service.findOne(id);
  }

  // =========================================================
  // Create
  // =========================================================

  @Post()
  @Permissions('ASSET_CREATE')
  @ApiOperation({
    summary:'Connect a Fiber Core to a Splice Closure Port',
    description:'Creates an active connection between a Fiber Core side and a Splice Closure Port.',
  })
  @ApiResponse({
    status: 201,
    description:'Connection created successfully.',
  })
  async create(
    @Body() dto: CreateFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    return this.service.create(dto);
  }

  // =========================================================
  // Bulk: create & update
  // =========================================================

  @Post('bulk')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Bulk create and update Fiber Core - Splice Closure Port connections',
  })
  @ApiResponse({
    status: 201,
    description: 'Bulk operation completed successfully.',
  })
  async bulkUpsert(
    @Body() dto: BulkFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<
    BulkUpsertResponseDto<FiberCoreSpliceClosurePortConnection>
  > {
    return this.service.bulkUpsert(dto);
  }


  // =========================================================
  // Get by Fiber Core
  // =========================================================

  @Get('fiber-core/:fiberCoreId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary:'Get connections by Fiber Core',
  })
  @ApiParam({
    name: 'fiberCoreId',
    description: 'Fiber Core UUID.',
    type: String,
    format: 'uuid',
  })
  async findByFiberCore(
    @Param('fiberCoreId', ParseUUIDPipe) fiberCoreId: string,
  ): Promise<FiberCoreSpliceClosurePortConnection[]> {
    return this.service.findByFiberCore(fiberCoreId);
  }

  // =========================================================
  // Get by Splice Closure Port
  // =========================================================

  @Get('splice-closure-port/:spliceClosurePortId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary:'Get connections by Splice Closure Port',
  })
  @ApiParam({
    name: 'spliceClosurePortId',
    description:'Splice Closure Port UUID.',
    type: String,
    format: 'uuid',
  })
  async findBySpliceClosurePort(
    @Param('spliceClosurePortId',ParseUUIDPipe) spliceClosurePortId: string,
  ): Promise<FiberCoreSpliceClosurePortConnection[]> {
    return this.service.findBySpliceClosurePort(
      spliceClosurePortId,
    );
  }

  // =========================================================
  // Update
  // =========================================================

  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update a Fiber Core - Splice Closure Port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Connection UUID.',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({
    status: 200,
    description: 'Connection updated successfully.',
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFiberCoreSpliceClosurePortConnectionDto,
  ): Promise<FiberCoreSpliceClosurePortConnection> {
    return this.service.update(id, dto);
  }


  // =========================================================
  // Delete
  // =========================================================

  @Delete(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Delete a Fiber Core Splice Closure Port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Connection UUID.',
    type: String,
    format: 'uuid',
  })
  @ApiResponse({
    status: 204,
    description: 'Connection deleted successfully.',
  })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.remove(id);
  }

}