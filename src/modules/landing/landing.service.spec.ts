import { combineRatings } from './landing.service.js';

describe('combineRatings', () => {
  it('returns null without reviews', () => {
    expect(combineRatings([{ sum: 0, count: 0 }])).toBeNull();
  });

  it('weights by review count and rounds to one decimal', () => {
    expect(
      combineRatings([
        { sum: 9, count: 2 },
        { sum: 10, count: 2 },
      ]),
    ).toBe(4.8);
  });
});
