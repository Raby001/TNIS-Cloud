import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { FiberCoreSplitterConnectionsService } from './fiber-core-splitter-connections.service';
import { CreateFiberCoreSplitterConnectionDto } from './dto/create-fiber-core-splitter-connection.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { UpdateFiberCoreSplitterConnectionDto } from './dto/update-fiber-core-splitter-connection.dto';
import { BulkFiberCoreSplitterConnectionDto } from './dto/bulk-fiber-core-splitter-connection.dto';
import { FiberCoreSplitterConnection } from './entities/fiber-core-splitter-connection.entity';

@ApiTags('Fiber Core Splitter Connections')
@ApiBearerAuth('JWT')
@UseGuards( JwtAuthGuard, PermissionsGuard)
@Controller('fiber-core-splitter-connections')
export class FiberCoreSplitterConnectionsController {

  constructor(
    private readonly service: FiberCoreSplitterConnectionsService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  @Post()
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Connect a fiber core side to an optical splitter input',
  })
  create(
    @Body()
    dto: CreateFiberCoreSplitterConnectionDto,
  ) {
    return this.service.create(dto);
  }
  
  // ========================================================
  // Bulk: create and update
  // ========================================================

  @Post('bulk')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Bulk create and update fiber core splitter connections',
  })
  bulkUpsert(
    @Body() dto: BulkFiberCoreSplitterConnectionDto,
  ) {
    return this.service.bulkUpsert(dto);
  }

  // ========================================================
  // Find All
  // ========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all fiber core splitter connections',
  })
  findAll() {
    return this.service.findAll();
  }

  // ========================================================
  // Find One
  // ========================================================

  @Get(':id')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get a fiber core splitter connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Fiber core splitter connection UUID',
  })
  findOne(
    @Param('id') id: string,
  ) {
    return this.service.findOne(id);
  }

  // ========================================================
  // Find By Optical Splitter Port
  // ========================================================

  @Get('port/:opticalSplitterPortId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Find fiber core splitter connections by optical splitter port',
  })
  @ApiParam({
    name: 'opticalSplitterPortId',
    type: String,
  })
  findByOpticalSplitterPort(
    @Param('opticalSplitterPortId', ParseUUIDPipe)
    opticalSplitterPortId: string,
  ): Promise<FiberCoreSplitterConnection[]> {
    return this.service.findByOpticalSplitterPort(
      opticalSplitterPortId,
    );
  }

  // ========================================================
  // Update
  // ========================================================

  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateFiberCoreSplitterConnectionDto,
  ) {
    return this.service.update(id, dto);
  }

  // ========================================================
  // Disconnect
  // ========================================================

  @Delete(':id')
  @ApiOperation({ summary: 'Delete fiber core splitter connection' })
  @Permissions('ASSET_UPDATE')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.delete(id);
  }
}