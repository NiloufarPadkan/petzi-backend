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
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import type { ReportStatus, ReportType } from '../report.constants.js';

/** A generated report and its Excel file. */
@Entity('admin_reports')
@Index(['createdAt'])
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 30 })
  type: ReportType;

  @Column({ type: 'varchar', length: 20 })
  status: ReportStatus;

  /** First and last Tehran calendar day covered. */
  @Column({ type: 'date' })
  dateFrom: string;

  @Column({ type: 'date' })
  dateTo: string;

  @Column({ type: 'int', nullable: true })
  recordCount: number | null;

  /** Bytes. */
  @Column({ type: 'int', nullable: true })
  fileSize: number | null;

  /** Kept in the database so it is never served without the admin guard. */
  @Column({ type: 'bytea', nullable: true, select: false })
  file: Buffer | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdById' })
  createdBy: Relation<User | null>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
