/**
 * Back to a fresh demo: drops every table, runs the migrations, seeds the demo
 * data and saves the result as the backup «داده نمونه», which an Admin can
 * restore later from Settings → Backup without touching a terminal.
 *
 *   npm run demo:reset                                  # from source
 *   docker compose exec api npm run demo:reset:dist     # running container
 *   docker compose run --rm api npm run demo:reset:dist # container that cannot start
 *
 * DELETES ALL DATA in the configured database. Other backups are kept.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { AppDataSource } from '../config/data-source.js';
import configuration from '../config/configuration.js';
import { BACKUP_PARTS, BackupStore } from '../modules/backups/backup-store.js';
import { assertDemoDataAllowed } from './seed-guard.js';

assertDemoDataAllowed('demo-reset');

const extension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

function runSeed(name: string) {
  const { status } = spawnSync(
    process.execPath,
    [...process.execArgv, join(import.meta.dirname, `${name}.${extension}`)],
    { stdio: 'inherit' },
  );
  if (status !== 0) throw new Error(`${name} failed`);
}

async function main() {
  await AppDataSource.initialize();
  try {
    console.log(
      `demo-reset: clearing "${AppDataSource.options.database as string}"`,
    );
    await AppDataSource.dropDatabase();
    await AppDataSource.runMigrations();

    runSeed('dev-seed');
    runSeed('admin-auth-seed');

    const { backups } = configuration();
    const store = new BackupStore(
      AppDataSource,
      backups.directory,
      backups.uploadsDirectory,
    );
    const previous = (await store.list()).filter((item) => item.tag === 'demo');
    await store.create({
      name: 'داده نمونه',
      type: 'manual',
      tag: 'demo',
      description: 'وضعیت اولیه نسخه نمایشی',
      includes: [...BACKUP_PARTS],
    });
    for (const item of previous) await store.remove(item.id);
    console.log('demo-reset: done');
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error) => {
  console.error('demo-reset failed:', error);
  process.exit(1);
});
