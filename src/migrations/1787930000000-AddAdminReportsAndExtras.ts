import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin reports, FAQ category and keywords, and the optional Reservation
 * priority, reschedule reason and note title. New columns are nullable or
 * defaulted. Refs FahimehMirzaei/PETZI#116.
 */
export class AddAdminReportsAndExtras1787930000000 implements MigrationInterface {
  name = 'AddAdminReportsAndExtras1787930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);

    // `CREATE TYPE` has no IF NOT EXISTS; a synchronized database has it.
    await q(`DO $$ BEGIN
      CREATE TYPE "public"."reservations_priority_enum" AS ENUM('normal', 'urgent', 'emergency');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await q(
      `ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "priority" "public"."reservations_priority_enum" NOT NULL DEFAULT 'normal'`,
    );

    await q(
      `ALTER TABLE "reservation_events" ADD COLUMN IF NOT EXISTS "reason" character varying(200)`,
    );
    await q(
      `ALTER TABLE "reservation_events" ADD COLUMN IF NOT EXISTS "notes" text`,
    );
    await q(
      `ALTER TABLE "reservation_notes" ADD COLUMN IF NOT EXISTS "title" character varying(120)`,
    );
    await q(
      `ALTER TABLE "reservation_notes" ADD COLUMN IF NOT EXISTS "category" character varying(50)`,
    );

    await q(
      `ALTER TABLE "faq_items" ADD COLUMN IF NOT EXISTS "category" character varying(30)`,
    );
    await q(
      `ALTER TABLE "faq_items" ADD COLUMN IF NOT EXISTS "keywords" character varying(300)`,
    );

    await q(`CREATE TABLE IF NOT EXISTS "admin_reports" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "title" character varying(200) NOT NULL,
      "type" character varying(30) NOT NULL,
      "status" character varying(20) NOT NULL,
      "dateFrom" date NOT NULL,
      "dateTo" date NOT NULL,
      "recordCount" integer,
      "fileSize" integer,
      "file" bytea,
      "createdById" uuid,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_admin_reports_id" PRIMARY KEY ("id"),
      CONSTRAINT "FK_admin_reports_createdById" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL
    )`);
    await q(
      `CREATE INDEX IF NOT EXISTS "IDX_admin_reports_createdAt" ON "admin_reports" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    await q(`DROP TABLE IF EXISTS "admin_reports"`);
    for (const [table, column] of [
      ['faq_items', 'keywords'],
      ['faq_items', 'category'],
      ['reservation_notes', 'category'],
      ['reservation_notes', 'title'],
      ['reservation_events', 'notes'],
      ['reservation_events', 'reason'],
      ['reservations', 'priority'],
    ]) {
      await q(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "${column}"`);
    }
    await q(`DROP TYPE IF EXISTS "public"."reservations_priority_enum"`);
  }
}
