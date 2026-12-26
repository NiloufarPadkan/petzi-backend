import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import {
  AdminPetshopsController,
  AdminSheltersController,
} from './admin-organizations.controller.js';
import { Organization } from './entities/organization.entity.js';
import { OrganizationReview } from './entities/organization-review.entity.js';
import { OrganizationReviewsService } from './organization-reviews.service.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Organization, OrganizationReview]),
    UsersModule,
  ],
  controllers: [AdminPetshopsController, AdminSheltersController],
  providers: [OrganizationsService, OrganizationReviewsService],
})
export class OrganizationsModule {}
