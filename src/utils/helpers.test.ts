import { describe, it, expect } from 'vitest';
import { debounce, formatRelativeTime, generateId, classNames } from '../utils/helpers';

describe('Helpers Utility Tests', () => {
  it('generateId should return a valid UUID string', () => {
    const id = generateId();
    expect(id).toBeDefined();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('classNames should combine truthy classnames', () => {
    const result = classNames('btn', true && 'btn-primary', false && 'btn-active', null, undefined, 'active');
    expect(result).toBe('btn btn-primary active');
  });

  it('formatRelativeTime should return relative time strings', () => {
    const now = new Date();
    expect(formatRelativeTime(now)).toBe('Baru saja');

    const tenMinsAgo = new Date(now.getTime() - 10 * 60 * 1000);
    expect(formatRelativeTime(tenMinsAgo)).toBe('10 menit lalu');

    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoHoursAgo)).toBe('2 jam lalu');

    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(threeDaysAgo)).toBe('3 hari lalu');
  });

  it('debounce should delay function execution', async () => {
    let count = 0;
    const fn = debounce(() => { count++; }, 50);

    fn();
    fn();
    fn();

    expect(count).toBe(0);
    await new Promise((r) => setTimeout(r, 100));
    expect(count).toBe(1);
  });
});