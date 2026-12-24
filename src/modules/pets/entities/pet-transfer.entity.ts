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
import { User } from '../../users/entities/user.entity.js';
import { Pet } from './pet.entity.js';

/** Audit log of ownership transfers; rows outlive the pet and the accounts. */
@Entity('pet_transfers')
@Index('IDX_pet_transfers_petId', ['petId'])
export class PetTransfer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  petId: string | null;

  @ManyToOne(() => Pet, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'petId',
    foreignKeyConstraintName: 'FK_pet_transfers_petId',
  })
  pet: Relation<Pet | null>;

  @Column({ type: 'uuid', nullable: true })
  fromOwnerId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'fromOwnerId',
    foreignKeyConstraintName: 'FK_pet_transfers_fromOwnerId',
  })
  fromOwner: Relation<User | null>;

  @Column({ type: 'uuid', nullable: true })
  toOwnerId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'toOwnerId',
    foreignKeyConstraintName: 'FK_pet_transfers_toOwnerId',
  })
  toOwner: Relation<User | null>;

  @Column({ type: 'uuid', nullable: true })
  adminId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'adminId',
    foreignKeyConstraintName: 'FK_pet_transfers_adminId',
  })
  admin: Relation<User | null>;

  @Column({ type: 'varchar', length: 20 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
