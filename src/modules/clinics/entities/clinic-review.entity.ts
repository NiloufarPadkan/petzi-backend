import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { ApprovalStatus } from '../../../common/enums/approval-status.enum.js';
import { Reservation } from '../../reservations/entities/reservation.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { Clinic } from './clinic.entity.js';

@Entity('clinic_reviews')
@Index(['clinicId', 'status'])
export class ClinicReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  clinicId: string;

  @ManyToOne(() => Clinic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'clinicId' })
  clinic: Relation<Clinic>;

  @Column({ type: 'uuid', nullable: true })
  authorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'authorId' })
  author: Relation<User | null>;

  /** The completed reservation this review is about (one review each). */
  @Column({ type: 'uuid', nullable: true, unique: true })
  @ForeignKey(() => Reservation, { onDelete: 'SET NULL' })
  reservationId: string | null;

  @Column({ type: 'smallint' })
  rating: number;

  @Column({ type: 'text' })
  comment: string;

  @Column({ type: 'text', nullable: true })
  reply: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  repliedAt: Date | null;

  @Column({
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
  })
  status: ApprovalStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
