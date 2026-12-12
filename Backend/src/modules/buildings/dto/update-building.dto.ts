import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { GeometryDto } from 'src/common/dto/geometry.dto';

export class UpdateBuildingDto {
  @ApiPropertyOptional({
    example: 'Demo ---- Updated Telecom Building',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ApiPropertyOptional({
    example: 'Updated building description.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    type: GeometryDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeometryDto)
  geometry?: GeometryDto;

  @ApiPropertyOptional({
    example: 'site-uuid',
    description: 'Site where this Building belongs. Set to null to remove Site association.',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  siteId?: string | null;

}