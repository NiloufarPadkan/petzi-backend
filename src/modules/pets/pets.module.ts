import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { User } from '../users/entities/user.entity.js';
import { Pet } from './entities/pet.entity.js';
import { PetVaccine } from './entities/pet-vaccine.entity.js';
import { PetDocument } from './entities/pet-document.entity.js';
import { AdminPetsController } from './admin-pets.controller.js';
import { PetsController } from './pets.controller.js';
import { PetsService } from './pets.service.js';
import { AdminPetsListController } from './admin-pets-list.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Pet, PetVaccine, PetDocument, User, Reservation]),
  ],
  controllers: [PetsController, AdminPetsController, AdminPetsListController],
  providers: [PetsService],
  exports: [PetsService],
})
export class PetsModule {}
