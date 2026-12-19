import { describe, it, expect } from 'vitest';
import type { Person } from '../db/database';
import { displayName, duplicateNames, parentHint, personLabel } from './personLabel';

const mk = (id: string, name: string, x: Partial<Person> = {}): Person => ({
  id, name, gender: 'male', isAlive: true, spouseIds: [], divorcedIds: [], childIds: [], generation: 0,
  createdAt: 't', updatedAt: 't', ...x,
});

describe('personLabel', () => {
  const ps = [
    mk('a', 'Sutijono'), mk('b', 'Supariyah', { gender: 'female' }),
    mk('c', 'Ahmad', { birthDate: '1965', fatherId: 'a', motherId: 'b' }),
    mk('d', 'ahmad ', { birthDate: '~1990', birthPlace: 'Kediri' }),
    mk('e', 'Budi', { birthDate: '1970-01-01' }),
  ];
  const byId = new Map(ps.map(p => [p.id, p]));
  const dups = duplicateNames(ps);

  it('mendeteksi nama kembar tanpa peduli huruf besar dan spasi', () => {
    expect([...dups]).toEqual(['ahmad']);
  });
  it('menambah keterangan hanya untuk nama kembar', () => {
    expect(personLabel(ps[2], byId, dups)).toBe('Ahmad (1965) · anak Sutijono & Supariyah');
    expect(personLabel(ps[3], byId, dups)).toBe('ahmad  (±1990) · lahir di Kediri');
    expect(personLabel(ps[4], byId, dups)).toBe('Budi (1970)');
  });
  it('parentHint kosong tanpa orang tua', () => {
    expect(parentHint(ps[4], byId)).toBe('');
  });
});

describe('displayName', () => {
  const dups = new Set(['ahmad']);
  it('nama kembar + panggilan → "Nama (panggilan)"', () => {
    expect(displayName({ name: 'Ahmad', nickname: 'Mad' }, dups)).toBe('Ahmad (Mad)');
  });
  it('nama tidak kembar tetap polos', () => {
    expect(displayName({ name: 'Budi', nickname: 'Bud' }, dups)).toBe('Budi');
  });
  it('tanpa panggilan, atau panggilan sama dengan nama, tidak diberi kurung', () => {
    expect(displayName({ name: 'Ahmad' }, dups)).toBe('Ahmad');
    expect(displayName({ name: 'Ahmad', nickname: ' ahmad ' }, dups)).toBe('Ahmad');
  });
  it('personLabel memuat panggilan untuk nama kembar', () => {
    const a: any = { id: '1', name: 'Ahmad', nickname: 'Mad', birthDate: '1965' };
    expect(personLabel(a, new Map(), dups)).toBe('Ahmad (Mad) · 1965');
  });
});
