import { Controller, Delete, Get, Param, Post, Body, UseGuards, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { FiberCoreRouterPortConnectionService } from './fiber-core-router-port-connection.service';
import { CreateFiberCoreRouterPortConnectionDto } from './dto/create-fiber-core-router-port-connection.dto';
import { UpdateFiberCoreRouterPortConnectionDto } from './dto/update-fiber-core-router-port-connection.dto';
import { BulkFiberCoreRouterPortConnectionDto } from './dto/bulk-fiber-core-router-port-connection.dto';

@ApiTags('Fiber Core Router Port Connections')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('fiber-core-router-port-connections')
export class FiberCoreRouterPortConnectionController {

  constructor(
    private readonly service: FiberCoreRouterPortConnectionService,
  ) {}

  // ========================================================
  // Get All
  // ========================================================


  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all fiber core router port connections',
  })
  findAll() {
    return this.service.findAll();
  }

  // ========================================================
  // Get port by a specific port id
  // ========================================================


  @Get('port/:portId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get fiber core router port connections by router port',
  })
  findByPort(
    @Param('portId') portId: string,
  ) {
    return this.service.findByPort(portId);
  }

  // ========================================================
  // Get one
  // ========================================================

  @Get(':id')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get a fiber core router port connection',
  })
  findOne(
    @Param('id') id: string,
  ) {
    return this.service.findOne(id);
  }

  // ========================================================
  // Create connection
  // ========================================================

  @Post()
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Connect a fiber core to a router port',
  })
  create(
    @Body() dto: CreateFiberCoreRouterPortConnectionDto,
  ) {
    return this.service.create(dto);
  }

  // ========================================================
  // Create bulk
  // ========================================================

  @Post('bulk')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Bulk create and update Fiber Core Router Port connections',
  })
  @ApiResponse({
    status: 200,
    description: 'Connections successfully processed.',
  })
  bulk(
    @Body() dto: BulkFiberCoreRouterPortConnectionDto,
  ) {
    return this.service.bulkUpsert(dto);
  }

  // ========================================================
  // Update
  // ========================================================


  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update a fiber core router port connection',
  })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateFiberCoreRouterPortConnectionDto,
  ) {
    return this.service.update(id, dto);
  }

  // ========================================================
  // Delete
  // ========================================================

  @Delete(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Delete a Fiber Core Router Port connection',
  })
  @ApiResponse({
    status: 204,
    description: 'Connection deleted successfully.',
  })
  remove(
    @Param('id') id: string,
  ): Promise<void> {
    return this.service.remove(id);
  }
}