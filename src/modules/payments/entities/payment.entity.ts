import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
} from '../../../common/enums/admin-panel.enums.js';
import { PremiumPlan } from '../../plans/entities/premium-plan.entity.js';
import { Reservation } from '../../reservations/entities/reservation.entity.js';
import { User } from '../../users/entities/user.entity.js';

export interface PaymentTimelineEntry {
  at: string;
  message: string;
}

@Entity('payments')
@Index(['userId'])
@Index(['reservationId'])
@Index(['planId'])
@Index(['status', 'createdAt'])
@Check(
  'CHK_payments_refund',
  '"refundedAmount" >= 0 AND "refundedAmount" <= "finalAmount"',
)
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int', update: false })
  @Generated('increment')
  number: number;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User | null>;

  @Column({ type: 'uuid', nullable: true })
  reservationId: string | null;

  @ManyToOne(() => Reservation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reservationId' })
  reservation: Relation<Reservation | null>;

  @Column({ type: 'uuid', nullable: true })
  @ForeignKey(() => PremiumPlan, { onDelete: 'SET NULL' })
  planId: string | null;

  /** Subscription length bought by this payment. */
  @Column({ type: 'int', nullable: true })
  planMonths: number | null;

  @Column({
    type: 'enum',
    enum: PaymentPurpose,
    default: PaymentPurpose.RESERVATION,
  })
  purpose: PaymentPurpose;

  /** All amounts are in Toman. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'int', default: 0 })
  discount: number;

  @Column({ type: 'int', default: 0 })
  gatewayFee: number;

  /** amount - discount + gatewayFee */
  @Column({ type: 'int' })
  finalAmount: number;

  @Column({ type: 'enum', enum: PaymentMethod, default: PaymentMethod.ONLINE })
  method: PaymentMethod;

  @Column({ type: 'varchar', length: 50, nullable: true })
  gateway: string | null;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gatewayReference: string | null;

  /** Retrieval reference number. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  rrn: string | null;

  @Column({ default: false })
  isSettled: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'int', default: 0 })
  refundedAmount: number;

  @Column({ type: 'timestamptz', nullable: true })
  refundedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  refundReason: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: PaymentTimelineEntry[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
