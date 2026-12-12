import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFiberCoreSplitterConnectionDescription1796463146717 implements MigrationInterface {
    name = 'AddFiberCoreSplitterConnectionDescription1796463146717'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fiber_core_router_port_connections" ADD "description" text`);
        await queryRunner.query(`ALTER TABLE "fiber_core_splice_closure_port_connections" ADD "description" text`);
        await queryRunner.query(`ALTER TABLE "fiber_core_splitter_connections" ADD "description" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fiber_core_splitter_connections" DROP COLUMN "description"`);
        await queryRunner.query(`ALTER TABLE "fiber_core_splice_closure_port_connections" DROP COLUMN "description"`);
        await queryRunner.query(`ALTER TABLE "fiber_core_router_port_connections" DROP COLUMN "description"`);
    }

}
