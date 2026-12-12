import { PartialType } from '@nestjs/swagger';
import { CreateFiberCoreOnuConnectionDto } from './create-fiber-core-onu-connection.dto';

export class UpdateFiberCoreOnuConnectionDto extends PartialType(
  CreateFiberCoreOnuConnectionDto,
) {}