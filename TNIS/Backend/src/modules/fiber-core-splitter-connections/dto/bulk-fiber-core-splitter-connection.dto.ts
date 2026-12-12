import { IsArray, IsNotEmpty, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

import { CreateFiberCoreSplitterConnectionDto } from './create-fiber-core-splitter-connection.dto';
import { UpdateFiberCoreSplitterConnectionDto } from './update-fiber-core-splitter-connection.dto';

export class BulkUpdateFiberCoreSplitterConnectionItemDto
  extends UpdateFiberCoreSplitterConnectionDto {
  @ApiPropertyOptional({
    description: 'Existing connection UUID to update.',
    example: '11111111-1111-4111-8111-111111111111',
    format: 'uuid',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BulkFiberCoreSplitterConnectionDto {
  @ApiPropertyOptional({
    description:
      'Existing connections to update. Each item must include its connection ID.',
    type: [BulkUpdateFiberCoreSplitterConnectionItemDto],
    example: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fiberCoreId: '22222222-2222-4222-8222-222222222222',
        fiberCoreSide: 'END',
        opticalSplitterPortId: '33333333-3333-4333-8333-333333333333',
        description: 'Updated splitter connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateFiberCoreSplitterConnectionItemDto)
  updates?: BulkUpdateFiberCoreSplitterConnectionItemDto[];

  @ApiPropertyOptional({
    description: 'New connections to create.',
    type: [CreateFiberCoreSplitterConnectionDto],
    example: [
      {
        fiberCoreId: '44444444-4444-4444-8444-444444444444',
        fiberCoreSide: 'START',
        opticalSplitterPortId: '55555555-5555-4555-8555-555555555555',
        description: 'New splitter connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFiberCoreSplitterConnectionDto)
  creates?: CreateFiberCoreSplitterConnectionDto[];
}