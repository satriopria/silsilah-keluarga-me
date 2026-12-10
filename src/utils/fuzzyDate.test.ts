import { describe, it, expect } from 'vitest';
import { ageYears, dateMode, deathBeforeBirth, formatDateId, isValidFuzzy, yearLabel, yearOf } from './fuzzyDate';

describe('fuzzyDate', () => {
  it('mengenali bentuk tanggal', () => {
    expect(dateMode('1965-03-21')).toBe('full');
    expect(dateMode('1965')).toBe('year');
    expect(dateMode('~1965')).toBe('approx');
    expect(dateMode('')).toBeNull();
    expect(dateMode(undefined)).toBeNull();
  });
  it('label tahun dan teks lengkap', () => {
    expect(yearLabel('1965-03-21')).toBe('1965');
    expect(yearLabel('~1965')).toBe('±1965');
    expect(yearLabel(undefined)).toBe('');
    expect(yearOf('~1965')).toBe('1965');
    expect(formatDateId('1965')).toBe('1965');
    expect(formatDateId('~1965')).toBe('sekitar 1965');
    expect(formatDateId('1965-03-21')).toMatch(/1965/);
  });
  it('validasi bentuk', () => {
    ['', '1965', '~1965', '1965-03-21'].forEach(v => expect(isValidFuzzy(v)).toBe(true));
    ['196', '~19', '65-03-21', 'abcd', '~'].forEach(v => expect(isValidFuzzy(v)).toBe(false));
  });
  it('wafat sebelum lahir dibandingkan per tahun bila tidak lengkap', () => {
    expect(deathBeforeBirth('1990', '1980-05-05')).toBe(true);
    expect(deathBeforeBirth('~1950', '1950')).toBe(false);
    expect(deathBeforeBirth('2000-01-02', '2000-01-01')).toBe(true);
    expect(deathBeforeBirth('2000-01-01', undefined)).toBe(false);
  });
  it('usia dari tahun saja', () => {
    expect(ageYears('1960', '2010')).toBe(50);
    expect(ageYears('1990', undefined, new Date('2026-12-10'))).toBe(36);
    expect(ageYears('2000-12-31', undefined, new Date('2026-12-10'))).toBe(25);
    expect(ageYears('abcd')).toBeUndefined();
  });
});
