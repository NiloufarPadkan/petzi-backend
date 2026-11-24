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
import { Clinic } from '../../clinics/entities/clinic.entity.js';
import { User } from '../../users/entities/user.entity.js';

export enum JoinRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  DECLINED = 'declined',
  CANCELLED = 'cancelled',
}

export enum JoinRequestOrigin {
  /** The vet entered the clinic's invite code and waits for the manager. */
  VET = 'vet',
  /** The clinic invited an existing vet and waits for the vet. */
  CLINIC = 'clinic',
}

/** A vet asking to join a clinic team, or a clinic inviting a vet. */
@Entity('clinic_join_requests')
@Index(['clinicId', 'status'])
@Index(['vetId', 'status'])
export class ClinicJoinRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  clinicId: string;

  @ManyToOne(() => Clinic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'clinicId' })
  clinic: Clinic;

  @Column()
  vetId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vetId' })
  vet: User;

  @Column({
    type: 'enum',
    enum: JoinRequestOrigin,
    enumName: 'clinic_join_requests_origin_enum',
  })
  origin: JoinRequestOrigin;

  @Column({
    type: 'enum',
    enum: JoinRequestStatus,
    enumName: 'clinic_join_requests_status_enum',
    default: JoinRequestStatus.PENDING,
  })
  status: JoinRequestStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  message: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
