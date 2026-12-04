import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import { AdminPlansController } from './admin-plans.controller.js';
import { PremiumPlan } from './entities/premium-plan.entity.js';
import { PlansService } from './plans.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PremiumPlan, Subscription])],
  controllers: [AdminPlansController],
  providers: [PlansService],
})
export class PlansModule {}
