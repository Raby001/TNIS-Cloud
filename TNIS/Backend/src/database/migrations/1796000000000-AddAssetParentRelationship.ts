import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAssetParentRelationship1796000000000
  implements MigrationInterface
{
  name = 'AddAssetParentRelationship1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
      await queryRunner.query(`
        ALTER TABLE "assets"
        ADD COLUMN IF NOT EXISTS "parent_asset_id" uuid
      `);

      await queryRunner.query(`
        CREATE INDEX IF NOT EXISTS "IDX_assets_parent_asset_id"
        ON "assets" ("parent_asset_id")
      `);

      await queryRunner.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_constraint
            WHERE conname = 'FK_assets_parent_asset'
              AND conrelid = 'assets'::regclass
          ) THEN
            ALTER TABLE "assets"
            ADD CONSTRAINT "FK_assets_parent_asset"
            FOREIGN KEY ("parent_asset_id")
            REFERENCES "assets"("id")
            ON DELETE RESTRICT
            ON UPDATE NO ACTION;
          END IF;
        END $$;
      `);
  }
  
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "assets"
      DROP CONSTRAINT "FK_assets_parent_asset"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_assets_parent_asset_id"
    `);

    await queryRunner.query(`
      ALTER TABLE "assets"
      DROP COLUMN "parent_asset_id"
    `);
  }
}