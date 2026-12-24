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
import { Pet } from './pet.entity.js';

/** One picture in a pet's gallery (the profile photo is `Pet.photoUrl`). */
@Entity('pet_images')
@Index('IDX_pet_images_petId', ['petId'])
export class PetImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  petId: string;

  @ManyToOne(() => Pet, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'petId',
    foreignKeyConstraintName: 'FK_pet_images_petId',
  })
  pet: Relation<Pet>;

  @Column({ type: 'varchar' })
  url: string;

  @CreateDateColumn()
  createdAt: Date;
}
