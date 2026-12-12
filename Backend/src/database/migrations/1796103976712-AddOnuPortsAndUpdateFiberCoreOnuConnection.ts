
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOnuPortsAndUpdateFiberCoreOnuConnection1796103976712
  implements MigrationInterface
{
  name = 'AddOnuPortsAndUpdateFiberCoreOnuConnection1796103976712';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Create ONU ports table
    await queryRunner.query(`
      CREATE TABLE "onu_ports" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "onu_asset_id" uuid NOT NULL,
        "port_number" integer NOT NULL,
        CONSTRAINT "UQ_onu_ports_onu_port_number"
          UNIQUE ("onu_asset_id", "port_number"),
        CONSTRAINT "PK_c76e7e6276bc6089c67624547a6"
          PRIMARY KEY ("id")
      )
    `);

    // 2. Create port 1 for every existing ONU
    await queryRunner.query(`
      INSERT INTO "onu_ports" ("onu_asset_id", "port_number")
      SELECT "asset_id", 1
      FROM "onus"
    `);

    // 3. Add the new connection column as nullable temporarily
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ADD "onu_port_id" uuid
    `);

    // 4. Preserve existing connections by assigning them to ONU port 1
    await queryRunner.query(`
      UPDATE "fiber_core_onu_connections" AS connection
      SET "onu_port_id" = port."id"
      FROM "onu_ports" AS port
      WHERE connection."onu_asset_id" = port."onu_asset_id"
        AND port."port_number" = 1
    `);

    // 5. Make the new connection column mandatory
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ALTER COLUMN "onu_port_id" SET NOT NULL
    `);

    // 6. Add description
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ADD "description" text
    `);

    // 7. Add foreign keys
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ADD CONSTRAINT "FK_5c8cb96bb6363611d1683d39867"
      FOREIGN KEY ("onu_port_id")
      REFERENCES "onu_ports"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "onu_ports"
      ADD CONSTRAINT "FK_599afb5eecf57815823cdea7b24"
      FOREIGN KEY ("onu_asset_id")
      REFERENCES "onus"("asset_id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);

    // 8. Remove the old ONU relationship
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      DROP CONSTRAINT "FK_7850a8602c54e828bf166dba21d"
    `);

    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      DROP COLUMN "onu_asset_id"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 1. Restore the old ONU asset column temporarily as nullable
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ADD "onu_asset_id" uuid
    `);

    // 2. Restore ONU asset IDs using the new port relationship
    await queryRunner.query(`
      UPDATE "fiber_core_onu_connections" AS connection
      SET "onu_asset_id" = port."onu_asset_id"
      FROM "onu_ports" AS port
      WHERE connection."onu_port_id" = port."id"
    `);

    // 3. Make the restored column mandatory
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ALTER COLUMN "onu_asset_id" SET NOT NULL
    `);

    // 4. Remove new foreign keys
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      DROP CONSTRAINT "FK_5c8cb96bb6363611d1683d39867"
    `);

    await queryRunner.query(`
      ALTER TABLE "onu_ports"
      DROP CONSTRAINT "FK_599afb5eecf57815823cdea7b24"
    `);

    // 5. Remove new columns and table
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      DROP COLUMN "description"
    `);

    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      DROP COLUMN "onu_port_id"
    `);

    await queryRunner.query(`
      DROP TABLE "onu_ports"
    `);

    // 6. Restore the original foreign key
    await queryRunner.query(`
      ALTER TABLE "fiber_core_onu_connections"
      ADD CONSTRAINT "FK_7850a8602c54e828bf166dba21d"
      FOREIGN KEY ("onu_asset_id")
      REFERENCES "onus"("asset_id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);
  }
}
