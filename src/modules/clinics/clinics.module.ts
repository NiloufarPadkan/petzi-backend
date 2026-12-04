import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { AdminClinicImagesController } from './admin-clinic-images.controller.js';
import { AdminClinicReviewsController } from './admin-clinic-reviews.controller.js';
import { AdminClinicServicesController } from './admin-clinic-services.controller.js';
import { AdminClinicWorkingHoursController } from './admin-clinic-working-hours.controller.js';
import { AdminClinicsController } from './admin-clinics.controller.js';
import { ClinicImagesService } from './clinic-images.service.js';
import { ClinicReviewsService } from './clinic-reviews.service.js';
import { ClinicServicesService } from './clinic-services.service.js';
import { ClinicWorkingHoursService } from './clinic-working-hours.service.js';
import { ClinicsService } from './clinics.service.js';
import { ClinicImage } from './entities/clinic-image.entity.js';
import { ClinicLog } from './entities/clinic-log.entity.js';
import { ClinicReview } from './entities/clinic-review.entity.js';
import { ClinicServiceItem } from './entities/clinic-service-item.entity.js';
import { ClinicWorkingHour } from './entities/clinic-working-hour.entity.js';
import { Clinic } from './entities/clinic.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Clinic,
      ClinicServiceItem,
      ClinicWorkingHour,
      ClinicImage,
      ClinicReview,
      ClinicLog,
      VetProfile,
    ]),
    UsersModule,
  ],
  controllers: [
    AdminClinicsController,
    AdminClinicServicesController,
    AdminClinicWorkingHoursController,
    AdminClinicImagesController,
    AdminClinicReviewsController,
  ],
  providers: [
    ClinicsService,
    ClinicServicesService,
    ClinicWorkingHoursService,
    ClinicImagesService,
    ClinicReviewsService,
  ],
  exports: [ClinicsService, ClinicServicesService, ClinicWorkingHoursService],
})
export class ClinicsModule {}
