import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ClinicsModule } from '../clinics/clinics.module.js';
import { OtpModule } from '../otp/otp.module.js';
import { SmsModule } from '../sms/sms.module.js';
import { ClinicMemberConsentService } from './clinic-member-consent.service.js';
import { ClinicServiceItem } from '../clinics/entities/clinic-service-item.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { PetsModule } from '../pets/pets.module.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { User } from '../users/entities/user.entity.js';
import { UsersModule } from '../users/users.module.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import {
  ClinicPatientsController,
  ClinicReservationsController,
} from './care.controllers.js';
import { ClinicAnalyticsService } from './clinic-analytics.service.js';
import { ClinicPanelGuard } from './clinic-panel.guard.js';
import { ClinicPatientsService } from './clinic-patients.service.js';
import { ClinicProfileService } from './clinic-profile.service.js';
import { ClinicRegistrationService } from './clinic-registration.service.js';
import { ClinicReservationsService } from './clinic-reservations.service.js';
import { ClinicTeamService } from './clinic-team.service.js';
import { ClinicMember } from './entities/clinic-member.entity.js';
import { ClinicPatient } from './entities/clinic-patient.entity.js';
import { ClinicRole } from './entities/clinic-role.entity.js';
import { PatientRecord } from './entities/patient-record.entity.js';
import { ClinicJoinService } from './clinic-join.service.js';
import { ClinicJoinRequest } from './entities/clinic-join-request.entity.js';
import {
  ClinicInviteCodeController,
  ClinicJoinRequestsController,
} from './join.controllers.js';
import {
  ClinicDashboardController,
  ClinicRegistrationController,
  ClinicReportsController,
} from './insights.controllers.js';
import {
  ClinicProfileController,
  ClinicServicesController,
  ClinicWorkingHoursController,
} from './settings.controllers.js';
import {
  ClinicRolesController,
  ClinicTeamController,
} from './team.controllers.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ClinicMember,
      ClinicJoinRequest,
      ClinicRole,
      ClinicPatient,
      PatientRecord,
      Clinic,
      ClinicServiceItem,
      Reservation,
      Pet,
      User,
      VetProfile,
    ]),
    AuthModule,
    ClinicsModule,
    PetsModule,
    ReservationsModule,
    UsersModule,
    OtpModule,
    SmsModule,
  ],
  controllers: [
    ClinicDashboardController,
    ClinicReservationsController,
    ClinicPatientsController,
    ClinicTeamController,
    ClinicRolesController,
    ClinicInviteCodeController,
    ClinicJoinRequestsController,
    ClinicProfileController,
    ClinicServicesController,
    ClinicWorkingHoursController,
    ClinicReportsController,
    ClinicRegistrationController,
  ],
  providers: [
    ClinicPanelGuard,
    ClinicTeamService,
    ClinicMemberConsentService,
    ClinicReservationsService,
    ClinicPatientsService,
    ClinicProfileService,
    ClinicAnalyticsService,
    ClinicRegistrationService,
    ClinicJoinService,
  ],
  exports: [ClinicJoinService, ClinicTeamService],
})
export class ClinicPanelModule {}
