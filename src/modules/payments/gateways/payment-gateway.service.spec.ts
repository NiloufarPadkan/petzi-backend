import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SettingsService } from '../../settings/settings.service.js';
import type { PaymentGatewayProvider } from './gateway.types.js';
import { PaymentGatewayService } from './payment-gateway.service.js';

const input = {
  paymentId: 'p1',
  amountToman: 1000,
  description: 'test',
  callbackUrl: 'http://api.test/callback',
};

function fakeProvider(code: string): PaymentGatewayProvider {
  return {
    code,
    initiate: vi
      .fn()
      .mockResolvedValue({
        authority: `${code}-A`,
        redirectUrl: `https://${code}.test`,
      }),
    verify: vi.fn().mockResolvedValue({ success: true }),
  };
}

function service(nodeEnv: string, gateways: unknown[] = []) {
  const settings = {
    getRawGroup: vi.fn().mockResolvedValue({ gateways, sandboxMode: true }),
  } as unknown as SettingsService;
  const config = { get: () => nodeEnv } as unknown as ConfigService;
  return new PaymentGatewayService(
    settings,
    config,
    fakeProvider('zarinpal') as never,
    fakeProvider('mock') as never,
    fakeProvider('sandbox') as never,
  );
}

describe('PaymentGatewayService', () => {
  it('falls back to the sandbox gateway in development', async () => {
    const result = await service('development').initiate(undefined, input);
    expect(result.gatewayCode).toBe('sandbox');
  });

  it('allows requesting mock or sandbox explicitly in development', async () => {
    await expect(
      service('development').initiate('mock', input),
    ).resolves.toMatchObject({ gatewayCode: 'mock' });
    await expect(
      service('development').initiate('sandbox', input),
    ).resolves.toMatchObject({ gatewayCode: 'sandbox' });
  });

  it('uses the first enabled real gateway', async () => {
    const result = await service('development', [
      { code: 'zarinpal', enabled: true, merchantId: 'm' },
    ]).initiate(undefined, input);
    expect(result.gatewayCode).toBe('zarinpal');
  });

  it('refuses to take payments in production without a real gateway', async () => {
    await expect(
      service('production').initiate(undefined, input),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('never uses dev-only gateways in production, even when enabled or requested', async () => {
    const prod = service('production', [{ code: 'sandbox', enabled: true }]);
    await expect(prod.initiate(undefined, input)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(prod.initiate('sandbox', input)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(prod.initiate('mock', input)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a requested gateway that is not enabled', async () => {
    await expect(
      service('development').initiate('zarinpal', input),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('skips an enabled gateway without an implementation when none is requested', async () => {
    const result = await service('production', [
      { code: 'idpay', enabled: true },
      { code: 'zarinpal', enabled: true },
    ]).initiate(undefined, input);
    expect(result.gatewayCode).toBe('zarinpal');
  });

  it('still verifies a payment whose gateway was switched off meanwhile', async () => {
    const off = service('production', [{ code: 'zarinpal', enabled: false }]);
    await expect(
      off.verify('zarinpal', { authority: 'A', amountToman: 1 }),
    ).resolves.toEqual({ success: true });
    await expect(
      off.verify('sandbox', { authority: 'A', amountToman: 1 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(off.initiate('zarinpal', input)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  describe('listActive', () => {
    it('gives only the code and name of enabled, implemented gateways', async () => {
      const list = await service('production', [
        { code: 'idpay', name: 'آی‌دی‌پی', enabled: true },
        {
          code: 'zarinpal',
          name: 'زرین‌پال',
          enabled: true,
          merchantId: 'm',
          apiKey: 'k',
          callbackUrl: 'u',
        },
        { code: 'sandbox', name: 's', enabled: true },
      ]).listActive();
      expect(list).toEqual([{ code: 'zarinpal', name: 'زرین‌پال' }]);
    });

    it('leaves out disabled gateways', async () => {
      await expect(
        service('production', [
          { code: 'zarinpal', name: 'z', enabled: false },
        ]).listActive(),
      ).resolves.toEqual([]);
    });

    it('offers the sandbox in development when nothing is enabled', async () => {
      await expect(service('development').listActive()).resolves.toEqual([
        { code: 'sandbox', name: 'درگاه آزمایشی' },
      ]);
    });
  });
});
