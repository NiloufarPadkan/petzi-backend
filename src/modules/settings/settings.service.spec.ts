import type { Repository } from 'typeorm';
import { SettingsGroup } from '../../common/enums/admin-panel.enums.js';
import type { SmsService } from '../sms/sms.service.js';
import type { SystemSetting } from './entities/system-setting.entity.js';
import { SECRET_MASK } from './settings.schema.js';
import { SettingsService } from './settings.service.js';

interface Gateway {
  code: string;
  merchantId?: string;
  apiKey?: string;
}

describe('SettingsService payment gateways', () => {
  let row: SystemSetting | null;
  let service: SettingsService;

  const group = SettingsGroup.PAYMENT_GATEWAYS;
  const zarinpal = {
    code: 'zarinpal',
    name: 'زرین‌پال',
    enabled: true,
    merchantId: 'merchant-1',
    apiKey: 'key-1',
  };
  const raw = async () =>
    ((await service.getRawGroup(group)).gateways as Gateway[])[0];

  beforeEach(async () => {
    row = null;
    service = new SettingsService(
      {
        findOne: () => Promise.resolve(row),
        save: (value: SystemSetting) => Promise.resolve((row = value)),
      } as unknown as Repository<SystemSetting>,
      {} as SmsService,
    );
    await service.updateGroup(group, { gateways: [zarinpal] }, 'admin');
  });

  it('never returns the merchant id or the key', async () => {
    const [gateway] = (await service.getGroup(group)).gateways as Gateway[];
    expect(gateway.merchantId).toBe(SECRET_MASK);
    expect(gateway.apiKey).toBe(SECRET_MASK);
  });

  it('keeps the stored values when the masks are sent back', async () => {
    const { gateways } = await service.getGroup(group);
    await service.updateGroup(group, { gateways }, 'admin');
    expect(await raw()).toMatchObject({
      merchantId: 'merchant-1',
      apiKey: 'key-1',
    });
  });

  it('saves a new merchant id', async () => {
    await service.updateGroup(
      group,
      {
        gateways: [
          { ...zarinpal, merchantId: 'merchant-2', apiKey: SECRET_MASK },
        ],
      },
      'admin',
    );
    expect(await raw()).toMatchObject({
      merchantId: 'merchant-2',
      apiKey: 'key-1',
    });
  });

  it('does not store a mask for a gateway that has no value', async () => {
    await service.updateGroup(
      group,
      {
        gateways: [
          {
            code: 'idpay',
            name: 'آی‌دی‌پی',
            enabled: false,
            merchantId: SECRET_MASK,
          },
        ],
      },
      'admin',
    );
    expect((await raw()).merchantId).toBeUndefined();
  });
});
