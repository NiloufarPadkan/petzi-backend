import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { PetType } from '../../../common/enums/pet-type.enum.js';
import { PetGender } from '../../../common/enums/pet-gender.enum.js';
import { ApproximateAge } from '../../../common/enums/approximate-age.enum.js';
import { HealthStatus } from '../../../common/enums/health-status.enum.js';
import { VaccinationStatus } from '../../../common/enums/vaccination-status.enum.js';
import { FoodType } from '../../../common/enums/food-type.enum.js';
import { MealsPerDay } from '../../../common/enums/meals-per-day.enum.js';
import { PetStatus } from '../../../common/enums/pet-status.enum.js';
import { User } from '../../users/entities/user.entity.js';
import { PetVaccine } from './pet-vaccine.entity.js';
import { PetDocument } from './pet-document.entity.js';

@Entity('pets')
@Index(['ownerId', 'status'])
export class Pet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner: Relation<User>;

  @Column({ type: 'enum', enum: PetStatus, default: PetStatus.DRAFT })
  status: PetStatus;

  @Column({ nullable: true })
  name: string;

  @Column({ type: 'enum', enum: PetType, nullable: true })
  type: PetType;

  @Column({ nullable: true })
  breed: string;

  @Column({ type: 'enum', enum: PetGender, nullable: true })
  gender: PetGender;

  @Column({ type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ type: 'enum', enum: ApproximateAge, nullable: true })
  approximateAge: ApproximateAge | null;

  @Column({ nullable: true })
  color: string;

  @Column({ type: 'text', nullable: true })
  appearanceFeatures: string;

  @Column({ type: 'float', nullable: true })
  weight: number | null;

  @Column({ type: 'float', nullable: true })
  height: number | null;

  @Column({ type: 'enum', enum: HealthStatus, nullable: true })
  healthStatus: HealthStatus;

  @Column({ type: 'text', nullable: true, default: 'None' })
  underlyingDiseases: string;

  @Column({ type: 'text', nullable: true, default: 'None' })
  allergies: string;

  @Column({ type: 'text', nullable: true, default: 'None' })
  medications: string;

  @Column({ type: 'text', nullable: true })
  healthNotes: string;

  @Column({ type: 'enum', enum: VaccinationStatus, nullable: true })
  vaccinationStatus: VaccinationStatus;

  @Column({ type: 'date', nullable: true })
  lastDewormingDate: string;

  @Column({ nullable: true })
  dewormingType: string;

  @Column({ type: 'enum', enum: FoodType, nullable: true })
  foodType: FoodType;

  @Column({ nullable: true })
  foodBrand: string;

  @Column({ type: 'enum', enum: MealsPerDay, nullable: true })
  mealsPerDay: MealsPerDay;

  @Column({ type: 'text', nullable: true, default: 'None' })
  foodSensitivities: string;

  @Column({ type: 'text', nullable: true, default: 'None' })
  surgeries: string;

  @Column({ type: 'text', nullable: true, default: 'None' })
  previousDiseases: string;

  @Column({ type: 'text', nullable: true, default: 'None' })
  hospitalizations: string;

  @Column({ type: 'text', nullable: true })
  additionalNotes: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  microchipNumber: string | null;

  @Column({ type: 'varchar', nullable: true })
  photoUrl: string | null;

  /** `null` means nobody has said yet. */
  @Column({ type: 'boolean', nullable: true })
  isNeutered: boolean | null;

  @OneToMany(() => PetVaccine, (vaccine) => vaccine.pet, { cascade: true })
  vaccines: Relation<PetVaccine[]>;

  @OneToMany(() => PetDocument, (document) => document.pet, { cascade: true })
  documents: Relation<PetDocument[]>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
