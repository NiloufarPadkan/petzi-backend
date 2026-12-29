import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { PremiumPlan } from '../plans/entities/premium-plan.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { SettingsModule } from '../settings/settings.module.js';
import { User } from '../users/entities/user.entity.js';
import { AdminPaymentsController } from './admin-payments.controller.js';
import { Payment } from './entities/payment.entity.js';
import { PaymentGatewayService } from './gateways/payment-gateway.service.js';
import { MockProvider } from './gateways/mock.provider.js';
import { SandboxProvider } from './gateways/sandbox.provider.js';
import { ZarinpalProvider } from './gateways/zarinpal.provider.js';
import { PaymentGatewaysController } from './payment-gateways.controller.js';
import { PaymentsService } from './payments.service.js';
import { SandboxPaymentController } from './sandbox-payment.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, User, Reservation, PremiumPlan, Clinic]),
    SettingsModule,
  ],
  controllers: [
    AdminPaymentsController,
    PaymentGatewaysController,
    SandboxPaymentController,
  ],
  providers: [
    PaymentsService,
    PaymentGatewayService,
    ZarinpalProvider,
    MockProvider,
    SandboxProvider,
  ],
  exports: [PaymentGatewayService],
})
export class PaymentsModule {}
