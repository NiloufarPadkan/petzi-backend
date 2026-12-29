import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsGroup } from '../../../common/enums/admin-panel.enums.js';
import { SettingsService } from '../../settings/settings.service.js';
import type {
  GatewayInitiateInput,
  GatewayInitiateResult,
  GatewaySettings,
  GatewayVerifyInput,
  GatewayVerifyResult,
  PaymentGatewayProvider,
} from './gateway.types.js';
import { MockProvider } from './mock.provider.js';
import { SandboxProvider } from './sandbox.provider.js';
import { ZarinpalProvider } from './zarinpal.provider.js';

/** Gateways that only exist for development and tests. */
const DEV_ONLY_GATEWAYS = new Set(['sandbox', 'mock']);

interface ConfiguredGateway {
  code: string;
  name?: string;
  enabled: boolean;
  merchantId?: string;
  apiKey?: string;
}

/** What a payer may see. Never add merchant ids, keys or other settings. */
export interface ActiveGateway {
  code: string;
  name: string;
}

/**
 * Picks a payment provider from the admin "payment gateways" settings. With
 * nothing enabled, development falls back to the sandbox gateway (a real
 * approve/cancel page); production refuses to take payments. `sandbox` and
 * `mock` can be requested explicitly in development and never in production.
 * New real gateways implement PaymentGatewayProvider and are registered here.
 */
@Injectable()
export class PaymentGatewayService {
  private readonly providers: Map<string, PaymentGatewayProvider>;

  constructor(
    private readonly settingsService: SettingsService,
    private readonly configService: ConfigService,
    zarinpal: ZarinpalProvider,
    mock: MockProvider,
    sandbox: SandboxProvider,
  ) {
    this.providers = new Map([zarinpal, mock, sandbox].map((p) => [p.code, p]));
  }

  /**
   * The gateways a payer can choose from, in the admin's order: enabled and
   * implemented here. Development without one offers the sandbox page.
   */
  async listActive(): Promise<ActiveGateway[]> {
    const { enabled, production } = await this.configured();
    const active = enabled
      .filter((g) => this.providers.has(g.code))
      .map((g) => ({ code: g.code, name: g.name?.trim() || g.code }));
    if (active.length || production) return active;
    return [{ code: 'sandbox', name: 'درگاه آزمایشی' }];
  }

  async initiate(
    requestedCode: string | undefined,
    input: GatewayInitiateInput,
  ): Promise<GatewayInitiateResult & { gatewayCode: string }> {
    const { provider, settings } = await this.resolve(requestedCode);
    const result = await provider.initiate(settings, input);
    return { ...result, gatewayCode: provider.code };
  }

  async verify(
    gatewayCode: string,
    input: GatewayVerifyInput,
  ): Promise<GatewayVerifyResult> {
    // The payer may have paid just before an admin switched the gateway off.
    const { provider, settings } = await this.resolve(gatewayCode, true);
    return provider.verify(settings, input);
  }

  private async configured() {
    const values = await this.settingsService.getRawGroup(
      SettingsGroup.PAYMENT_GATEWAYS,
    );
    const gateways = (values['gateways'] as ConfiguredGateway[]) ?? [];
    const sandbox = values['sandboxMode'] !== false;
    const production =
      this.configService.get<string>('nodeEnv') === 'production';

    const allowed = gateways.filter(
      (g) => !(production && DEV_ONLY_GATEWAYS.has(g.code)),
    );
    const enabled = allowed.filter((g) => g.enabled);
    return { allowed, enabled, sandbox, production };
  }

  private async resolve(requestedCode?: string, includeDisabled = false) {
    const { allowed, enabled, sandbox, production } = await this.configured();
    const candidates = includeDisabled ? allowed : enabled;
    const devRequest = !!requestedCode && DEV_ONLY_GATEWAYS.has(requestedCode);
    const chosen = requestedCode
      ? candidates.find((g) => g.code === requestedCode)
      : (enabled.find((g) => this.providers.has(g.code)) ?? enabled[0]);

    if (devRequest && !production && !chosen) {
      return {
        provider: this.providers.get(requestedCode)!,
        settings: {
          code: requestedCode,
          sandbox: true,
        } satisfies GatewaySettings,
      };
    }
    if (requestedCode && !chosen) {
      throw new BadRequestException('درگاه انتخاب‌شده فعال نیست');
    }
    if (chosen) {
      const provider = this.providers.get(chosen.code);
      if (!provider) {
        throw new ServiceUnavailableException(
          `پیاده‌سازی درگاه «${chosen.code}» وجود ندارد`,
        );
      }
      const settings: GatewaySettings = {
        code: chosen.code,
        merchantId: chosen.merchantId,
        apiKey: chosen.apiKey,
        sandbox,
      };
      return { provider, settings };
    }

    if (production) {
      throw new ServiceUnavailableException(
        'درگاه پرداخت فعالی تنظیم نشده است',
      );
    }
    return {
      provider: this.providers.get('sandbox')!,
      settings: { code: 'sandbox', sandbox: true } satisfies GatewaySettings,
    };
  }
}
