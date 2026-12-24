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
import { Address } from '../addresses/entities/address.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { AdminPetFileController } from './admin-pet-file.controller.js';
import { AdminPetFileService } from './admin-pet-file.service.js';
import { PetImage } from './entities/pet-image.entity.js';
import { PetTransfer } from './entities/pet-transfer.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Pet,
      PetVaccine,
      PetDocument,
      PetImage,
      PetTransfer,
      User,
      Reservation,
      Address,
      Clinic,
    ]),
  ],
  controllers: [
    PetsController,
    AdminPetsController,
    // Before the file controller, so `admin/pets/export` is not read as an id.
    AdminPetsListController,
    AdminPetFileController,
  ],
  providers: [PetsService, AdminPetFileService],
  exports: [PetsService],
})
export class PetsModule {}
