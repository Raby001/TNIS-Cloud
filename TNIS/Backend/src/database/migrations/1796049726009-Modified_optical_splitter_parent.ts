import { MigrationInterface, QueryRunner } from "typeorm";

export class ModifiedOpticalSplitterParent1796049726009 implements MigrationInterface {
    name = 'ModifiedOpticalSplitterParent1796049726009'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "optical_splitters" DROP CONSTRAINT "FK_b9491b672ec38e538daf13cf3a4"`);
        await queryRunner.query(`ALTER TABLE "optical_splitters" DROP COLUMN "parent_asset_id"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "optical_splitters" ADD "parent_asset_id" uuid`);
        await queryRunner.query(`ALTER TABLE "optical_splitters" ADD CONSTRAINT "FK_b9491b672ec38e538daf13cf3a4" FOREIGN KEY ("parent_asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

}
