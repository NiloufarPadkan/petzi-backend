import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AdminReservationsController } from './admin-reservations.controller.js';
import { ReservationEvent } from './entities/reservation-event.entity.js';
import { ReservationNote } from './entities/reservation-note.entity.js';
import { Reservation } from './entities/reservation.entity.js';
import { ReservationsService } from './reservations.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Reservation,
      ReservationNote,
      ReservationEvent,
      User,
      Pet,
      Clinic,
    ]),
    NotificationsModule,
  ],
  controllers: [AdminReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
