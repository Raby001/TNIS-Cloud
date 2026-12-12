import { MigrationInterface, QueryRunner } from "typeorm";

export class CheckOccBulkChanges1796139046926 implements MigrationInterface {
    name = 'CheckOccBulkChanges1796139046926'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fiber_core_occ_port_connections" ADD "description" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fiber_core_occ_port_connections" DROP COLUMN "description"`);
    }

}
