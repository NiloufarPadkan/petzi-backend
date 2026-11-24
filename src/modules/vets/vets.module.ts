import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClinicsModule } from '../clinics/clinics.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminVetDocumentsController } from './admin-vet-documents.controller.js';
import { AdminVetReviewsController } from './admin-vet-reviews.controller.js';
import { AdminVetServicesController } from './admin-vet-services.controller.js';
import { AdminVetWorkingHoursController } from './admin-vet-working-hours.controller.js';
import { AdminVetsController } from './admin-vets.controller.js';
import { VetClinicService } from './entities/vet-clinic-service.entity.js';
import { VetDocument } from './entities/vet-document.entity.js';
import { VetProfile } from './entities/vet-profile.entity.js';
import { VetReview } from './entities/vet-review.entity.js';
import { VetStatusLog } from './entities/vet-status-log.entity.js';
import { VetWorkingHour } from './entities/vet-working-hour.entity.js';
import { VetClinicServicesService } from './vet-clinic-services.service.js';
import { VetDocumentsService } from './vet-documents.service.js';
import { VetReviewsService } from './vet-reviews.service.js';
import { VetWorkingHoursService } from './vet-working-hours.service.js';
import { VetsService } from './vets.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VetProfile,
      VetDocument,
      VetClinicService,
      VetWorkingHour,
      VetReview,
      VetStatusLog,
    ]),
    UsersModule,
    ClinicsModule,
  ],
  controllers: [
    AdminVetsController,
    AdminVetDocumentsController,
    AdminVetServicesController,
    AdminVetWorkingHoursController,
    AdminVetReviewsController,
  ],
  providers: [
    VetsService,
    VetDocumentsService,
    VetClinicServicesService,
    VetWorkingHoursService,
    VetReviewsService,
  ],
  exports: [
    VetsService,
    VetDocumentsService,
    VetClinicServicesService,
    VetWorkingHoursService,
    VetReviewsService,
  ],
})
export class VetsModule {}
