import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Pet } from '../../pets/entities/pet.entity.js';
import { User } from '../../users/entities/user.entity.js';

/**
 * A pet on an individual vet's patient list. Kept apart from `clinic_patients`
 * so a vet's own patients and notes never show up in a clinic's list (and the
 * other way round). Pets with a reservation for the vet are patients too.
 */
@Entity('vet_patients')
@Index(['vetId', 'petId'], { unique: true })
export class VetPatient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  vetId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vetId' })
  vet: User;

  @Column()
  petId: string;

  @ManyToOne(() => Pet, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'petId' })
  pet: Pet;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  firstVisitAt: Date;

  /** "یادداشت‌های پزشکی" shown on the patient screen. */
  @Column({ type: 'text', nullable: true })
  medicalNotes: string | null;

  /** Hidden from the patient list when set. */
  @Column({ type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
