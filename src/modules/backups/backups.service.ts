import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { SettingsGroup } from '../../common/enums/admin-panel.enums.js';
import { SettingsService } from '../settings/settings.service.js';
import { lastBackupSlot } from './backup-schedule.js';
import {
  BACKUP_PARTS,
  BackupPart,
  BackupRecord,
  BackupSchemaMismatchError,
  BackupStore,
} from './backup-store.js';

export interface CreateBackupInput {
  name?: string;
  description?: string;
  includes?: BackupPart[];
}

const MAX_MANUAL_BACKUPS = 50;
const CHECK_INTERVAL_MS = 60_000;

const faDate = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tehran',
});

@Injectable()
export class BackupsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BackupsService.name);
  private readonly store: BackupStore;
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly settingsService: SettingsService,
  ) {
    this.store = new BackupStore(
      dataSource,
      configService.getOrThrow<string>('backups.directory'),
      configService.getOrThrow<string>('backups.uploadsDirectory'),
    );
  }

  onModuleInit(): void {
    if (!this.configService.get<boolean>('backups.scheduleEnabled')) return;
    this.timer = setInterval(() => void this.runDue(), CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  list(): Promise<BackupRecord[]> {
    return this.store.list();
  }

  async create(input: CreateBackupInput): Promise<BackupRecord> {
    const manual = (await this.store.list()).filter(
      (item) => item.type === 'manual' && !item.tag,
    );
    if (manual.length >= MAX_MANUAL_BACKUPS) {
      throw new BadRequestException('سقف تعداد نسخه‌های پشتیبان پر شده است');
    }
    return this.exclusive(() =>
      this.store.create({
        name: input.name?.trim() || `پشتیبان ${faDate.format(new Date())}`,
        type: 'manual',
        description: input.description?.trim() || null,
        includes: input.includes?.length
          ? [...new Set(input.includes)]
          : [...BACKUP_PARTS],
      }),
    );
  }

  /** Restores a backup after saving the current state as a `safety` backup. */
  async restore(id: string): Promise<void> {
    const record = await this.getOrThrow(id);
    await this.exclusive(async () => {
      const safety = await this.store.create({
        name: `پیش از بازیابی ${faDate.format(new Date())}`,
        type: 'manual',
        tag: 'safety',
        description: `وضعیت سیستم پیش از بازیابی «${record.name}»`,
        includes: [...BACKUP_PARTS],
      });
      try {
        await this.store.restore(record);
      } catch (error) {
        if (error instanceof BackupSchemaMismatchError) {
          await this.store.remove(safety.id);
          throw new ConflictException(
            'این نسخه پشتیبان با ساختار فعلی پایگاه داده سازگار نیست',
          );
        }
        throw error;
      }
      for (const item of await this.store.list()) {
        if (item.tag === 'safety' && item.id !== safety.id) {
          await this.store.remove(item.id);
        }
      }
    });
  }

  async remove(id: string): Promise<void> {
    await this.getOrThrow(id);
    await this.exclusive(() => this.store.remove(id));
  }

  async getDownload(id: string): Promise<{ filename: string; path: string }> {
    const record = await this.getOrThrow(id);
    return {
      filename: `petzi-backup-${record.createdAt.slice(0, 10)}-${id.slice(0, 8)}.ndjson.gz`,
      path: this.store.archivePath(id),
    };
  }

  /** Takes the automatic backup when its time has come, then drops old ones. */
  async runDue(now = new Date()): Promise<void> {
    if (this.busy) return;
    try {
      const settings = await this.settingsService.getRawGroup(
        SettingsGroup.BACKUP,
      );
      if (settings['autoBackupEnabled'] !== true) return;
      const automatic = async () =>
        (await this.store.list()).filter((item) => item.type === 'auto');
      const slot = lastBackupSlot(
        now,
        String(settings['frequency']),
        String(settings['backupTime']),
      );
      const [latest] = await automatic();
      if (latest && new Date(latest.createdAt) >= slot) return;

      await this.exclusive(async () => {
        await this.store.create({
          name: `نسخه خودکار ${faDate.format(now)}`,
          type: 'auto',
          includes: [...BACKUP_PARTS],
        });
        const keep = Math.max(1, Number(settings['retentionCount']) || 1);
        for (const old of (await automatic()).slice(keep)) {
          await this.store.remove(old.id);
        }
      });
    } catch (error) {
      this.logger.error(`Automatic backup failed: ${(error as Error).message}`);
    }
  }

  private async getOrThrow(id: string): Promise<BackupRecord> {
    const record = await this.store.find(id);
    if (!record) throw new NotFoundException('نسخه پشتیبان یافت نشد');
    return record;
  }

  /** One backup or restore at a time. */
  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.busy) {
      throw new ConflictException(
        'یک عملیات پشتیبان‌گیری یا بازیابی در حال اجراست',
      );
    }
    this.busy = true;
    try {
      return await work();
    } finally {
      this.busy = false;
    }
  }
}
