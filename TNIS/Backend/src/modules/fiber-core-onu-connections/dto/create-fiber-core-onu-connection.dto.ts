import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { FiberCoreSide } from '../../cables/enums/fiber-core-side.enum';

export class CreateFiberCoreOnuConnectionDto {

  @ApiProperty({
    description: 'Fiber core ID on the last-mile fiber cable.',
    example: '11111111-1111-1111-1111-111111111111',
  })
  @IsUUID()
  fiberCoreId: string;

  @ApiProperty({
    description:
      'The side of the fiber core that is physically connected to the ONU.',
    enum: FiberCoreSide,
    example: FiberCoreSide.END,
  })
  @IsEnum(FiberCoreSide)
  fiberCoreSide: FiberCoreSide;

  @ApiProperty({
    description: 'ONU port ID.',
    example: '33333333-3333-3333-3333-333333333333',
  })
  @IsUUID()
  onuPortId: string;

  @ApiPropertyOptional({
    description: 'Additional notes about this connection.',
    example: 'Connected to the living room ONU port.',
  })
  @IsOptional()
  @IsString()
  description?: string;
}