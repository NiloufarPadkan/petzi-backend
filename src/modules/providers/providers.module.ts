import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClinicMember } from '../clinic-panel/entities/clinic-member.entity.js';
import { ClinicImage } from '../clinics/entities/clinic-image.entity.js';
import { ClinicReview } from '../clinics/entities/clinic-review.entity.js';
import { ClinicServiceItem } from '../clinics/entities/clinic-service-item.entity.js';
import { ClinicWorkingHour } from '../clinics/entities/clinic-working-hour.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { VetClinicService } from '../vets/entities/vet-clinic-service.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import { VetWorkingHour } from '../vets/entities/vet-working-hour.entity.js';
import { AvailabilityService } from './availability.service.js';
import { FavoriteProvider } from './entities/favorite.entity.js';
import {
  FavoritesController,
  ProvidersController,
} from './providers.controller.js';
import { ProvidersService } from './providers.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VetProfile,
      VetWorkingHour,
      VetClinicService,
      VetReview,
      Clinic,
      ClinicWorkingHour,
      ClinicServiceItem,
      ClinicImage,
      ClinicReview,
      ClinicMember,
      FavoriteProvider,
      Reservation,
    ]),
  ],
  controllers: [ProvidersController, FavoritesController],
  providers: [AvailabilityService, ProvidersService],
  exports: [AvailabilityService, ProvidersService],
})
export class ProvidersModule {}
