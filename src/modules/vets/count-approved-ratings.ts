import { ObjectLiteral, Repository } from 'typeorm';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import { VetReviewRatingCountsDto } from './dto/vet-review.dto.js';

/** Approved reviews of one target, per star rating, in one grouped query. */
export async function countApprovedRatings<T extends ObjectLiteral>(
  reviews: Repository<T>,
  target: 'vetId' | 'clinicId' | 'organizationId',
  targetId: string,
): Promise<VetReviewRatingCountsDto> {
  const rows = await reviews
    .createQueryBuilder('r')
    .select('r.rating', 'rating')
    .addSelect('COUNT(*)', 'count')
    .where(`r.${target} = :${target} AND r.status = :status`, {
      [target]: targetId,
      status: ApprovalStatus.APPROVED,
    })
    .groupBy('r.rating')
    .getRawMany<{ rating: number; count: string }>();
  const counts = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  for (const row of rows) {
    counts[String(row.rating) as keyof typeof counts] = Number(row.count);
  }
  return counts;
}
