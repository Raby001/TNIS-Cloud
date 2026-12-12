import { IsArray, IsNotEmpty, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

import { CreateFiberCoreSpliceClosurePortConnectionDto } from './create-fiber-core-splice-closure-port-connection.dto';
import { UpdateFiberCoreSpliceClosurePortConnectionDto } from './update-fiber-core-splice-closure-port-connection.dto';

export class BulkUpdateFiberCoreSpliceClosurePortConnectionItemDto
  extends UpdateFiberCoreSpliceClosurePortConnectionDto {
  @ApiPropertyOptional({
    description: 'Existing connection UUID to update.',
    example: '11111111-1111-4111-8111-111111111111',
    format: 'uuid',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BulkFiberCoreSpliceClosurePortConnectionDto {
  @ApiPropertyOptional({
    description:
      'Existing connections to update. Each item must include its connection ID.',
    type: [BulkUpdateFiberCoreSpliceClosurePortConnectionItemDto],
    example: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fiberCoreId: '22222222-2222-4222-8222-222222222222',
        fiberCoreSide: 'END',
        spliceClosurePortId: '33333333-3333-4333-8333-333333333333',
        description: 'Updated splice closure port connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateFiberCoreSpliceClosurePortConnectionItemDto)
  updates?: BulkUpdateFiberCoreSpliceClosurePortConnectionItemDto[];

  @ApiPropertyOptional({
    description: 'New connections to create.',
    type: [CreateFiberCoreSpliceClosurePortConnectionDto],
    example: [
      {
        fiberCoreId: '44444444-4444-4444-8444-444444444444',
        fiberCoreSide: 'START',
        spliceClosurePortId: '55555555-5555-4555-8555-555555555555',
        description: 'New splice closure port connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFiberCoreSpliceClosurePortConnectionDto)
  creates?: CreateFiberCoreSpliceClosurePortConnectionDto[];
}