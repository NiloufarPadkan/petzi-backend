import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { PremiumPlan } from '../plans/entities/premium-plan.entity.js';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import { PremiumController } from './premium.controller.js';
import { PremiumService } from './premium.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PremiumPlan, Subscription, Payment]),
    PaymentsModule,
    NotificationsModule,
  ],
  controllers: [PremiumController],
  providers: [PremiumService],
})
export class PremiumModule {}
