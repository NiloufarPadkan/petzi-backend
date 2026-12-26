import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import type { DataSource, QueryRunner } from 'typeorm';

export const BACKUP_PARTS = ['database', 'uploads', 'settings'] as const;
export type BackupPart = (typeof BACKUP_PARTS)[number];
export type BackupKind = 'auto' | 'manual';
/** `demo`: the seeded state. `safety`: taken just before a restore. */
export type BackupTag = 'demo' | 'safety';

export interface BackupRecord {
  id: string;
  name: string;
  type: BackupKind;
  tag: BackupTag | null;
  status: 'ready';
  sizeBytes: number;
  createdAt: string;
  description: string | null;
  includes: BackupPart[];
  /** Fingerprint of the tables; a backup fits only the schema it came from. */
  schema: string;
}

export interface NewBackup {
  name: string;
  type: BackupKind;
  tag?: BackupTag;
  description?: string | null;
  includes: BackupPart[];
}

/** The backup was made by another version of the database schema. */
export class BackupSchemaMismatchError extends Error {}

const SETTINGS_TABLES = ['system_settings'];
const IGNORED_TABLES = ['migrations', 'typeorm_metadata'];
const ID_PATTERN = /^[0-9a-f-]{36}$/;

/**
 * Backups as files, so that restoring the database never touches the list of
 * backups. Each one is `<id>.json` (the record) next to `<id>.ndjson.gz`:
 *
 *   {"table": "users", "rows": "<json array as text>"}
 *   {"sequences": [{"name": "payments_number_seq", "last": "7", "called": true}]}
 *   {"file": "pet-photos/a.png", "data": "<base64>"}
 *
 * Rows stay text from Postgres to Postgres, so no value is converted on the way.
 */
export class BackupStore {
  constructor(
    private readonly dataSource: DataSource,
    private readonly directory: string,
    private readonly uploadsDirectory: string,
  ) {}

  /** Newest first. */
  async list(): Promise<BackupRecord[]> {
    if (!existsSync(this.directory)) return [];
    const names = (await readdir(this.directory)).filter((name) =>
      name.endsWith('.json'),
    );
    const records = await Promise.all(
      names.map(
        async (name) =>
          JSON.parse(
            await readFile(join(this.directory, name), 'utf8'),
          ) as BackupRecord,
      ),
    );
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async find(id: string): Promise<BackupRecord | null> {
    const file = this.recordPath(id);
    if (!file || !existsSync(file)) return null;
    return JSON.parse(await readFile(file, 'utf8')) as BackupRecord;
  }

  archivePath(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error('Invalid backup id');
    return join(this.directory, `${id}.ndjson.gz`);
  }

  async create(input: NewBackup): Promise<BackupRecord> {
    await mkdir(this.directory, { recursive: true });
    const id = randomUUID();
    const archive = this.archivePath(id);
    const partial = `${archive}.partial`;
    const createdAt = new Date().toISOString();
    try {
      const schema = await this.schemaFingerprint();
      await this.writeArchive(partial, input.includes);
      const record: BackupRecord = {
        id,
        name: input.name,
        type: input.type,
        tag: input.tag ?? null,
        status: 'ready',
        sizeBytes: (await stat(partial)).size,
        createdAt,
        description: input.description ?? null,
        includes: input.includes,
        schema,
      };
      await rename(partial, archive);
      // Written last: a backup is listed only once it is complete.
      await writeFile(
        join(this.directory, `${id}.json`),
        JSON.stringify(record, null, 2),
      );
      return record;
    } catch (error) {
      await rm(partial, { force: true });
      await rm(archive, { force: true });
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const record = this.recordPath(id);
    if (!record) return;
    await rm(record, { force: true });
    await rm(this.archivePath(id), { force: true });
  }

  /** Replaces the parts the backup holds. The tables change all or nothing. */
  async restore(record: BackupRecord): Promise<void> {
    if (record.schema !== (await this.schemaFingerprint())) {
      throw new BackupSchemaMismatchError();
    }
    const tables = new Map<string, string>();
    let sequences: { name: string; last: string; called: boolean }[] = [];
    await this.readArchive(record.id, (line) => {
      if ('table' in line)
        tables.set(line.table as string, line.rows as string);
      if ('sequences' in line) sequences = line.sequences as typeof sequences;
    });

    if (tables.size) {
      const runner = this.dataSource.createQueryRunner();
      try {
        await runner.startTransaction();
        await runner.query(
          `TRUNCATE ${[...tables.keys()].map((name) => `"${name}"`).join(', ')}`,
        );
        for (const name of await this.parentsFirst(runner, [
          ...tables.keys(),
        ])) {
          await runner.query(
            `INSERT INTO "${name}" SELECT * FROM json_populate_recordset(NULL::"${name}", $1::json)`,
            [tables.get(name)],
          );
        }
        for (const { name, last, called } of sequences) {
          await runner.query(`SELECT setval($1::regclass, $2::bigint, $3)`, [
            `"${name}"`,
            last,
            called,
          ]);
        }
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      } finally {
        await runner.release();
      }
    }

    if (record.includes.includes('uploads')) await this.restoreUploads(record);
  }

  // ---- archive ----

  private async writeArchive(file: string, includes: BackupPart[]) {
    const gzip = createGzip();
    const written = pipeline(gzip, createWriteStream(file));
    // Reported by `await written`; keeps it from being unhandled until then.
    written.catch(() => undefined);
    const write = async (line: object) => {
      if (!gzip.write(`${JSON.stringify(line)}\n`)) {
        await Promise.race([once(gzip, 'drain'), written]);
      }
    };

    try {
      if (includes.includes('database') || includes.includes('settings')) {
        const runner = this.dataSource.createQueryRunner();
        try {
          // One snapshot for every table.
          await runner.startTransaction('REPEATABLE READ');
          for (const name of await this.tables(runner, includes)) {
            const [{ rows }] = (await runner.query(
              `SELECT coalesce(json_agg(t), '[]'::json)::text AS "rows" FROM "${name}" t`,
            )) as { rows: string }[];
            await write({ table: name, rows });
          }
          if (includes.includes('database')) {
            await write({ sequences: await this.sequences(runner) });
          }
          await runner.commitTransaction();
        } catch (error) {
          await runner.rollbackTransaction();
          throw error;
        } finally {
          await runner.release();
        }
      }
      if (includes.includes('uploads')) {
        for (const path of await this.uploadedFiles()) {
          const data = await readFile(join(this.uploadsDirectory, path));
          await write({ file: path, data: data.toString('base64') });
        }
      }
      gzip.end();
    } catch (error) {
      gzip.destroy(error as Error);
      throw error;
    }
    await written;
  }

  private async readArchive(
    id: string,
    onLine: (line: Record<string, unknown>) => void | Promise<void>,
  ) {
    const source = createReadStream(this.archivePath(id));
    const gunzip = createGunzip();
    source.on('error', (error) => gunzip.destroy(error));
    const lines = createInterface({
      input: source.pipe(gunzip),
      crlfDelay: Infinity,
    });
    const failed = new Promise<never>((_, reject) =>
      gunzip.once('error', reject),
    );
    failed.catch(() => undefined);
    const read = async () => {
      for await (const line of lines) {
        if (line) await onLine(JSON.parse(line) as Record<string, unknown>);
      }
    };
    await Promise.race([read(), failed]);
  }

  // ---- database ----

  private async tables(
    runner: QueryRunner,
    includes: BackupPart[],
  ): Promise<string[]> {
    const rows = (await runner.query(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
    )) as { name: string }[];
    return rows
      .map((row) => row.name)
      .filter((name) => !IGNORED_TABLES.includes(name))
      .filter((name) =>
        includes.includes(
          SETTINGS_TABLES.includes(name) ? 'settings' : 'database',
        ),
      );
  }

  private async sequences(runner: QueryRunner) {
    const names = (await runner.query(
      `SELECT sequencename AS name FROM pg_sequences
       WHERE schemaname = 'public' AND sequencename NOT LIKE 'migrations%' ORDER BY 1`,
    )) as { name: string }[];
    const result: { name: string; last: string; called: boolean }[] = [];
    for (const { name } of names) {
      const [row] = (await runner.query(
        `SELECT last_value::text AS last, is_called AS called FROM "${name}"`,
      )) as { last: string; called: boolean }[];
      result.push({ name, ...row });
    }
    return result;
  }

  /** Orders tables so that every foreign key points at rows already inserted. */
  private async parentsFirst(
    runner: QueryRunner,
    names: string[],
  ): Promise<string[]> {
    const links = (await runner.query(
      `SELECT DISTINCT child.relname AS child, parent.relname AS parent
       FROM pg_constraint c
       JOIN pg_class child ON child.oid = c.conrelid
       JOIN pg_class parent ON parent.oid = c.confrelid
       WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
         AND c.conrelid <> c.confrelid`,
    )) as { child: string; parent: string }[];
    const waiting = new Set(names);
    const ordered: string[] = [];
    while (waiting.size) {
      const free = [...waiting].filter(
        (name) => !links.some((l) => l.child === name && waiting.has(l.parent)),
      );
      if (!free.length) throw new Error('Circular foreign keys');
      for (const name of free) {
        waiting.delete(name);
        ordered.push(name);
      }
    }
    return ordered;
  }

  private async schemaFingerprint(): Promise<string> {
    const [{ hash }] = await this.dataSource.query<{ hash: string }[]>(
      `SELECT md5(string_agg(concat_ws(':', table_name, column_name, udt_name, is_nullable), ','
                ORDER BY table_name COLLATE "C", column_name COLLATE "C")) AS hash
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name <> ALL($1)`,
      [IGNORED_TABLES],
    );
    return hash;
  }

  // ---- uploads ----

  /** Paths relative to the uploads folder, with `/`. */
  private async uploadedFiles(): Promise<string[]> {
    if (!existsSync(this.uploadsDirectory)) return [];
    const entries = await readdir(this.uploadsDirectory, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(this.uploadsDirectory, join(entry.parentPath, entry.name))
          .split(sep)
          .join('/'),
      )
      .sort();
  }

  private async restoreUploads(record: BackupRecord) {
    const root = resolve(this.uploadsDirectory);
    const kept = new Set<string>();
    await this.readArchive(record.id, async (line) => {
      if (!('file' in line)) return;
      const path = line.file as string;
      const target = resolve(root, path);
      if (!target.startsWith(root + sep)) {
        throw new Error(`Unsafe path in backup: ${path}`);
      }
      await mkdir(dirname(target), { recursive: true });
      // Removed first: a file made by another user cannot be overwritten.
      await rm(target, { force: true });
      await writeFile(target, Buffer.from(line.data as string, 'base64'));
      kept.add(path);
    });
    for (const path of await this.uploadedFiles()) {
      if (!kept.has(path)) await rm(join(root, path), { force: true });
    }
  }

  private recordPath(id: string): string | null {
    return ID_PATTERN.test(id) ? join(this.directory, `${id}.json`) : null;
  }
}
