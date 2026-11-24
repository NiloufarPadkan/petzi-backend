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
import { VetProfile } from './vet-profile.entity.js';

@Entity('vet_services')
@Index(['vetId'])
export class VetClinicService {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  vetId: string;

  @ManyToOne(() => VetProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vetId' })
  vet: Relation<VetProfile>;

  @Column({ length: 150 })
  name: string;

  @Column({ length: 100 })
  category: string;

  /** Base price in tomans. */
  @Column({ type: 'int' })
  basePrice: number;

  @Column({ type: 'int' })
  durationMinutes: number;

  /** Icon key picked in the vet app's service form. */
  @Column({ type: 'varchar', length: 50, nullable: true })
  icon: string | null;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
