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
import { Pet } from './pet.entity.js';

@Entity('pet_vaccines')
@Index(['petId'])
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

  @CreateDateColumn()
  createdAt: Date;
}
