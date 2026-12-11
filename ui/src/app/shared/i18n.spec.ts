import { describe, expect, it } from 'vitest';
import { DE } from './de';
import { t } from './i18n';

describe('t', () => {
  it('fills the placeholders, in English by default', () => {
    expect(t('{0} of {1}', 3, 5)).toBe('3 of 5');
    expect(t('Not in the dictionary')).toBe('Not in the dictionary');
  });

  it('keeps every placeholder of the English text in the German one', () => {
    const placeholders = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
    for (const [english, german] of Object.entries(DE)) expect(placeholders(german), english).toBe(placeholders(english));
  });
});
