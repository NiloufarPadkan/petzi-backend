import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Pet } from './pet.entity.js';

@Entity('pet_vaccines')
@Index(['petId'])
@Index(['nextDueDate'], { where: '"nextDueDate" IS NOT NULL' })
export class PetVaccine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  petId: string;

  @ManyToOne(() => Pet, (pet) => pet.vaccines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'petId' })
  pet: Relation<Pet>;

  @Column()
  vaccineName: string;

  @Column({ type: 'date' })
  vaccineDate: string;

  /** When the next dose is due; drives reminders. */
  @Column({ type: 'date', nullable: true })
  nextDueDate: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  type: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  batchNumber: string | null;

  @Column({ type: 'uuid', nullable: true })
  vetId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'vetId',
    foreignKeyConstraintName: 'FK_pet_vaccines_vetId',
  })
  vet: Relation<User | null>;

  /** Where it was given, as free text. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  place: string | null;

  /** Only `done` doses count as given; see `VaccineRecordStatus`. */
  @Column({ type: 'varchar', length: 20, default: 'done' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;
}
