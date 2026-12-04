import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClinicReview } from '../clinics/entities/clinic-review.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { ReservationEvent } from '../reservations/entities/reservation-event.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { ReservationPaymentsController } from './reservation-payments.controller.js';
import { ReservationPaymentsService } from './reservation-payments.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Reservation,
      ReservationEvent,
      Pet,
      VetReview,
      ClinicReview,
      Clinic,
      Payment,
    ]),
    ProvidersModule,
    NotificationsModule,
    PaymentsModule,
  ],
  controllers: [BookingsController, ReservationPaymentsController],
  providers: [BookingsService, ReservationPaymentsService],
})
export class BookingsModule {}
