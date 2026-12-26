import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Address } from '../addresses/entities/address.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { AdminUserNotesController } from './admin-user-notes.controller.js';
import { AdminUserNotesService } from './admin-user-notes.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { UserNote } from './entities/user-note.entity.js';
import { User } from './entities/user.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { ChatMessage } from '../messages/entities/chat-message.entity.js';
import { SupportTicket } from '../support/entities/support-ticket.entity.js';
import { AdminUserActivitiesController } from './admin-user-activities.controller.js';
import { AdminUserActivitiesService } from './admin-user-activities.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Pet,
      Address,
      Subscription,
      UserNote,
      Reservation,
      Payment,
      ChatMessage,
      SupportTicket,
    ]),
    SubscriptionsModule,
  ],
  controllers: [
    UsersController,
    AdminUserNotesController,
    AdminUserActivitiesController,
  ],
  providers: [
    UsersService,
    AdminUsersService,
    AdminUserNotesService,
    AdminUserActivitiesService,
  ],
  exports: [UsersService],
})
export class UsersModule {}
