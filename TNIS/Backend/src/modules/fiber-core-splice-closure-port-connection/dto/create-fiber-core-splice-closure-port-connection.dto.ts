import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { FiberCoreSide } from 'src/modules/cables/enums/fiber-core-side.enum';

export class CreateFiberCoreSpliceClosurePortConnectionDto {
  @ApiProperty({
    example: 'fiber-core-uuid',
  })
  @IsUUID()
  fiberCoreId: string;

  @ApiProperty({
    enum: FiberCoreSide,
    example: FiberCoreSide.END,
  })
  @IsEnum(FiberCoreSide)
  fiberCoreSide: FiberCoreSide;

  @ApiProperty({
    example: 'splice-closure-port-uuid',
  })
  @IsUUID()
  spliceClosurePortId: string;

  @ApiPropertyOptional({
    description: 'Additional notes about this connection.',
    example: 'Connected through the main distribution frame.',
  })
  @IsOptional()
  @IsString()
  description?: string | null;

}