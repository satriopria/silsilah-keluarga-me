/**
 * Aturan relasi keluarga: murni (tanpa database, tanpa Capacitor) sehingga mudah diuji.
 *
 * Prinsip:
 *  1. father_id / mother_id / spouse_ids adalah SUMBER KEBENARAN.
 *  2. child_ids, generation, dan spouse_id adalah turunan: selalu dihitung ulang di `settle`,
 *     tidak pernah dipercaya dari input. Dengan begitu tidak ada tautan basi (anak hantu).
 *  3. Setiap perubahan divalidasi terhadap keadaan AKHIR sebelum satu pun baris ditulis.
 */
import type { Person } from './database';

export class RelationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RelationError';
  }
}

export type PersonMap = Map<string, Person>;

export interface SavePlan {
  inserts: Person[];
  updates: Person[];
  deletes: string[];
  result: Person | null;
}

/** Teks kosong atau spasi menjadi undefined (nanti disimpan sebagai NULL). */
export const cleanText = (v: unknown): string | undefined => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t || undefined;
};

const uniq = <T>(list: T[]): T[] => [...new Set(list)];
const has = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);
const ids = (list: unknown): string[] =>
  Array.isArray(list) ? uniq(list.map(cleanText).filter((x): x is string => !!x)) : [];

const copy = (p: Person): Person => ({ ...p, spouseIds: [...p.spouseIds], divorcedIds: [...(p.divorcedIds ?? [])], childIds: [...p.childIds] });
const fingerprint = (p: Person) => {
  const { updatedAt, ...rest } = p;
  void updatedAt;
  return JSON.stringify(rest);
};
const byBirthThenName = (a: Person, b: Person) =>
  (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999') || a.name.localeCompare(b.name, 'id');

/** Apakah `start` adalah leluhur dirinya sendiri (lingkaran keturunan)? */
export function hasAncestorCycle(map: PersonMap, start: string): boolean {
  const seen = new Set<string>();
  const stack = [map.get(start)?.fatherId, map.get(start)?.motherId];
  while (stack.length) {
    const id = stack.pop();
    if (!id || seen.has(id)) continue;
    if (id === start) return true;
    seen.add(id);
    const p = map.get(id);
    if (p) stack.push(p.fatherId, p.motherId);
  }
  return false;
}

/** Hitung ulang semua nilai turunan. Mengembalikan peta baru. */
export function settle(map: PersonMap): PersonMap {
  const kids = new Map<string, string[]>();
  for (const p of [...map.values()].sort(byBirthThenName)) {
    for (const parent of [p.fatherId, p.motherId]) {
      if (parent && map.has(parent)) kids.set(parent, [...(kids.get(parent) ?? []), p.id]);
    }
  }
  const memo = new Map<string, number>();
  const generationOf = (id: string, trail: Set<string>): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (trail.has(id)) return 0;
    const p = map.get(id)!;
    const parents = [p.fatherId, p.motherId].filter((x): x is string => !!x && map.has(x));
    const next = new Set(trail).add(id);
    const g = parents.length ? Math.max(...parents.map(x => generationOf(x, next))) + 1 : 0;
    memo.set(id, g);
    return g;
  };
  const out: PersonMap = new Map();
  for (const p of map.values()) {
    out.set(p.id, { ...p, spouseId: p.spouseIds[0], divorcedIds: (p.divorcedIds ?? []).filter(x => p.spouseIds.includes(x)), childIds: kids.get(p.id) ?? [], generation: generationOf(p.id, new Set()) });
  }
  return out;
}

/** Bandingkan keadaan awal dan akhir menjadi daftar tulis. */
function diff(before: PersonMap, settled: PersonMap, now: string, selfId: string | null): SavePlan {
  const inserts: Person[] = [];
  const updates: Person[] = [];
  for (const p of settled.values()) {
    const old = before.get(p.id);
    if (!old) inserts.push(p);
    else if (fingerprint(old) !== fingerprint(p)) updates.push({ ...p, updatedAt: now });
  }
  const touched = new Map([...inserts, ...updates].map(p => [p.id, p]));
  return { inserts, updates, deletes: [], result: selfId ? touched.get(selfId) ?? settled.get(selfId) ?? null : null };
}

function checkParents(row: Person, map: PersonMap) {
  const slots = [
    { id: row.fatherId, label: 'Ayah', gender: 'male', gLabel: 'laki-laki' },
    { id: row.motherId, label: 'Ibu', gender: 'female', gLabel: 'perempuan' },
  ] as const;
  for (const slot of slots) {
    if (!slot.id) continue;
    if (slot.id === row.id) throw new RelationError(`${row.name} tidak bisa menjadi ${slot.label.toLowerCase()} dirinya sendiri.`);
    const parent = map.get(slot.id);
    if (!parent) throw new RelationError(`${slot.label} tidak ditemukan. Pilih dari daftar anggota.`);
    if (parent.gender !== slot.gender) {
      throw new RelationError(`${parent.name} bukan ${slot.gLabel}, jadi tidak bisa menjadi ${slot.label.toLowerCase()} ${row.name}.`);
    }
  }
  if (row.fatherId && row.fatherId === row.motherId) throw new RelationError('Ayah dan ibu tidak boleh orang yang sama.');
}

/** Rencana untuk menambah (isNew) atau mengubah satu orang beserta efek sampingnya pada orang lain. */
export function planSave(all: Person[], draft: Partial<Person>, opts: { id: string; isNew: boolean; now: string }): SavePlan {
  const before: PersonMap = new Map(all.map(p => [p.id, p]));
  const existing = before.get(opts.id);
  if (opts.isNew && existing) throw new RelationError('ID anggota sudah dipakai.');
  if (!opts.isNew && !existing) throw new RelationError('Anggota tidak ditemukan.');

  const self: Person = existing
    ? copy(existing)
    : { id: opts.id, name: '', gender: 'male', isAlive: true, spouseIds: [], divorcedIds: [], childIds: [], generation: 0, createdAt: opts.now, updatedAt: opts.now };

  // Kolom biasa: hanya yang ada pada draft yang diubah.
  if (has(draft, 'name')) self.name = String(draft.name ?? '').trim();
  if (has(draft, 'gender')) self.gender = draft.gender as Person['gender'];
  if (has(draft, 'isAlive')) self.isAlive = !!draft.isAlive;
  for (const key of ['nickname', 'birthDate', 'deathDate', 'birthPlace', 'deathPlace', 'address', 'bio', 'photoPath'] as const) {
    if (has(draft, key)) self[key] = cleanText(draft[key]);
  }
  if (!self.name) throw new RelationError('Nama wajib diisi.');
  if (self.gender !== 'male' && self.gender !== 'female') throw new RelationError('Jenis kelamin harus dipilih.');
  if (self.isAlive) {
    self.deathDate = undefined;
    self.deathPlace = undefined;
  }
  if (self.birthDate && self.deathDate && self.birthDate > self.deathDate) {
    throw new RelationError('Tanggal wafat harus setelah tanggal lahir.');
  }

  // Orang tua: string kosong = tidak ada.
  if (has(draft, 'fatherId')) self.fatherId = cleanText(draft.fatherId);
  if (has(draft, 'motherId')) self.motherId = cleanText(draft.motherId);

  const final: PersonMap = new Map(before);
  final.set(self.id, self);
  const changed = new Set<string>([self.id]);
  const edit = (id: string, fn: (p: Person) => void) => {
    const row = copy(final.get(id)!);
    fn(row);
    final.set(id, row);
    changed.add(id);
  };

  // Anak: yang berubah sebenarnya penunjuk orang tua pada baris anak.
  const prevChildren = all.filter(p => p.fatherId === self.id || p.motherId === self.id).map(p => p.id);
  const nextChildren = has(draft, 'childIds') ? ids(draft.childIds) : prevChildren;
  const slot = self.gender === 'male' ? 'fatherId' : 'motherId';
  for (const childId of nextChildren) {
    if (childId === self.id) throw new RelationError(`${self.name} tidak bisa menjadi anak dirinya sendiri.`);
    if (!final.has(childId)) throw new RelationError('Anak tidak ditemukan. Pilih dari daftar anggota.');
  }
  for (const childId of prevChildren.filter(x => !nextChildren.includes(x))) {
    edit(childId, c => {
      if (c.fatherId === self.id) c.fatherId = undefined;
      if (c.motherId === self.id) c.motherId = undefined;
    });
  }
  for (const childId of nextChildren.filter(x => !prevChildren.includes(x))) {
    const child = final.get(childId)!;
    const occupant = child[slot];
    if (occupant && occupant !== self.id) {
      const who = final.get(occupant)?.name ?? 'orang lain';
      throw new RelationError(`${child.name} sudah punya ${slot === 'fatherId' ? 'ayah' : 'ibu'} (${who}). Ubah dari data ${child.name} lebih dulu.`);
    }
    edit(childId, c => { c[slot] = self.id; });
  }

  // Pasangan: dua arah.
  const prevSpouses = existing ? existing.spouseIds : [];
  let nextSpouses = prevSpouses;
  if (has(draft, 'spouseIds')) nextSpouses = ids(draft.spouseIds);
  else if (cleanText(draft.spouseId)) nextSpouses = uniq([...prevSpouses, cleanText(draft.spouseId)!]);
  for (const spouseId of nextSpouses) {
    if (spouseId === self.id) throw new RelationError(`${self.name} tidak bisa menjadi pasangan dirinya sendiri.`);
    if (!final.has(spouseId)) throw new RelationError('Pasangan tidak ditemukan. Pilih dari daftar anggota.');
  }
  self.spouseIds = nextSpouses;
  for (const spouseId of prevSpouses.filter(x => !nextSpouses.includes(x))) {
    if (final.has(spouseId)) {
      edit(spouseId, s => {
        s.spouseIds = s.spouseIds.filter(x => x !== self.id);
        s.divorcedIds = s.divorcedIds.filter(x => x !== self.id);
      });
    }
  }
  for (const spouseId of nextSpouses.filter(x => !prevSpouses.includes(x))) {
    edit(spouseId, s => { s.spouseIds = uniq([...s.spouseIds, self.id]); });
  }

  // Status cerai: hanya untuk pasangan yang ada, dan selalu sama di kedua sisi.
  const prevDivorced = existing ? (existing.divorcedIds ?? []) : [];
  const nextDivorced = (has(draft, 'divorcedIds') ? ids(draft.divorcedIds) : prevDivorced).filter(x => nextSpouses.includes(x));
  self.divorcedIds = nextDivorced;
  for (const spouseId of nextSpouses) {
    const shouldBe = nextDivorced.includes(spouseId);
    if (final.get(spouseId)!.divorcedIds.includes(self.id) !== shouldBe) {
      edit(spouseId, s => {
        s.divorcedIds = shouldBe ? uniq([...s.divorcedIds, self.id]) : s.divorcedIds.filter(x => x !== self.id);
      });
    }
  }

  // Validasi keadaan akhir sebelum menulis apa pun.
  for (const id of changed) {
    const row = final.get(id)!;
    checkParents(row, final);
    if (hasAncestorCycle(final, id)) {
      throw new RelationError(`Hubungan ini membuat ${row.name} menjadi leluhur dirinya sendiri.`);
    }
  }

  return diff(before, settle(final), opts.now, self.id);
}

/** Rencana menghapus satu orang: lepas semua tautan lebih dulu, baru hapus barisnya. */
export function planDelete(all: Person[], id: string, now: string): SavePlan {
  const before: PersonMap = new Map(all.map(p => [p.id, p]));
  if (!before.has(id)) return { inserts: [], updates: [], deletes: [], result: null };
  const final: PersonMap = new Map();
  for (const p of all) {
    if (p.id === id) continue;
    const row = copy(p);
    if (row.fatherId === id) row.fatherId = undefined;
    if (row.motherId === id) row.motherId = undefined;
    row.spouseIds = row.spouseIds.filter(x => x !== id);
    row.divorcedIds = row.divorcedIds.filter(x => x !== id);
    final.set(row.id, row);
  }
  const plan = diff(before, settle(final), now, null);
  plan.deletes = [id];
  return plan;
}

/** Hitung ulang nilai turunan seluruh data (untuk perbaikan data lama). */
export function planSettleAll(all: Person[], now: string): SavePlan {
  const before: PersonMap = new Map(all.map(p => [p.id, p]));
  return diff(before, settle(new Map(before)), now, null);
}

/** Urutkan agar orang tua selalu ditulis lebih dulu daripada anaknya (syarat foreign key). */
export function orderParentsFirst(list: Person[]): Person[] {
  const byId = new Map(list.map(p => [p.id, p]));
  const done = new Set<string>();
  const out: Person[] = [];
  const visit = (id: string | undefined) => {
    const p = id ? byId.get(id) : undefined;
    if (!p || done.has(p.id)) return;
    done.add(p.id);
    visit(p.fatherId);
    visit(p.motherId);
    out.push(p);
  };
  list.forEach(p => visit(p.id));
  return out;
}

/**
 * Bersihkan data dari cadangan: buang rujukan ke orang yang tidak ada, putuskan lingkaran,
 * samakan pasangan dua arah, hitung ulang nilai turunan, dan urutkan orang tua lebih dulu.
 */
export function normalizeBackupPersons(list: Person[]): { persons: Person[]; repairs: number } {
  const known = new Set<string>();
  for (const p of list) {
    if (known.has(p.id)) throw new RelationError(`ID ganda di file cadangan: ${p.id}`);
    known.add(p.id);
  }
  let repairs = 0;
  const keep = (id: string | undefined, self: string) => {
    if (!id) return undefined;
    if (id !== self && known.has(id)) return id;
    repairs++;
    return undefined;
  };
  const map: PersonMap = new Map(
    list.map(p => [p.id, {
      ...p,
      fatherId: keep(cleanText(p.fatherId), p.id),
      motherId: keep(cleanText(p.motherId), p.id),
      spouseIds: ids(p.spouseIds).map(s => keep(s, p.id)).filter((s): s is string => !!s),
      divorcedIds: ids(p.divorcedIds),
      childIds: [],
    }]),
  );
  for (const p of [...map.values()]) {
    for (const s of p.spouseIds) {
      const other = map.get(s)!;
      if (!other.spouseIds.includes(p.id)) other.spouseIds = [...other.spouseIds, p.id];
    }
  }
  // Status cerai: gabungan kedua sisi, lalu disamakan.
  for (const p of [...map.values()]) {
    for (const s of p.divorcedIds) {
      const other = map.get(s);
      if (other && !other.divorcedIds.includes(p.id)) other.divorcedIds = [...other.divorcedIds, p.id];
    }
  }
  for (const p of map.values()) {
    if (hasAncestorCycle(map, p.id)) {
      p.fatherId = undefined;
      p.motherId = undefined;
      repairs++;
    }
  }
  return { persons: orderParentsFirst([...settle(map).values()]), repairs };
}
