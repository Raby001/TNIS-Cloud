import { PartialType } from '@nestjs/swagger';
import { CreateFiberCoreSplitterConnectionDto } from './create-fiber-core-splitter-connection.dto';

export class UpdateFiberCoreSplitterConnectionDto extends PartialType(
  CreateFiberCoreSplitterConnectionDto,
) {}