import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClinicReview } from '../clinics/entities/clinic-review.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { User } from '../users/entities/user.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import { LandingController } from './landing.controller.js';
import { LandingService } from './landing.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Pet,
      VetProfile,
      Clinic,
      VetReview,
      ClinicReview,
    ]),
  ],
  controllers: [LandingController],
  providers: [LandingService],
})
export class LandingModule {}
