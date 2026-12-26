import {
  Entity,
  ForeignKey,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { SubscriptionPlan } from '../../../common/enums/subscription-plan.enum.js';
import { SubscriptionStatus } from '../../../common/enums/subscription-status.enum.js';
import { PremiumPlan } from '../../plans/entities/premium-plan.entity.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('subscriptions')
@Index(['userId'])
@Index(['planId'])
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  @Column({
    type: 'enum',
    enum: SubscriptionPlan,
    default: SubscriptionPlan.FREE,
  })
  plan: SubscriptionPlan;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.ACTIVE,
  })
  status: SubscriptionStatus;

  /** The admin-managed premium plan this subscription was bought under. */
  @Column({ type: 'uuid', nullable: true })
  @ForeignKey(() => PremiumPlan, { onDelete: 'SET NULL' })
  planId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  /** Set when the subscriber cancelled before the expiry date. */
  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
