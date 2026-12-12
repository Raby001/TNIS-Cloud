import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { FiberCoreOccPortConnection } from './entities/fiber-core-occ-port-connection.entity';
import { FiberCoreOccPortConnectionService } from './fiber-core-occ-port-connection.service';
import { CreateFiberCoreOccPortConnectionDto } from './dto/create-fiber-core-occ-port-connection.dto';
import { UpdateFiberCoreOccPortConnectionDto } from './dto/update-fiber-core-occ-port-connection.dto';
import { BulkFiberCoreOccPortConnectionDto } from './dto/bulk-fiber-core-occ-port-connection.dto';

@ApiTags('Fiber Core OCC Port Connections')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('fiber-core-occ-port-connections')
export class FiberCoreOccPortConnectionController {

  constructor(
    private readonly service: FiberCoreOccPortConnectionService,
  ) {}

  // ========================================================
  // Find All
  // ========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all fiber core OCC port connections',
  })
  @ApiResponse({
    status: 200,
    description:
      'Fiber core OCC port connections retrieved successfully.',
  })
  findAll(): Promise<FiberCoreOccPortConnection[]> {
    return this.service.findAll();
  }

  // ========================================================
  // Find By OCC Port
  // ========================================================

  @Get('port/:occPortId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get connections for an OCC port',
  })
  @ApiParam({
    name: 'occPortId',
    description: 'UUID of the OCC port.',
    type: String,
    format: 'uuid',
  })
  findByOccPort(
    @Param('occPortId', ParseUUIDPipe)
    occPortId: string,
  ): Promise<FiberCoreOccPortConnection[]> {
    return this.service.findByOccPort(occPortId);
  }

  // ========================================================
  // Find One
  // ========================================================

  @Get(':id')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get a fiber core OCC port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the OCC port connection.',
    type: String,
    format: 'uuid',
  })
  findOne(
    @Param('id', ParseUUIDPipe)
    id: string,
  ): Promise<FiberCoreOccPortConnection> {
    return this.service.findOne(id);
  }

  // ========================================================
  // Create
  // ========================================================

  @Post()
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Connect a fiber core side to an OCC port',
  })
  @ApiResponse({
    status: 201,
    description:
      'Fiber core OCC port connection created successfully.',
  })
  create(
    @Body()
    dto: CreateFiberCoreOccPortConnectionDto,
  ): Promise<FiberCoreOccPortConnection> {
    return this.service.create(dto);
  }

  // ========================================================
  // Create the bulk connection
  // ========================================================

  @Post('bulk')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Bulk create and update fiber core OCC port connections',
    description:
      'Updates existing OCC port connections first, then creates new connections. All operations are processed in a single transaction.',
  })
  @ApiBody({
    type: BulkFiberCoreOccPortConnectionDto,
    description: 'Connection records to update and create.',
  })
  @ApiResponse({
    status: 200,
    description: 'OCC port connections successfully created and updated.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid input or connection conflicts.',
  })
  @ApiResponse({
    status: 404,
    description: 'Referenced connection, Fiber Core, or OCC Port not found.',
  })
  bulkUpsert(
    @Body() dto: BulkFiberCoreOccPortConnectionDto,
  ) {
    return this.service.bulkUpsert(dto);
  }

  // ========================================================
  // Update
  // ========================================================

  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update a fiber core OCC port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the OCC port connection.',
    type: String,
    format: 'uuid',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFiberCoreOccPortConnectionDto,
  ): Promise<FiberCoreOccPortConnection> {
    return this.service.update(id, dto);
  }

  // ========================================================
  // Remove
  // ========================================================

  @Delete(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Delete a fiber core OCC port connection',
  })
  @ApiParam({
    name: 'id',
    description: 'UUID of the OCC port connection.',
    type: String,
    format: 'uuid',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.remove(id);
  }

}