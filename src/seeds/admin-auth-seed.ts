/**
 * Admin accounts for Admin Dashboard e2e (PETZI `e2e/admin`).
 * Idempotent; dev only.
 *
 *   npm run seed:admin-auth
 *   docker compose exec api npm run seed:admin-auth:dist
 *
 * - `e2eadmin` / `E2eAdmin!2026` — shared session for login/dashboard/lists
 * - `e2eresetadmin` / `E2eAdmin!2026` — forgot-password only (reset bumps tokenVersion)
 */
import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { AppDataSource } from '../config/data-source.js';

if (process.env.NODE_ENV === 'production') {
  console.error('admin-auth-seed: refusing to run with NODE_ENV=production');
  process.exit(1);
}

const PASSWORD = 'E2eAdmin!2026';

const ADMINS = [
  {
    id: '5eed0000-0000-4000-8001-000000000097',
    username: 'e2eadmin',
    phoneNumber: '09129999997',
    fullName: 'ادمین تست',
  },
  {
    id: '5eed0000-0000-4000-8001-000000000098',
    username: 'e2eresetadmin',
    phoneNumber: '09129999998',
    fullName: 'ادمین بازیابی',
  },
] as const;

async function main() {
  await AppDataSource.initialize();
  try {
    const password = await bcrypt.hash(PASSWORD, 10);
    for (const admin of ADMINS) {
      await AppDataSource.query(
        `INSERT INTO "users" ("id","username","phoneNumber","fullName","role","isPhoneVerified","isEmailVerified","notificationPreferences","twoFactorEnabled","password")
         VALUES ($1,$2,$3,$4,'admin',true,false,'{}',false,$5)
         ON CONFLICT DO NOTHING`,
        [admin.id, admin.username, admin.phoneNumber, admin.fullName, password],
      );
    }
    console.log('admin-auth-seed: done');
  } finally {
    await AppDataSource.destroy();
  }
}

void main();
