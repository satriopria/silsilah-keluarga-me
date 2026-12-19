import type { Person } from '../db/database';
import { yearLabel } from './fuzzyDate';

export const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('id') === b.trim().toLocaleLowerCase('id');

/** Nama (huruf kecil) yang dipakai lebih dari satu orang. */
export function duplicateNames(persons: Person[]): Set<string> {
  const seen = new Map<string, number>();
  persons.forEach(p => { const k = p.name.trim().toLocaleLowerCase('id'); seen.set(k, (seen.get(k) ?? 0) + 1); });
  return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
}

/** Nama untuk ditampilkan: bila namanya kembar dan ada panggilan, jadi "Nama (panggilan)". */
export function displayName(p: { name: string; nickname?: string }, dups: Set<string>): string {
  const nick = p.nickname?.trim();
  if (!nick || sameName(nick, p.name) || !dups.has(p.name.trim().toLocaleLowerCase('id'))) return p.name;
  return `${p.name} (${nick})`;
}

/** "anak Sutijono" / "anak Sutijono & Supariyah"; kosong bila orang tua tidak diketahui. */
export function parentHint(p: Person, byId: Map<string, Person>): string {
  const names = [p.fatherId, p.motherId].map(id => (id ? byId.get(id)?.name : undefined)).filter(Boolean);
  return names.length ? `anak ${names.join(' & ')}` : '';
}

const shorten = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Pembeda orang bernama sama: orang tua dan alamat (bila ada), mis. "anak Sutijono · Jl. Mawar 3". */
export function dupHint(p: Person, byId: Map<string, Person>): string {
  return [parentHint(p, byId), p.address?.trim() ? shorten(p.address.trim()) : ''].filter(Boolean).join(' · ');
}

/** Label yang membedakan orang bernama sama: "Ahmad (1965) · anak Sutijono". */
export function personLabel(p: Person, byId: Map<string, Person>, dups: Set<string>): string {
  const y = yearLabel(p.birthDate);
  const shown = displayName(p, dups);
  // Bila sudah ada kurung panggilan, tahun dipisah titik tengah agar tidak ada kurung ganda.
  const base = shown !== p.name ? `${shown}${y ? ` · ${y}` : ''}` : `${p.name}${y ? ` (${y})` : ''}`;
  if (!dups.has(p.name.trim().toLocaleLowerCase('id'))) return base;
  const hint = dupHint(p, byId) || (p.birthPlace ? `lahir di ${p.birthPlace}` : '');
  return hint ? `${base} · ${hint}` : base;
}
