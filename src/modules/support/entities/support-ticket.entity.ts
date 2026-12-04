import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import {
  TicketPriority,
  TicketStatus,
} from '../../../common/enums/admin-panel.enums.js';
import { User } from '../../users/entities/user.entity.js';

export interface TicketAttachment {
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

@Entity('support_tickets')
@Index(['status'])
@Index(['creatorId'])
export class SupportTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int', update: false })
  @Generated('increment')
  number: number;

  @Column({ type: 'uuid', nullable: true })
  creatorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'creatorId' })
  creator: Relation<User | null>;

  @Column({ length: 200 })
  subject: string;

  @Column({ type: 'varchar', length: 100, default: 'general' })
  category: string;

  @Column({ type: 'text' })
  description: string;

  /** Which part of the app the problem is about (e.g. "reservations"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  relatedSection: string | null;

  /** When the problem happened, as reported by the user. */
  @Column({ type: 'timestamptz', nullable: true })
  occurredAt: Date | null;

  @Column({
    type: 'enum',
    enum: TicketPriority,
    default: TicketPriority.NORMAL,
  })
  priority: TicketPriority;

  @Column({ type: 'enum', enum: TicketStatus, default: TicketStatus.OPEN })
  status: TicketStatus;

  /** Screenshots or photos the reporter added (images only). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  attachments: TicketAttachment[];

  @Column({ type: 'text', nullable: true })
  adminResponse: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
