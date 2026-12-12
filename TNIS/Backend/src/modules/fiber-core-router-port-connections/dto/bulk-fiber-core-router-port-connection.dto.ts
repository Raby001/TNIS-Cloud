import { IsArray, IsNotEmpty, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

import { CreateFiberCoreRouterPortConnectionDto } from './create-fiber-core-router-port-connection.dto';
import { UpdateFiberCoreRouterPortConnectionDto } from './update-fiber-core-router-port-connection.dto';

export class BulkUpdateFiberCoreRouterPortConnectionItemDto
  extends UpdateFiberCoreRouterPortConnectionDto {
  @ApiPropertyOptional({
    description: 'ID of the existing connection to update.',
    example: '11111111-1111-4111-8111-111111111111',
    format: 'uuid',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BulkFiberCoreRouterPortConnectionDto {
  @ApiPropertyOptional({
    description:
      'Existing connections to update. Each item must include its connection ID.',
    type: [BulkUpdateFiberCoreRouterPortConnectionItemDto],
    example: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fiberCoreId: '22222222-2222-4222-8222-222222222222',
        fiberCoreSide: 'END',
        routerPortId: '33333333-3333-4333-8333-333333333333',
        description: 'Updated Router connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateFiberCoreRouterPortConnectionItemDto)
  updates?: BulkUpdateFiberCoreRouterPortConnectionItemDto[];

  @ApiPropertyOptional({
    description: 'New connections to create.',
    type: [CreateFiberCoreRouterPortConnectionDto],
    example: [
      {
        fiberCoreId: '44444444-4444-4444-8444-444444444444',
        fiberCoreSide: 'START',
        routerPortId: '55555555-5555-4555-8555-555555555555',
        description: 'New Router connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFiberCoreRouterPortConnectionDto)
  creates?: CreateFiberCoreRouterPortConnectionDto[];
}