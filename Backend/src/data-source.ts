import 'dotenv/config';
import 'tsconfig-paths/register';

import { join } from 'node:path';
import { DataSource } from 'typeorm';
import databaseConfig from './config/database.config';

const AppDataSource = new DataSource({
  type: 'postgres',

  ...databaseConfig(),

  // Load all TypeORM entities.
  entities: [
    join(__dirname, 'modules/**/*.entity{.ts,.js}'),
  ],

  // Load TypeORM migration classes.
  migrations: [
    join(__dirname, 'database/migrations/*{.ts,.js}'),
  ],

  // Store executed migration history in this table.
  migrationsTableName: 'typeorm_migrations',

  // Schema changes must be managed through migrations.
  synchronize: false,

  // Migrations will be executed manually.
  migrationsRun: false,

  logging: ['error'],
});

export default AppDataSource;
