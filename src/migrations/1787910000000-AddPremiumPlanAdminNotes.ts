import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin Premium Plans edit form: internal notes visible only to admins.
 * Refs FahimehMirzaei/PETZI#52.
 */
export class AddPremiumPlanAdminNotes1787910000000
  implements MigrationInterface
{
  name = 'AddPremiumPlanAdminNotes1787910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "premium_plans" ADD COLUMN IF NOT EXISTS "adminNotes" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "premium_plans" DROP COLUMN IF EXISTS "adminNotes"`,
    );
  }
}
