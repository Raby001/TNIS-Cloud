import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { GeometryDto } from 'src/common/dto/geometry.dto';

export class CreateBuildingDto {
  @ApiProperty({
    example: 'Demo ---- Main Telecom Building',
  })
  @IsString()
  @IsNotEmpty()
  name: string;
  
  @ApiPropertyOptional({
    example: 'site-uuid',
    description: 'Site where this Building belongs.',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  siteId?: string | null;

  @ApiPropertyOptional({
    example: 'Main building for network equipment.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    type: GeometryDto,
    description: 'Optional custom Building geometry. Usually a Polygon.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeometryDto)
  geometry?: GeometryDto;
}