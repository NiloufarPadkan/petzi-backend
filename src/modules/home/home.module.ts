import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from '../notifications/entities/notification.entities.js';
import {
  PetMedication,
  PetWeight,
} from '../pet-health/entities/pet-health.entities.js';
import { PetHealthModule } from '../pet-health/pet-health.module.js';
import { PetVaccine } from '../pets/entities/pet-vaccine.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { Subscription } from '../subscriptions/entities/subscription.entity.js';
import { HomeController } from './home.controller.js';
import { HomeService } from './home.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Pet,
      PetVaccine,
      PetMedication,
      PetWeight,
      Reservation,
      Subscription,
      Notification,
    ]),
    PetHealthModule,
    ProvidersModule,
  ],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
