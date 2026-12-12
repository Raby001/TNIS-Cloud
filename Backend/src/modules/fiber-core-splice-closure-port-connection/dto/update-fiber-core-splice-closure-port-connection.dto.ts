import { PartialType } from '@nestjs/swagger';
import { CreateFiberCoreSpliceClosurePortConnectionDto } from './create-fiber-core-splice-closure-port-connection.dto';

export class UpdateFiberCoreSpliceClosurePortConnectionDto extends PartialType(
  CreateFiberCoreSpliceClosurePortConnectionDto,
) {}