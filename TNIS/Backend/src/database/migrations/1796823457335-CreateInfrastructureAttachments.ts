import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateInfrastructureAttachments1796823457335 implements MigrationInterface {
    name = 'CreateInfrastructureAttachments1796823457335'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "infrastructure_attachments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "asset_id" uuid, "site_id" uuid, "original_name" character varying(255) NOT NULL, "stored_name" character varying(255) NOT NULL, "file_url" text NOT NULL, "mime_type" character varying(100) NOT NULL, "file_size" bigint NOT NULL, "uploaded_by_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_d79e448a2a208de75703ce945c0" UNIQUE ("stored_name"), CONSTRAINT "CHK_infrastructure_attachment_single_parent" CHECK ((asset_id IS NOT NULL AND site_id IS NULL) OR (asset_id IS NULL AND site_id IS NOT NULL)), CONSTRAINT "PK_28026431bf94ed2ef6aa04b927e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" ADD CONSTRAINT "FK_3fb55c90c7ae6c88da40594a029" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" ADD CONSTRAINT "FK_9887d725642ce017651f3b9537f" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" ADD CONSTRAINT "FK_0ad5d10a777d43368ad2509f0df" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" DROP CONSTRAINT "FK_0ad5d10a777d43368ad2509f0df"`);
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" DROP CONSTRAINT "FK_9887d725642ce017651f3b9537f"`);
        await queryRunner.query(`ALTER TABLE "infrastructure_attachments" DROP CONSTRAINT "FK_3fb55c90c7ae6c88da40594a029"`);
        await queryRunner.query(`DROP TABLE "infrastructure_attachments"`);
    }

}
