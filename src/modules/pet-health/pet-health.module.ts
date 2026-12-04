import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PetDocument } from '../pets/entities/pet-document.entity.js';
import { PetVaccine } from '../pets/entities/pet-vaccine.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import {
  PetEvent,
  PetMedication,
  PetSurgery,
  PetWeight,
} from './entities/pet-health.entities.js';
import { PetHealthController } from './pet-health.controller.js';
import { PetHealthService } from './pet-health.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Pet,
      PetVaccine,
      PetDocument,
      PetWeight,
      PetEvent,
      PetMedication,
      PetSurgery,
      Reservation,
    ]),
  ],
  controllers: [PetHealthController],
  providers: [PetHealthService],
  exports: [PetHealthService],
})
export class PetHealthModule {}
