import { IsArray, IsNotEmpty, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

import { CreateFiberCoreOnuConnectionDto } from './create-fiber-core-onu-connection.dto';
import { UpdateFiberCoreOnuConnectionDto } from './update-fiber-core-onu-connection.dto';

export class BulkUpdateFiberCoreOnuConnectionItemDto
  extends UpdateFiberCoreOnuConnectionDto {
  @ApiPropertyOptional({
    description: 'ID of the existing connection to update.',
    example: '11111111-1111-4111-8111-111111111111',
    format: 'uuid',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BulkFiberCoreOnuConnectionDto {
  @ApiPropertyOptional({
    description:
      'Existing connections to update. Each item must include its connection ID.',
    type: [BulkUpdateFiberCoreOnuConnectionItemDto],
    example: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fiberCoreId: '22222222-2222-4222-8222-222222222222',
        fiberCoreSide: 'END',
        onuPortId: '33333333-3333-4333-8333-333333333333',
        description: 'Updated ONU connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateFiberCoreOnuConnectionItemDto)
  updates?: BulkUpdateFiberCoreOnuConnectionItemDto[];

  @ApiPropertyOptional({
    description: 'New connections to create.',
    type: [CreateFiberCoreOnuConnectionDto],
    example: [
      {
        fiberCoreId: '44444444-4444-4444-8444-444444444444',
        fiberCoreSide: 'START',
        onuPortId: '55555555-5555-4555-8555-555555555555',
        description: 'New ONU connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFiberCoreOnuConnectionDto)
  creates?: CreateFiberCoreOnuConnectionDto[];
}