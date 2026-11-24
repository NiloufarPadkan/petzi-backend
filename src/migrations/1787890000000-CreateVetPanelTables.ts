import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vet panel: a vet's own patients and records, clinic join requests plus the
 * clinic invite code, and a few columns on vet profiles and services.
 */
export class CreateVetPanelTables1787890000000 implements MigrationInterface {
  name = 'CreateVetPanelTables1787890000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);

    await q(
      `ALTER TABLE "vet_profiles" ADD COLUMN IF NOT EXISTS "yearsOfExperience" integer`,
    );
    await q(
      `ALTER TABLE "vet_profiles" ADD COLUMN IF NOT EXISTS "practiceMode" character varying(20)`,
    );
    await q(
      `ALTER TABLE "vet_services" ADD COLUMN IF NOT EXISTS "icon" character varying(50)`,
    );
    await q(
      `ALTER TABLE "clinics" ADD COLUMN IF NOT EXISTS "inviteCode" character varying(20)`,
    );
    await q(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_clinics_inviteCode" ON "clinics" ("inviteCode")`,
    );

    // ---- vet patients ----
    await q(`CREATE TABLE IF NOT EXISTS "vet_patients" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "vetId" uuid NOT NULL,
      "petId" uuid NOT NULL,
      "firstVisitAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "medicalNotes" text,
      "archivedAt" TIMESTAMP WITH TIME ZONE,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_vet_patients_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_vet_patients_vetId" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_vet_patients_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE
    )`);
    await q(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_vet_patients_vet_pet" ON "vet_patients" ("vetId", "petId")`,
    );

    // ---- vet patient records ----
    await q(`CREATE TABLE IF NOT EXISTS "vet_patient_records" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "vetId" uuid NOT NULL,
      "petId" uuid NOT NULL,
      "type" character varying(50) NOT NULL DEFAULT 'visit',
      "title" character varying(200) NOT NULL,
      "recordedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
      "result" text,
      "aiSummary" text,
      "images" jsonb NOT NULL DEFAULT '[]',
      "prescriptions" jsonb NOT NULL DEFAULT '[]',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_vet_patient_records_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_vet_patient_records_vetId" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_vet_patient_records_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE
    )`);
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_vet_patient_records_vet_pet_at" ON "vet_patient_records" ("vetId", "petId", "recordedAt")`,
    );

    // ---- clinic join requests ----
    await q(`DO $$ BEGIN
      CREATE TYPE "public"."clinic_join_requests_origin_enum" AS ENUM('vet', 'clinic');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await q(`DO $$ BEGIN
      CREATE TYPE "public"."clinic_join_requests_status_enum" AS ENUM('pending', 'approved', 'declined', 'cancelled');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await q(`CREATE TABLE IF NOT EXISTS "clinic_join_requests" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "clinicId" uuid NOT NULL,
      "vetId" uuid NOT NULL,
      "origin" "public"."clinic_join_requests_origin_enum" NOT NULL,
      "status" "public"."clinic_join_requests_status_enum" NOT NULL DEFAULT 'pending',
      "message" character varying(500),
      "decidedAt" TIMESTAMP WITH TIME ZONE,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_clinic_join_requests_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_clinic_join_requests_clinicId" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE,
      CONSTRAINT "FK_clinic_join_requests_vetId" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE
    )`);
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_clinic_join_requests_clinic_status" ON "clinic_join_requests" ("clinicId", "status")`,
    );
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_clinic_join_requests_vet_status" ON "clinic_join_requests" ("vetId", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(`DROP TABLE IF EXISTS "clinic_join_requests"`);
    await q(`DROP TYPE IF EXISTS "public"."clinic_join_requests_status_enum"`);
    await q(`DROP TYPE IF EXISTS "public"."clinic_join_requests_origin_enum"`);
    await q(`DROP TABLE IF EXISTS "vet_patient_records"`);
    await q(`DROP TABLE IF EXISTS "vet_patients"`);
    await q(`DROP INDEX IF EXISTS "UQ_clinics_inviteCode"`);
    await q(`ALTER TABLE "clinics" DROP COLUMN IF EXISTS "inviteCode"`);
    await q(`ALTER TABLE "vet_services" DROP COLUMN IF EXISTS "icon"`);
    await q(`ALTER TABLE "vet_profiles" DROP COLUMN IF EXISTS "practiceMode"`);
    await q(
      `ALTER TABLE "vet_profiles" DROP COLUMN IF EXISTS "yearsOfExperience"`,
    );
  }
}
