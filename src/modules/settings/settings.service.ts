import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { SettingsGroup } from '../../common/enums/admin-panel.enums.js';
import { SmsService } from '../sms/sms.service.js';
import { SystemSetting } from './entities/system-setting.entity.js';
import { SECRET_MASK, SETTINGS_SCHEMA, SettingField } from './settings.schema.js';

type SettingValues = Record<string, unknown>;

interface GatewayConfig {
  code: string;
  name: string;
  enabled: boolean;
  merchantId?: string;
  apiKey?: string;
  description?: string;
  callbackUrl?: string;
}

export type BackupKind = 'auto' | 'manual';
export type BackupStatus = 'ready' | 'pending';

export interface BackupRecord {
  id: string;
  name: string;
  type: BackupKind;
  status: BackupStatus;
  sizeBytes: number;
  createdAt: string;
  description: string | null;
  includes: string[];
}

export interface CreateBackupInput {
  name?: string;
  description?: string;
  includes?: string[];
}

const MAX_STRING_LENGTH = 500;
const MAX_LONG_TEXT_LENGTH = 50_000;
const MAX_GATEWAYS = 20;
const MAX_BACKUPS = 50;

@Injectable()
export class SettingsService {
  /** In-memory mock archive — not a real DB dump pipeline. */
  private backups: BackupRecord[] = SettingsService.seedBackups();

  constructor(
    @InjectRepository(SystemSetting)
    private readonly settingsRepository: Repository<SystemSetting>,
    private readonly smsService: SmsService,
  ) {}

  private static seedBackups(): BackupRecord[] {
    const now = Date.now();
    return [
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'نسخه خودکار - ۱۴۰۲/۱۲/۲۴',
        type: 'auto',
        status: 'ready',
        sizeBytes: 124_500_000,
        createdAt: new Date(now - 2 * 86_400_000).toISOString(),
        description: null,
        includes: ['database', 'uploads', 'logs'],
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'پشتیبان دستی قبل از بروزرسانی',
        type: 'manual',
        status: 'ready',
        sizeBytes: 123_200_000,
        createdAt: new Date(now - 86_400_000).toISOString(),
        description: 'پشتیبان قبل از بروزرسانی سیستم',
        includes: ['database', 'uploads'],
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'نسخه خودکار - ۱۴۰۲/۱۲/۰۶',
        type: 'auto',
        status: 'pending',
        sizeBytes: 124_100_000,
        createdAt: new Date(now - 12 * 3_600_000).toISOString(),
        description: null,
        includes: ['database'],
      },
    ];
  }

  /** Every group with defaults applied, secrets masked. */
  async getAll(): Promise<Record<SettingsGroup, SettingValues>> {
    const rows = await this.settingsRepository.find();
    const stored = new Map(rows.map((row) => [row.group, row.values]));
    const result = {} as Record<SettingsGroup, SettingValues>;
    for (const group of Object.values(SettingsGroup)) {
      result[group] = this.mask(
        group,
        this.withDefaults(group, stored.get(group)),
      );
    }
    return result;
  }

  async getGroup(group: SettingsGroup): Promise<SettingValues> {
    return this.mask(group, await this.getRawGroup(group));
  }

  /** Unmasked values for server-side use (never return these over HTTP). */
  async getRawGroup(group: SettingsGroup): Promise<SettingValues> {
    const row = await this.settingsRepository.findOne({ where: { group } });
    return this.withDefaults(group, row?.values);
  }

  async updateGroup(
    group: SettingsGroup,
    input: Record<string, unknown>,
    actorId: string,
  ): Promise<SettingValues> {
    const schema = SETTINGS_SCHEMA[group];
    const current = await this.getRawGroup(group);
    const next: SettingValues = { ...current };

    for (const [key, value] of Object.entries(input ?? {})) {
      const field = schema[key];
      if (!field) {
        throw new BadRequestException(
          `تنظیم «${key}» برای این بخش تعریف نشده است`,
        );
      }
      if (field.secret && value === SECRET_MASK) continue;
      next[key] =
        key === 'gateways'
          ? this.validateGateways(value, current['gateways'])
          : this.validateValue(key, field, value);
    }

    await this.settingsRepository.save({
      group,
      values: next,
      updatedById: actorId,
    });
    return this.mask(group, next);
  }

  async sendTestSms(phoneNumber: string, message?: string): Promise<void> {
    const values = await this.getRawGroup(SettingsGroup.EMAIL_SMS);
    if (values['smsEnabled'] !== true) {
      throw new BadRequestException('ارسال پیامک در تنظیمات فعال نشده است');
    }
    await this.smsService.sendText(
      phoneNumber,
      message?.trim() || 'این یک پیامک آزمایشی از پنل مدیریت پتزی است.',
    );
  }

  listBackups(): BackupRecord[] {
    return [...this.backups].sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : -1,
    );
  }

  createBackup(input: CreateBackupInput = {}): BackupRecord {
    if (this.backups.length >= MAX_BACKUPS) {
      throw new BadRequestException('سقف تعداد نسخه‌های پشتیبان پر شده است');
    }
    const includes =
      Array.isArray(input.includes) && input.includes.length
        ? input.includes.filter((item) => typeof item === 'string')
        : ['database'];
    const record: BackupRecord = {
      id: randomUUID(),
      name: (input.name?.trim() ||
        `پشتیبان-${new Date().toISOString().slice(0, 10)}`) as string,
      type: 'manual',
      status: 'ready',
      sizeBytes: 110_000_000 + Math.floor(Math.random() * 20_000_000),
      createdAt: new Date().toISOString(),
      description: input.description?.trim() || null,
      includes,
    };
    this.backups = [record, ...this.backups].slice(0, MAX_BACKUPS);
    return record;
  }

  restoreBackup(id: string): BackupRecord {
    const record = this.backups.find((item) => item.id === id);
    if (!record) {
      throw new NotFoundException('نسخه پشتیبان یافت نشد');
    }
    if (record.status !== 'ready') {
      throw new BadRequestException('این نسخه هنوز برای بازیابی آماده نیست');
    }
    // Mock restore — no filesystem mutation.
    return record;
  }

  getBackupDownload(id: string): { filename: string; content: Buffer } {
    const record = this.backups.find((item) => item.id === id);
    if (!record) {
      throw new NotFoundException('نسخه پشتیبان یافت نشد');
    }
    const payload = JSON.stringify(
      {
        mock: true,
        id: record.id,
        name: record.name,
        type: record.type,
        createdAt: record.createdAt,
        includes: record.includes,
      },
      null,
      2,
    );
    return {
      filename: `${record.id}.json`,
      content: Buffer.from(payload, 'utf8'),
    };
  }

  async regeneratePublicApiKey(
    actorId: string,
  ): Promise<{ publicApiKey: string }> {
    const key = `mp_pub_live_${randomBytes(16).toString('hex')}`;
    await this.updateGroup(
      SettingsGroup.OTHER,
      { publicApiKey: key },
      actorId,
    );
    // Return once in clear — subsequent reads stay masked.
    return { publicApiKey: key };
  }

  private withDefaults(
    group: SettingsGroup,
    stored?: SettingValues,
  ): SettingValues {
    const values: SettingValues = {};
    for (const [key, field] of Object.entries(SETTINGS_SCHEMA[group])) {
      values[key] = stored?.[key] ?? field.default;
    }
    return values;
  }

  private mask(group: SettingsGroup, values: SettingValues): SettingValues {
    const masked: SettingValues = { ...values };
    for (const [key, field] of Object.entries(SETTINGS_SCHEMA[group])) {
      if (field.secret && masked[key]) masked[key] = SECRET_MASK;
    }
    if (Array.isArray(masked['gateways'])) {
      masked['gateways'] = (masked['gateways'] as GatewayConfig[]).map(
        (gateway) => ({
          ...gateway,
          apiKey: gateway.apiKey ? SECRET_MASK : undefined,
        }),
      );
    }
    return masked;
  }

  private validateValue(key: string, field: SettingField, value: unknown) {
    switch (field.type) {
      case 'boolean':
        if (typeof value !== 'boolean')
          this.invalid(key, 'باید درست/نادرست باشد');
        return value;
      case 'number':
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
          this.invalid(key, 'باید عدد غیرمنفی باشد');
        }
        return value;
      case 'string':
        if (
          typeof value !== 'string' ||
          value.length > (field.long ? MAX_LONG_TEXT_LENGTH : MAX_STRING_LENGTH)
        ) {
          this.invalid(
            key,
            field.long
              ? 'متن بیش از حد طولانی است'
              : 'باید متن کوتاه‌تر از ۵۰۰ کاراکتر باشد',
          );
        }
        if (key === 'webhookUrl' && value && !/^https?:\/\//i.test(value)) {
          this.invalid(key, 'باید با http:// یا https:// شروع شود');
        }
        return value.trim();
      default:
        return value;
    }
  }

  private validateGateways(value: unknown, current: unknown): GatewayConfig[] {
    if (!Array.isArray(value) || value.length > MAX_GATEWAYS) {
      this.invalid('gateways', 'باید فهرستی از درگاه‌ها باشد');
    }
    const previous = new Map(
      ((current as GatewayConfig[] | undefined) ?? []).map((g) => [g.code, g]),
    );
    const seen = new Set<string>();
    return (value as Record<string, unknown>[]).map((item) => {
      const { code, name, enabled, merchantId, apiKey, description, callbackUrl } =
        item ?? {};
      if (
        typeof code !== 'string' ||
        !/^[a-z0-9_-]{2,30}$/i.test(code) ||
        typeof name !== 'string' ||
        !name.trim() ||
        typeof enabled !== 'boolean'
      ) {
        this.invalid(
          'gateways',
          'هر درگاه به کد، نام و وضعیت فعال بودن نیاز دارد',
        );
      }
      if (seen.has(code)) {
        this.invalid('gateways', 'کد درگاه‌ها نباید تکراری باشد');
      }
      seen.add(code);
      for (const secretish of [merchantId, apiKey, description, callbackUrl]) {
        if (
          secretish !== undefined &&
          (typeof secretish !== 'string' ||
            secretish.length > MAX_STRING_LENGTH)
        ) {
          this.invalid('gateways', 'اطلاعات درگاه نامعتبر است');
        }
      }
      if (
        typeof callbackUrl === 'string' &&
        callbackUrl &&
        !/^https?:\/\//i.test(callbackUrl)
      ) {
        this.invalid('gateways', 'آدرس بازگشت باید با http:// یا https:// شروع شود');
      }
      return {
        code: code,
        name: name.trim(),
        enabled: enabled,
        merchantId: (merchantId as string | undefined) || undefined,
        description: (description as string | undefined)?.trim() || undefined,
        callbackUrl: (callbackUrl as string | undefined)?.trim() || undefined,
        // A masked key means "unchanged".
        apiKey:
          apiKey === SECRET_MASK
            ? previous.get(code)?.apiKey
            : (apiKey as string | undefined) || undefined,
      };
    });
  }

  private invalid(key: string, reason: string): never {
    throw new BadRequestException(`مقدار «${key}» نامعتبر است: ${reason}`);
  }
}
