import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsModule } from '../settings/settings.module.js';
import { User } from '../users/entities/user.entity.js';
import { FaqItem } from './entities/faq-item.entity.js';
import { SupportTicket } from './entities/support-ticket.entity.js';
import {
  AdminFaqController,
  AdminTicketsController,
  PublicSupportController,
} from './support.controllers.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([SupportTicket, FaqItem, User]), SettingsModule],
  controllers: [
    AdminTicketsController,
    AdminFaqController,
    PublicSupportController,
  ],
  providers: [SupportService],
})
export class SupportModule {}
