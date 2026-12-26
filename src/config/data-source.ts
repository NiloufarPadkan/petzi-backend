import 'reflect-metadata';
import 'dotenv/config';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { User } from '../modules/users/entities/user.entity.js';
import { Otp } from '../modules/otp/entities/otp.entity.js';
import { Pet } from '../modules/pets/entities/pet.entity.js';
import { PetVaccine } from '../modules/pets/entities/pet-vaccine.entity.js';
import { PetDocument } from '../modules/pets/entities/pet-document.entity.js';
import { PetImage } from '../modules/pets/entities/pet-image.entity.js';
import { PetTransfer } from '../modules/pets/entities/pet-transfer.entity.js';
import { Address } from '../modules/addresses/entities/address.entity.js';
import { Subscription } from '../modules/subscriptions/entities/subscription.entity.js';
import { UserNote } from '../modules/users/entities/user-note.entity.js';
import { VetProfile } from '../modules/vets/entities/vet-profile.entity.js';
import { VetDocument } from '../modules/vets/entities/vet-document.entity.js';
import { VetClinicService } from '../modules/vets/entities/vet-clinic-service.entity.js';
import { VetWorkingHour } from '../modules/vets/entities/vet-working-hour.entity.js';
import { VetReview } from '../modules/vets/entities/vet-review.entity.js';
import { VetStatusLog } from '../modules/vets/entities/vet-status-log.entity.js';
import { Clinic } from '../modules/clinics/entities/clinic.entity.js';
import { ClinicServiceItem } from '../modules/clinics/entities/clinic-service-item.entity.js';
import { ClinicWorkingHour } from '../modules/clinics/entities/clinic-working-hour.entity.js';
import { ClinicImage } from '../modules/clinics/entities/clinic-image.entity.js';
import { ClinicReview } from '../modules/clinics/entities/clinic-review.entity.js';
import { ClinicLog } from '../modules/clinics/entities/clinic-log.entity.js';
import { OneTimeToken } from '../modules/auth/entities/one-time-token.entity.js';
import { PremiumPlan } from '../modules/plans/entities/premium-plan.entity.js';
import { SystemSetting } from '../modules/settings/entities/system-setting.entity.js';
import { SupportTicket } from '../modules/support/entities/support-ticket.entity.js';
import { FaqItem } from '../modules/support/entities/faq-item.entity.js';
import { Conversation } from '../modules/messages/entities/conversation.entity.js';
import { ChatMessage } from '../modules/messages/entities/chat-message.entity.js';
import { Reservation } from '../modules/reservations/entities/reservation.entity.js';
import { ReservationNote } from '../modules/reservations/entities/reservation-note.entity.js';
import { ReservationEvent } from '../modules/reservations/entities/reservation-event.entity.js';
import { Payment } from '../modules/payments/entities/payment.entity.js';
import { Report } from '../modules/reports/entities/report.entity.js';
import { Organization } from '../modules/organizations/entities/organization.entity.js';
import { OrganizationReview } from '../modules/organizations/entities/organization-review.entity.js';
import { ClinicRole } from '../modules/clinic-panel/entities/clinic-role.entity.js';
import { ClinicMember } from '../modules/clinic-panel/entities/clinic-member.entity.js';
import { ClinicPatient } from '../modules/clinic-panel/entities/clinic-patient.entity.js';
import { PatientRecord } from '../modules/clinic-panel/entities/patient-record.entity.js';
import { FavoriteProvider } from '../modules/providers/entities/favorite.entity.js';
import { ClinicJoinRequest } from '../modules/clinic-panel/entities/clinic-join-request.entity.js';
import { VetPatient } from '../modules/vet-panel/entities/vet-patient.entity.js';
import { VetPatientRecord } from '../modules/vet-panel/entities/vet-patient-record.entity.js';
import {
  PetWeight,
  PetEvent,
  PetMedication,
  PetSurgery,
} from '../modules/pet-health/entities/pet-health.entities.js';
import {
  Notification,
  DeviceToken,
} from '../modules/notifications/entities/notification.entities.js';

const migrationsExtension = import.meta.filename.endsWith('.ts') ? 'ts' : 'js';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_DATABASE ?? 'petzi',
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
  migrations: [
    join(import.meta.dirname, '..', 'migrations', `*.${migrationsExtension}`),
  ],
  synchronize: false,
});
