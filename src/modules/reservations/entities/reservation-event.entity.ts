import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Reservation } from './reservation.entity.js';

/** Timeline entry shown under "reservation history". */
@Entity('reservation_events')
@Index(['reservationId', 'createdAt'])
export class ReservationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  reservationId: string;

  @ManyToOne(() => Reservation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reservationId' })
  reservation: Relation<Reservation>;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'text' })
  message: string;

  /** Why and how staff changed the time. Not part of the owner's history. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  actorId: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
