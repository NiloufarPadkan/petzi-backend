import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import configuration from './config/configuration.js';
import { validateEnvironment } from './config/environment.validation.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { PetsModule } from './modules/pets/pets.module.js';
import { AddressesModule } from './modules/addresses/addresses.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { User } from './modules/users/entities/user.entity.js';
import { Otp } from './modules/otp/entities/otp.entity.js';
import { Pet } from './modules/pets/entities/pet.entity.js';
import { PetVaccine } from './modules/pets/entities/pet-vaccine.entity.js';
import { PetDocument } from './modules/pets/entities/pet-document.entity.js';
import { PetImage } from './modules/pets/entities/pet-image.entity.js';
import { PetTransfer } from './modules/pets/entities/pet-transfer.entity.js';
import { Address } from './modules/addresses/entities/address.entity.js';
import { Subscription } from './modules/subscriptions/entities/subscription.entity.js';
import { UserNote } from './modules/users/entities/user-note.entity.js';
import { VetsModule } from './modules/vets/vets.module.js';
import { ClinicsModule } from './modules/clinics/clinics.module.js';
import { Clinic } from './modules/clinics/entities/clinic.entity.js';
import { ClinicServiceItem } from './modules/clinics/entities/clinic-service-item.entity.js';
import { ClinicWorkingHour } from './modules/clinics/entities/clinic-working-hour.entity.js';
import { ClinicImage } from './modules/clinics/entities/clinic-image.entity.js';
import { ClinicReview } from './modules/clinics/entities/clinic-review.entity.js';
import { ClinicLog } from './modules/clinics/entities/clinic-log.entity.js';
import { VetProfile } from './modules/vets/entities/vet-profile.entity.js';
import { VetDocument } from './modules/vets/entities/vet-document.entity.js';
import { VetClinicService } from './modules/vets/entities/vet-clinic-service.entity.js';
import { VetWorkingHour } from './modules/vets/entities/vet-working-hour.entity.js';
import { VetReview } from './modules/vets/entities/vet-review.entity.js';
import { VetStatusLog } from './modules/vets/entities/vet-status-log.entity.js';
import { OneTimeToken } from './modules/auth/entities/one-time-token.entity.js';
import { PremiumPlan } from './modules/plans/entities/premium-plan.entity.js';
import { SystemSetting } from './modules/settings/entities/system-setting.entity.js';
import { SupportTicket } from './modules/support/entities/support-ticket.entity.js';
import { FaqItem } from './modules/support/entities/faq-item.entity.js';
import { Conversation } from './modules/messages/entities/conversation.entity.js';
import { ChatMessage } from './modules/messages/entities/chat-message.entity.js';
import { Reservation } from './modules/reservations/entities/reservation.entity.js';
import { ReservationNote } from './modules/reservations/entities/reservation-note.entity.js';
import { ReservationEvent } from './modules/reservations/entities/reservation-event.entity.js';
import { Payment } from './modules/payments/entities/payment.entity.js';
import { Report } from './modules/reports/entities/report.entity.js';
import { Organization } from './modules/organizations/entities/organization.entity.js';
import { OrganizationReview } from './modules/organizations/entities/organization-review.entity.js';
import { ClinicRole } from './modules/clinic-panel/entities/clinic-role.entity.js';
import { ClinicMember } from './modules/clinic-panel/entities/clinic-member.entity.js';
import { ClinicPatient } from './modules/clinic-panel/entities/clinic-patient.entity.js';
import { PatientRecord } from './modules/clinic-panel/entities/patient-record.entity.js';
import { FavoriteProvider } from './modules/providers/entities/favorite.entity.js';
import { ClinicJoinRequest } from './modules/clinic-panel/entities/clinic-join-request.entity.js';
import { VetPatient } from './modules/vet-panel/entities/vet-patient.entity.js';
import { VetPatientRecord } from './modules/vet-panel/entities/vet-patient-record.entity.js';
import {
  PetWeight,
  PetEvent,
  PetMedication,
  PetSurgery,
} from './modules/pet-health/entities/pet-health.entities.js';
import {
  Notification,
  DeviceToken,
} from './modules/notifications/entities/notification.entities.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { PetHealthModule } from './modules/pet-health/pet-health.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PremiumModule } from './modules/premium/premium.module.js';
import { HomeModule } from './modules/home/home.module.js';
import { ClinicPanelModule } from './modules/clinic-panel/clinic-panel.module.js';
import { PlansModule } from './modules/plans/plans.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { BackupsModule } from './modules/backups/backups.module.js';
import { SupportModule } from './modules/support/support.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { ReservationsModule } from './modules/reservations/reservations.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { OrganizationsModule } from './modules/organizations/organizations.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { LandingModule } from './modules/landing/landing.module.js';
import { VetPanelModule } from './modules/vet-panel/vet-panel.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnvironment,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host'),
        port: configService.get<number>('database.port'),
        username: configService.get<string>('database.username'),
        password: configService.get<string>('database.password'),
        database: configService.get<string>('database.database'),
        entities: [
          User,
          Otp,
          Pet,
          PetVaccine,
          PetDocument,
          PetImage,
          PetTransfer,
          Address,
          Subscription,
          UserNote,
          VetProfile,
          VetDocument,
          VetClinicService,
          VetWorkingHour,
          VetReview,
          VetStatusLog,
          Clinic,
          ClinicServiceItem,
          ClinicWorkingHour,
          ClinicImage,
          ClinicReview,
          ClinicLog,
          OneTimeToken,
          PremiumPlan,
          SystemSetting,
          SupportTicket,
          FaqItem,
          Conversation,
          ChatMessage,
          Reservation,
          ReservationNote,
          ReservationEvent,
          Payment,
          Report,
          Organization,
          OrganizationReview,
          ClinicRole,
          ClinicMember,
          ClinicPatient,
          PatientRecord,
          ClinicJoinRequest,
          VetPatient,
          VetPatientRecord,
          FavoriteProvider,
          PetWeight,
          PetEvent,
          PetMedication,
          PetSurgery,
          Notification,
          DeviceToken,
        ],
        synchronize: configService.get<boolean>('database.synchronize'),
        logging: configService.get<string>('nodeEnv') === 'development',
      }),
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    AuthModule,
    PetsModule,
    AddressesModule,
    UsersModule,
    SubscriptionsModule,
    VetsModule,
    ClinicsModule,
    PlansModule,
    SettingsModule,
    BackupsModule,
    SupportModule,
    MessagesModule,
    ReservationsModule,
    PaymentsModule,
    ReportsModule,
    OrganizationsModule,
    DashboardModule,
    ClinicPanelModule,
    VetPanelModule,
    ProvidersModule,
    BookingsModule,
    PetHealthModule,
    NotificationsModule,
    PremiumModule,
    HomeModule,
    LandingModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
