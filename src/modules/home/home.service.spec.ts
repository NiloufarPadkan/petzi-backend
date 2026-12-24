import { vi } from 'vitest';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { HomeService } from './home.service.js';

describe('HomeService needs-attention', () => {
  it('asks only for pending reservations this owner made', async () => {
    const find = vi.fn().mockResolvedValue([]);
    const none = vi.fn().mockResolvedValue([]);
    const vaccines = {
      createQueryBuilder: () => {
        const qb: Record<string, unknown> = { getMany: none };
        for (const step of ['where', 'andWhere', 'orderBy', 'limit']) {
          qb[step] = () => qb;
        }
        return qb;
      },
    };
    const service = new HomeService(
      {} as never,
      vaccines as never,
      { find: none } as never,
      {} as never,
      { find } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    // A transferred pet: the old owner's pending booking still points at it.
    await service['needsAttention']('new-owner', [
      { id: 'pet-1', name: 'میلو' } as never,
    ]);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          ownerId: 'new-owner',
          status: ReservationStatus.PENDING,
        }),
      }),
    );
  });
});
