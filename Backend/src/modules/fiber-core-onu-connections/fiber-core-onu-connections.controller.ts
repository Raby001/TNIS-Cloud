import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FiberCoreOnuConnectionsService } from './fiber-core-onu-connections.service';
import { CreateFiberCoreOnuConnectionDto } from './dto/create-fiber-core-onu-connection.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access-control/guards/permissions.guard';
import { Permissions } from '../access-control/decorators/permissions.decorator';
import { BulkFiberCoreOnuConnectionDto } from './dto/bulk-fiber-core-onu-connection.dto';
import { UpdateFiberCoreOnuConnectionDto } from './dto/update-fiber-core-onu-connection.dto';

@ApiTags('Fiber Core ONU Connections')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('fiber-core-onu-connections')
export class FiberCoreOnuConnectionsController {
  constructor(
    private readonly service: FiberCoreOnuConnectionsService,
  ) {}

  // ========================================================
  // Create
  // ========================================================

  @Post()
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Connect a fiber core side to an ONU',
  })
  create(
    @Body()
    dto: CreateFiberCoreOnuConnectionDto,
  ) {
    return this.service.create(dto);
  }


  // ========================================================
  // Create and update connection at once
  // ========================================================


  @Post('bulk')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Bulk create and update Fiber Core ONU connections',
  })
  @ApiResponse({
    status: 200,
    description: 'Fiber Core ONU connections bulk processed successfully.',
  })
  bulkUpsert(
    @Body() dto: BulkFiberCoreOnuConnectionDto,
  ) {
    return this.service.bulkUpsert(dto);
  }

  // ========================================================
  // Find All
  // ========================================================

  @Get()
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get all fiber core ONU connections',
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
    summary: 'Get a fiber core ONU connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Fiber core ONU connection UUID',
  })
  findOne(
    @Param('id', new ParseUUIDPipe())
    id: string,
  ) {
    return this.service.findOne(id);
  }


  // ========================================================
  // Find By ONU Port
  // ========================================================

  @Get('port/:onuPortId')
  @Permissions('ASSET_READ')
  @ApiOperation({
    summary: 'Get Fiber Core connections by ONU port',
  })
  @ApiParam({
    name: 'onuPortId',
    description: 'ONU port UUID',
  })
  findByOnuPort(
    @Param('onuPortId', new ParseUUIDPipe())
    onuPortId: string,
  ) {
    return this.service.findByOnuPort(onuPortId);
  }

  // ========================================================
  // Update
  // ========================================================

  @Patch(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Update a Fiber Core ONU connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Fiber Core ONU connection UUID',
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateFiberCoreOnuConnectionDto,
  ) {
    return this.service.update(id, dto);
  }

  // ========================================================
  // Remove
  // ========================================================

  @Delete(':id')
  @Permissions('ASSET_UPDATE')
  @ApiOperation({
    summary: 'Delete a Fiber Core ONU connection',
  })
  @ApiParam({
    name: 'id',
    description: 'Fiber Core ONU connection UUID',
  })
  @ApiResponse({
    status: 204,
    description: 'Connection deleted successfully.',
  })
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.remove(id);
  }
}