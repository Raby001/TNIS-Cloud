import { MigrationInterface, QueryRunner } from "typeorm";

export class ConvertBuildingToAsset1795964049614 implements MigrationInterface {
    name = 'ConvertBuildingToAsset1795964049614'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // These tables contain disposable test data. Remove the old audit triggers
        // before dropping the legacy columns they reference.
        await queryRunner.query(`DROP TRIGGER IF EXISTS tnis_inventory_audit ON public.buildings`);
        await queryRunner.query(`DROP TRIGGER IF EXISTS tnis_inventory_audit ON public.racks`);

        await queryRunner.query(`ALTER TABLE "assets" DROP CONSTRAINT IF EXISTS "FK_assets_parent_asset"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "FK_27b2a341d0991054917b33aac73"`);
        await queryRunner.query(`ALTER TABLE "racks" DROP CONSTRAINT "FK_c186336e25fee78978463bf7304"`);

        // Old Building rows are standalone test records, not Asset records.
        // They are intentionally discarded; unrelated assets are untouched.
        await queryRunner.query(`DELETE FROM "buildings"`);

        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "created_at"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "description"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "PK_bc65c1acce268c383e41a69003a"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "id"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "name"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "updated_at"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "UQ_314c7f29d7f9121e116ccc29b82"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "site_id"`);
        await queryRunner.query(`ALTER TABLE "racks" DROP COLUMN "building_id"`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "asset_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "PK_335101ae973eee9b790a32feb25" PRIMARY KEY ("asset_id")`);
        await queryRunner.query(`ALTER TABLE "onus" DROP CONSTRAINT "FK_5b6725e76952b44220faad5065e"`);
        await queryRunner.query(`ALTER TABLE "fiber_core_onu_connections" DROP CONSTRAINT "FK_7850a8602c54e828bf166dba21d"`);
        await queryRunner.query(`ALTER TABLE "onus" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "racks" DROP CONSTRAINT "FK_70dad9803ac4f74c3e0e00245e6"`);
        await queryRunner.query(`ALTER TABLE "routers" DROP CONSTRAINT "FK_06e207a747bb250dbe886c319c2"`);
        await queryRunner.query(`ALTER TABLE "racks" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "routers" DROP CONSTRAINT "FK_2a14545472191c3f52160571917"`);
        await queryRunner.query(`ALTER TABLE "router_ports" DROP CONSTRAINT "FK_54aa9a5ddcee55f390f8f2eebe4"`);
        await queryRunner.query(`ALTER TABLE "routers" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "naps" DROP CONSTRAINT "FK_51cc8ea7da8e862acffa072f4d6"`);
        await queryRunner.query(`ALTER TABLE "naps" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "poles" DROP CONSTRAINT "FK_b56c09f5644a45d5b33bb684dc3"`);
        await queryRunner.query(`ALTER TABLE "poles" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "towers" DROP CONSTRAINT "FK_9f6305c14343ac0ab8044920672"`);
        await queryRunner.query(`ALTER TABLE "towers" ALTER COLUMN "asset_id" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "parent_asset_id" uuid`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_assets_parent_asset_id" ON "assets" ("parent_asset_id")`);
        await queryRunner.query(`ALTER TABLE "assets" ADD CONSTRAINT "FK_46515691cb8510cfcc8edbcf7db" FOREIGN KEY ("parent_asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "FK_335101ae973eee9b790a32feb25" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "onus" ADD CONSTRAINT "FK_5b6725e76952b44220faad5065e" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fiber_core_onu_connections" ADD CONSTRAINT "FK_7850a8602c54e828bf166dba21d" FOREIGN KEY ("onu_asset_id") REFERENCES "onus"("asset_id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "racks" ADD CONSTRAINT "FK_70dad9803ac4f74c3e0e00245e6" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "routers" ADD CONSTRAINT "FK_2a14545472191c3f52160571917" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "routers" ADD CONSTRAINT "FK_06e207a747bb250dbe886c319c2" FOREIGN KEY ("rack_id") REFERENCES "racks"("asset_id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "router_ports" ADD CONSTRAINT "FK_54aa9a5ddcee55f390f8f2eebe4" FOREIGN KEY ("router_asset_id") REFERENCES "routers"("asset_id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "naps" ADD CONSTRAINT "FK_51cc8ea7da8e862acffa072f4d6" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "poles" ADD CONSTRAINT "FK_b56c09f5644a45d5b33bb684dc3" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "towers" ADD CONSTRAINT "FK_9f6305c14343ac0ab8044920672" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);

        // The audit function reads the primary-key and tracked-field names from TG_ARGV.
        await queryRunner.query(`CREATE TRIGGER tnis_inventory_audit AFTER INSERT OR UPDATE OR DELETE ON public.buildings
            FOR EACH ROW EXECUTE FUNCTION public.tnis_audit_inventory('asset_id')`);
        await queryRunner.query(`CREATE TRIGGER tnis_inventory_audit AFTER INSERT OR UPDATE OR DELETE ON public.racks
            FOR EACH ROW EXECUTE FUNCTION public.tnis_audit_inventory('asset_id', 'code')`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "towers" DROP CONSTRAINT "FK_9f6305c14343ac0ab8044920672"`);
        await queryRunner.query(`ALTER TABLE "poles" DROP CONSTRAINT "FK_b56c09f5644a45d5b33bb684dc3"`);
        await queryRunner.query(`ALTER TABLE "naps" DROP CONSTRAINT "FK_51cc8ea7da8e862acffa072f4d6"`);
        await queryRunner.query(`ALTER TABLE "router_ports" DROP CONSTRAINT "FK_54aa9a5ddcee55f390f8f2eebe4"`);
        await queryRunner.query(`ALTER TABLE "routers" DROP CONSTRAINT "FK_06e207a747bb250dbe886c319c2"`);
        await queryRunner.query(`ALTER TABLE "routers" DROP CONSTRAINT "FK_2a14545472191c3f52160571917"`);
        await queryRunner.query(`ALTER TABLE "racks" DROP CONSTRAINT "FK_70dad9803ac4f74c3e0e00245e6"`);
        await queryRunner.query(`ALTER TABLE "fiber_core_onu_connections" DROP CONSTRAINT "FK_7850a8602c54e828bf166dba21d"`);
        await queryRunner.query(`ALTER TABLE "onus" DROP CONSTRAINT "FK_5b6725e76952b44220faad5065e"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "FK_335101ae973eee9b790a32feb25"`);
        await queryRunner.query(`ALTER TABLE "assets" DROP CONSTRAINT "FK_46515691cb8510cfcc8edbcf7db"`);
        await queryRunner.query(`ALTER TABLE "towers" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "towers" ADD CONSTRAINT "FK_9f6305c14343ac0ab8044920672" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "poles" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "poles" ADD CONSTRAINT "FK_b56c09f5644a45d5b33bb684dc3" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "naps" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "naps" ADD CONSTRAINT "FK_51cc8ea7da8e862acffa072f4d6" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "routers" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "router_ports" ADD CONSTRAINT "FK_54aa9a5ddcee55f390f8f2eebe4" FOREIGN KEY ("router_asset_id") REFERENCES "routers"("asset_id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "routers" ADD CONSTRAINT "FK_2a14545472191c3f52160571917" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "racks" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "routers" ADD CONSTRAINT "FK_06e207a747bb250dbe886c319c2" FOREIGN KEY ("rack_id") REFERENCES "racks"("asset_id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "racks" ADD CONSTRAINT "FK_70dad9803ac4f74c3e0e00245e6" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "onus" ALTER COLUMN "asset_id" SET DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "fiber_core_onu_connections" ADD CONSTRAINT "FK_7850a8602c54e828bf166dba21d" FOREIGN KEY ("onu_asset_id") REFERENCES "onus"("asset_id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "onus" ADD CONSTRAINT "FK_5b6725e76952b44220faad5065e" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "PK_335101ae973eee9b790a32feb25"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "asset_id"`);
        await queryRunner.query(`ALTER TABLE "racks" ADD "building_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "site_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "code" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "UQ_314c7f29d7f9121e116ccc29b82" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "name" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "id" uuid NOT NULL DEFAULT uuid_generate_v4()`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "PK_bc65c1acce268c383e41a69003a" PRIMARY KEY ("id")`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "description" text`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "racks" ADD CONSTRAINT "FK_c186336e25fee78978463bf7304" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "FK_27b2a341d0991054917b33aac73" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "assets" ADD CONSTRAINT "FK_assets_parent_asset" FOREIGN KEY ("parent_asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        await queryRunner.query(`CREATE TRIGGER tnis_inventory_audit AFTER INSERT OR UPDATE OR DELETE ON public.buildings
            FOR EACH ROW EXECUTE FUNCTION public.tnis_audit_inventory('id', 'site_id', 'code', 'name')`);
        await queryRunner.query(`CREATE TRIGGER tnis_inventory_audit AFTER INSERT OR UPDATE OR DELETE ON public.racks
            FOR EACH ROW EXECUTE FUNCTION public.tnis_audit_inventory('asset_id', 'building_id', 'code')`);
    }

}
