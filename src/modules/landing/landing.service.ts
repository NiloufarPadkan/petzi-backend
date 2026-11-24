import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { ClinicReview } from '../clinics/entities/clinic-review.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { User } from '../users/entities/user.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';

export interface LandingStats {
  petOwners: number;
  pets: number;
  providers: number;
  /** Average of approved vet and clinic review ratings, or null without reviews. */
  averageRating: number | null;
}

/** Weighted average over per-source { sum, count } pairs; null when empty. */
export function combineRatings(
  sources: { sum: number; count: number }[],
): number | null {
  const count = sources.reduce((n, s) => n + s.count, 0);
  if (count === 0) return null;
  const sum = sources.reduce((n, s) => n + s.sum, 0);
  return Math.round((sum / count) * 10) / 10;
}

@Injectable()
export class LandingService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Pet) private readonly pets: Repository<Pet>,
    @InjectRepository(VetProfile) private readonly vets: Repository<VetProfile>,
    @InjectRepository(Clinic) private readonly clinics: Repository<Clinic>,
    @InjectRepository(VetReview)
    private readonly vetReviews: Repository<VetReview>,
    @InjectRepository(ClinicReview)
    private readonly clinicReviews: Repository<ClinicReview>,
  ) {}

  async stats(): Promise<LandingStats> {
    const approved = { status: ApprovalStatus.APPROVED };
    const [petOwners, pets, vets, clinics, vetAgg, clinicAgg] =
      await Promise.all([
        this.users.count({ where: { role: UserRole.USER } }),
        this.pets.count(),
        this.vets.count({
          where: { verificationStatus: ApprovalStatus.APPROVED },
        }),
        this.clinics.count(),
        this.vetReviews
          .createQueryBuilder('r')
          .select('COALESCE(SUM(r.rating), 0)', 'sum')
          .addSelect('COUNT(*)', 'count')
          .where('r.status = :s', { s: approved.status })
          .getRawOne<{ sum: string; count: string }>(),
        this.clinicReviews
          .createQueryBuilder('r')
          .select('COALESCE(SUM(r.rating), 0)', 'sum')
          .addSelect('COUNT(*)', 'count')
          .where('r.status = :s', { s: approved.status })
          .getRawOne<{ sum: string; count: string }>(),
      ]);
    return {
      petOwners,
      pets,
      providers: vets + clinics,
      averageRating: combineRatings(
        [vetAgg, clinicAgg].map((a) => ({
          sum: Number(a?.sum ?? 0),
          count: Number(a?.count ?? 0),
        })),
      ),
    };
  }
}
