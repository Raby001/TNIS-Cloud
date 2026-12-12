import { IsArray, IsNotEmpty, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreateFiberCoreOccPortConnectionDto } from './create-fiber-core-occ-port-connection.dto';
import { UpdateFiberCoreOccPortConnectionDto } from './update-fiber-core-occ-port-connection.dto';

export class BulkUpdateFiberCoreOccPortConnectionItemDto
  extends UpdateFiberCoreOccPortConnectionDto {
  @ApiPropertyOptional({
    description: 'ID of the existing connection to update.',
    example: '11111111-1111-4111-8111-111111111111',
    format: 'uuid',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BulkFiberCoreOccPortConnectionDto {
  @ApiPropertyOptional({
    description: 'Existing connections to update. Each item must include its connection ID.',
    type: [BulkUpdateFiberCoreOccPortConnectionItemDto],
    example: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fiberCoreId: '22222222-2222-4222-8222-222222222222',
        fiberCoreSide: 'END',
        occPortId: '33333333-3333-4333-8333-333333333333',
        description: 'Updated OCC connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkUpdateFiberCoreOccPortConnectionItemDto)
  updates?: BulkUpdateFiberCoreOccPortConnectionItemDto[];

  @ApiPropertyOptional({
    description: 'New connections to create.',
    type: [CreateFiberCoreOccPortConnectionDto],
    example: [
      {
        fiberCoreId: '44444444-4444-4444-8444-444444444444',
        fiberCoreSide: 'START',
        occPortId: '55555555-5555-4555-8555-555555555555',
        description: 'New OCC connection',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateFiberCoreOccPortConnectionDto)
  creates?: CreateFiberCoreOccPortConnectionDto[];
}