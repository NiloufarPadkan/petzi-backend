import { MigrationInterface, QueryRunner } from 'typeorm';

/** The starter roles by name, as they were when the column was added. */
const STARTER_DESCRIPTIONS: [name: string, description: string][] = [
  ['دامپزشک', 'ویزیت بیماران، مدیریت نوبت‌ها و ثبت پرونده پزشکی'],
  ['منشی', 'پذیرش مراجعان و ثبت، ویرایش و لغو نوبت‌ها'],
  ['تکنسین', 'همراهی درمان و به‌روزرسانی اطلاعات بیماران'],
];

/** Adds the optional role description and fills it for the starter roles. */
export class ClinicRoleDescription1788100000000 implements MigrationInterface {
  name = 'ClinicRoleDescription1788100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "clinic_roles" ADD "description" character varying(300)`,
    );
    for (const [name, description] of STARTER_DESCRIPTIONS) {
      await queryRunner.query(
        `UPDATE "clinic_roles" SET "description" = $2 WHERE "name" = $1 AND "description" IS NULL`,
        [name, description],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "clinic_roles" DROP COLUMN "description"`,
    );
  }
}
