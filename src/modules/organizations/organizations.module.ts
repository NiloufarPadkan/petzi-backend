import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import {
  AdminPetshopsController,
  AdminSheltersController,
} from './admin-organizations.controller.js';
import { Organization } from './entities/organization.entity.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Organization]), UsersModule],
  controllers: [AdminPetshopsController, AdminSheltersController],
  providers: [OrganizationsService],
})
export class OrganizationsModule {}
