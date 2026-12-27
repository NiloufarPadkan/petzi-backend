import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ClinicPanelModule } from '../clinic-panel/clinic-panel.module.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { PetsModule } from '../pets/pets.module.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { User } from '../users/entities/user.entity.js';
import { UsersModule } from '../users/users.module.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetsModule } from '../vets/vets.module.js';
import { VetPatientRecord } from './entities/vet-patient-record.entity.js';
import { VetPatient } from './entities/vet-patient.entity.js';
import { VetAnalyticsService } from './vet-analytics.service.js';
import {
  VetPatientsController,
  VetReservationsController,
} from './vet-care.controllers.js';
import { VetPanelGuard } from './vet-panel.guard.js';
import { VetPatientsService } from './vet-patients.service.js';
import { VetProfileService } from './vet-profile.service.js';
import { VetRegistrationService } from './vet-registration.service.js';
import { VetReservationsService } from './vet-reservations.service.js';
import {
  VetDashboardController,
  VetDocumentsController,
  VetProfileController,
  VetReportsController,
  VetReviewsController,
  VetServicesController,
  VetWorkingHoursController,
} from './vet-settings.controllers.js';
import {
  VetRegistrationController,
  VetTeamsController,
} from './vet-team.controllers.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VetPatient,
      VetPatientRecord,
      VetProfile,
      Reservation,
      Pet,
      User,
    ]),
    AuthModule,
    PetsModule,
    UsersModule,
    VetsModule,
    ReservationsModule,
    ClinicPanelModule,
  ],
  controllers: [
    VetDashboardController,
    VetReservationsController,
    VetPatientsController,
    VetServicesController,
    VetReviewsController,
    VetWorkingHoursController,
    VetReportsController,
    VetProfileController,
    VetDocumentsController,
    VetTeamsController,
    VetRegistrationController,
  ],
  providers: [
    VetPanelGuard,
    VetAnalyticsService,
    VetReservationsService,
    VetPatientsService,
    VetProfileService,
    VetRegistrationService,
  ],
})
export class VetPanelModule {}
