import { MigrationInterface, QueryRunner } from 'typeorm';

/** `[table, enum type, the values before this migration]`. */
const PURPOSES: [table: string, type: string, before: string[]][] = [
  [
    'otps',
    'otps_purpose_enum',
    [
      'register',
      'login',
      'delete_account',
      'change_phone',
      'admin_password_reset',
    ],
  ],
  [
    'one_time_tokens',
    'one_time_tokens_purpose_enum',
    ['register', 'google_exchange', 'two_factor', 'admin_password_reset'],
  ],
];

/** The code and token a person's consent to join a clinic is proved with. */
export class MemberConsent1788300000000 implements MigrationInterface {
  name = 'MemberConsent1788300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [, type] of PURPOSES) {
      await queryRunner.query(
        `ALTER TYPE "public"."${type}" ADD VALUE IF NOT EXISTS 'member_consent'`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "one_time_tokens" ADD "clinicId" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "one_time_tokens" DROP COLUMN "clinicId"`,
    );
    // Postgres cannot drop one value, so each type is rebuilt without it.
    for (const [table, type, before] of PURPOSES) {
      const values = before.map((value) => `'${value}'`).join(', ');
      await queryRunner.query(
        `DELETE FROM "${table}" WHERE "purpose" = 'member_consent'`,
      );
      await queryRunner.query(
        `ALTER TYPE "public"."${type}" RENAME TO "${type}_old"`,
      );
      await queryRunner.query(
        `CREATE TYPE "public"."${type}" AS ENUM(${values})`,
      );
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "purpose" TYPE "public"."${type}" USING "purpose"::text::"public"."${type}"`,
      );
      await queryRunner.query(`DROP TYPE "public"."${type}_old"`);
    }
  }
}
