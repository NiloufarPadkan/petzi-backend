import { vi } from 'vitest';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import { VetReviewsService } from './vet-reviews.service.js';

describe('VetReviewsService summary', () => {
  function setup(rows: { rating: number; count: string }[]) {
    const qb = {
      select: vi.fn(() => qb),
      addSelect: vi.fn(() => qb),
      where: vi.fn(() => qb),
      groupBy: vi.fn(() => qb),
      getRawMany: vi.fn().mockResolvedValue(rows),
    };
    const reviews = { createQueryBuilder: vi.fn(() => qb) };
    const vets = {
      findOne: vi.fn().mockResolvedValue({
        rating: { average: 4.7 },
        stats: {
          approvedReviews: 5,
          satisfactionPercent: 80,
          pendingReviews: 2,
        },
      }),
    };
    const service = new VetReviewsService(reviews as never, vets as never);
    return { service, reviews, qb };
  }

  it('counts approved reviews per star in one grouped query', async () => {
    const { service, qb } = setup([
      { rating: 5, count: '3' },
      { rating: 4, count: '1' },
      { rating: 2, count: '1' },
    ]);

    const summary = await service.getSummary('vet-1');

    expect(summary.ratingCounts).toEqual({
      '1': 0,
      '2': 1,
      '3': 0,
      '4': 1,
      '5': 3,
    });
    expect(Object.values(summary.ratingCounts).reduce((a, b) => a + b, 0)).toBe(
      summary.totalReviews,
    );
    expect(qb.where).toHaveBeenCalledWith(
      'r.vetId = :vetId AND r.status = :status',
      { vetId: 'vet-1', status: ApprovalStatus.APPROVED },
    );
    expect(qb.groupBy).toHaveBeenCalledWith('r.rating');
  });

  it('returns zeros for every star when there are no approved reviews', async () => {
    const { service } = setup([]);
    const summary = await service.getSummary('vet-1');

    expect(summary.ratingCounts).toEqual({
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0,
    });
  });
});
