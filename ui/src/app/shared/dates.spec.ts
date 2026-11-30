import { dateFromLabel, dateLabel } from './dates';

describe('dateLabel', () => {
  it('shows a full date day first', () => {
    expect(dateLabel('2026-11-29')).toBe('29.11.2026');
  });

  it('shows a partial date as far as it is known', () => {
    expect(dateLabel('2026-11')).toBe('11.2026');
    expect(dateLabel('2026')).toBe('2026');
  });

  it('shows nothing for no date and anything unexpected as it is', () => {
    expect(dateLabel(null)).toBe('');
    expect(dateLabel(undefined)).toBe('');
    expect(dateLabel('2026.??.??')).toBe('2026.??.??');
  });
});

describe('dateFromLabel', () => {
  it('reads a day-first date back to the stored form', () => {
    expect(dateFromLabel('29.11.2026')).toBe('2026-11-29');
    expect(dateFromLabel('11.2026')).toBe('2026-11');
    expect(dateFromLabel('2026')).toBe('2026');
  });

  it('pads single-digit days and months', () => {
    expect(dateFromLabel('3.4.2026')).toBe('2026-04-03');
    expect(dateFromLabel('4.2026')).toBe('2026-04');
  });

  it('round-trips with dateLabel', () => {
    expect(dateFromLabel(dateLabel('2026-01-05'))).toBe('2026-01-05');
  });

  it('leaves year-first and unexpected input as it is', () => {
    expect(dateFromLabel('2026-11-29')).toBe('2026-11-29');
    expect(dateFromLabel('yesterday')).toBe('yesterday');
  });
});
