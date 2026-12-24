import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin pet file: neutered state, gallery, ownership transfer log, and the
 * extra vaccine and document fields. New columns are nullable or defaulted.
 * Refs FahimehMirzaei/PETZI#115.
 */
export class AddAdminPetFile1787920000000 implements MigrationInterface {
  name = 'AddAdminPetFile1787920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);

    await q(`ALTER TABLE "pets" ADD COLUMN IF NOT EXISTS "isNeutered" boolean`);

    await q(
      `ALTER TABLE "pet_vaccines" ADD COLUMN IF NOT EXISTS "type" character varying(20)`,
    );
    await q(
      `ALTER TABLE "pet_vaccines" ADD COLUMN IF NOT EXISTS "batchNumber" character varying(60)`,
    );
    await q(`ALTER TABLE "pet_vaccines" ADD COLUMN IF NOT EXISTS "vetId" uuid`);
    await q(
      `ALTER TABLE "pet_vaccines" ADD COLUMN IF NOT EXISTS "place" character varying(150)`,
    );
    await q(
      `ALTER TABLE "pet_vaccines" ADD COLUMN IF NOT EXISTS "status" character varying(20) NOT NULL DEFAULT 'done'`,
    );
    await this.addForeignKey(
      queryRunner,
      'pet_vaccines',
      'FK_pet_vaccines_vetId',
      'vetId',
      'users',
      'SET NULL',
    );

    await q(
      `ALTER TABLE "pet_documents" ADD COLUMN IF NOT EXISTS "type" character varying(30)`,
    );
    await q(
      `ALTER TABLE "pet_documents" ADD COLUMN IF NOT EXISTS "title" character varying(200)`,
    );
    await q(
      `ALTER TABLE "pet_documents" ADD COLUMN IF NOT EXISTS "documentDate" date`,
    );
    await q(
      `ALTER TABLE "pet_documents" ADD COLUMN IF NOT EXISTS "vetId" uuid`,
    );
    await q(
      `ALTER TABLE "pet_documents" ADD COLUMN IF NOT EXISTS "notes" text`,
    );
    await this.addForeignKey(
      queryRunner,
      'pet_documents',
      'FK_pet_documents_vetId',
      'vetId',
      'users',
      'SET NULL',
    );

    await q(`CREATE TABLE IF NOT EXISTS "pet_images" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "petId" uuid NOT NULL,
      "url" character varying NOT NULL,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_pet_images_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_pet_images_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE
    )`);
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_pet_images_petId" ON "pet_images" ("petId")`,
    );

    await q(`CREATE TABLE IF NOT EXISTS "pet_transfers" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "petId" uuid,
      "fromOwnerId" uuid,
      "toOwnerId" uuid,
      "adminId" uuid,
      "reason" character varying(20) NOT NULL,
      "notes" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_pet_transfers_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_pet_transfers_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE SET NULL,
      CONSTRAINT "FK_pet_transfers_fromOwnerId" FOREIGN KEY ("fromOwnerId") REFERENCES "users"("id") ON DELETE SET NULL,
      CONSTRAINT "FK_pet_transfers_toOwnerId" FOREIGN KEY ("toOwnerId") REFERENCES "users"("id") ON DELETE SET NULL,
      CONSTRAINT "FK_pet_transfers_adminId" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE SET NULL
    )`);
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_pet_transfers_petId" ON "pet_transfers" ("petId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(`DROP TABLE IF EXISTS "pet_transfers"`);
    await q(`DROP TABLE IF EXISTS "pet_images"`);
    for (const column of ['type', 'title', 'documentDate', 'vetId', 'notes']) {
      await q(`ALTER TABLE "pet_documents" DROP COLUMN IF EXISTS "${column}"`);
    }
    for (const column of ['type', 'batchNumber', 'vetId', 'place', 'status']) {
      await q(`ALTER TABLE "pet_vaccines" DROP COLUMN IF EXISTS "${column}"`);
    }
    await q(`ALTER TABLE "pets" DROP COLUMN IF EXISTS "isNeutered"`);
  }

  /** `ADD CONSTRAINT` has no IF NOT EXISTS; a synchronized database has it. */
  private async addForeignKey(
    queryRunner: QueryRunner,
    table: string,
    name: string,
    column: string,
    target: string,
    onDelete: string,
  ): Promise<void> {
    await queryRunner.query(`DO $$ BEGIN
      ALTER TABLE "${table}" ADD CONSTRAINT "${name}" FOREIGN KEY ("${column}") REFERENCES "${target}"("id") ON DELETE ${onDelete};
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  }
}
