import { PartialType } from '@nestjs/swagger';
import { CreateFiberCoreRouterPortConnectionDto } from './create-fiber-core-router-port-connection.dto';

export class UpdateFiberCoreRouterPortConnectionDto extends PartialType(
  CreateFiberCoreRouterPortConnectionDto,
) {}