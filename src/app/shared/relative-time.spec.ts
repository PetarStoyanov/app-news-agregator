import { relativeTime } from './relative-time';

describe('relativeTime', () => {
  const now = new Date('2026-06-19T12:00:00.000Z');

  it('returns empty string for null or invalid input', () => {
    expect(relativeTime(null, now)).toBe('');
    expect(relativeTime('not-a-date', now)).toBe('');
  });

  it('formats a time a few hours in the past', () => {
    expect(relativeTime('2026-06-19T09:00:00.000Z', now)).toContain('hour');
  });

  it('formats a time days in the past', () => {
    expect(relativeTime('2026-06-16T12:00:00.000Z', now)).toContain('day');
  });
});
