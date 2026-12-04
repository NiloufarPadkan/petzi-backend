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
import { ClinicImageCategory } from '../../../common/enums/clinic-enums.js';
import { Clinic } from './clinic.entity.js';

@Entity('clinic_images')
@Index(['clinicId', 'category'])
export class ClinicImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  clinicId: string;

  @ManyToOne(() => Clinic, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'clinicId' })
  clinic: Relation<Clinic>;

  @Column({ length: 150 })
  title: string;

  @Column({ type: 'enum', enum: ClinicImageCategory })
  category: ClinicImageCategory;

  @Column()
  fileUrl: string;

  @CreateDateColumn()
  createdAt: Date;
}
