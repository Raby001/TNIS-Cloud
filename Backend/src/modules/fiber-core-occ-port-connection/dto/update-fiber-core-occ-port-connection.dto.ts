
import { PartialType } from '@nestjs/swagger';
import { CreateFiberCoreOccPortConnectionDto } from './create-fiber-core-occ-port-connection.dto';

export class UpdateFiberCoreOccPortConnectionDto extends PartialType(
  CreateFiberCoreOccPortConnectionDto,
) {}
