import type { capSQLiteSet } from '@capacitor-community/sqlite';
import {
  initDatabase, mapPersonRow, mapMarriageRow,
  INSERT_PERSON_SQL, UPDATE_PERSON_SQL, personInsertValues, personUpdateValues,
  type Person, type Marriage, type MediaFile,
} from './database';
import { planSave, planDelete, planSettleAll, cleanText, RelationError, type SavePlan } from './familyRules';
import { v4 as uuidv4 } from 'uuid';

export { RelationError };

const now = () => new Date().toISOString();

/**
 * Data masukan untuk anggota baru. Yang diturunkan (child_ids, generation, spouse_id)
 * tidak perlu dan tidak dipercaya: dihitung dari father/mother/spouseIds.
 * `id` boleh diisi pemanggil (mis. agar foto dan orangnya memakai ID yang sama).
 */
export type PersonInput = Omit<Person, 'id' | 'createdAt' | 'updatedAt' | 'spouseIds' | 'divorcedIds' | 'childIds' | 'generation' | 'spouseId'>
  & Partial<Pick<Person, 'id' | 'spouseIds' | 'divorcedIds' | 'childIds' | 'spouseId'>>;

export async function getAllPersons(): Promise<Person[]> {
  const db = await initDatabase();
  const result = await db.query('SELECT * FROM persons ORDER BY generation, name');
  return result.values?.map(mapPersonRow) || [];
}

export async function getPerson(id: string): Promise<Person | null> {
  const db = await initDatabase();
  const result = await db.query('SELECT * FROM persons WHERE id = ?', [id]);
  if (!result.values?.length) return null;
  return mapPersonRow(result.values[0]);
}

/**
 * Tulis seluruh rencana dalam SATU transaksi: berhasil semua atau tidak ada yang berubah.
 * Urutan penting untuk foreign key: tambah, ubah, lalu hapus (dependen dulu, orangnya terakhir).
 */
async function commit(plan: SavePlan): Promise<void> {
  const set: capSQLiteSet[] = [];
  for (const p of plan.inserts) set.push({ statement: INSERT_PERSON_SQL, values: personInsertValues(p) });
  for (const p of plan.updates) set.push({ statement: UPDATE_PERSON_SQL, values: personUpdateValues(p) });
  for (const id of plan.deletes) {
    set.push({ statement: 'DELETE FROM media_files WHERE person_id = ?', values: [id] });
    set.push({ statement: 'DELETE FROM marriages WHERE husband_id = ? OR wife_id = ?', values: [id, id] });
    set.push({ statement: 'DELETE FROM persons WHERE id = ?', values: [id] });
  }
  if (!set.length) return;
  const db = await initDatabase();
  await db.executeSet(set, true);
}

export async function createPerson(data: PersonInput): Promise<Person> {
  const all = await getAllPersons();
  const id = cleanText(data.id) ?? uuidv4();
  const plan = planSave(all, data, { id, isNew: true, now: now() });
  await commit(plan);
  return plan.result!;
}

export async function updatePerson(id: string, data: Partial<Person>): Promise<Person | null> {
  const all = await getAllPersons();
  if (!all.some(p => p.id === id)) return null;
  const plan = planSave(all, data, { id, isNew: false, now: now() });
  await commit(plan);
  return plan.result;
}

export async function deletePerson(id: string): Promise<void> {
  const all = await getAllPersons();
  await commit(planDelete(all, id, now()));
}

/** Hitung ulang generasi, daftar anak, dan pasangan utama dari data dasar. Aman dijalankan berulang. */
export async function recalculateGenerations(): Promise<void> {
  await commit(planSettleAll(await getAllPersons(), now()));
}

export async function getSpouses(personId: string): Promise<Person[]> {
  const db = await initDatabase();
  const person = await getPerson(personId);
  if (!person) return [];
  const result = await db.query('SELECT * FROM marriages WHERE husband_id = ? OR wife_id = ?', [personId, personId]);
  const fromMarriages = (result.values || []).map((row: any) => row.husband_id === personId ? row.wife_id : row.husband_id);
  const ids = [...new Set<string>([...person.spouseIds, ...fromMarriages])];
  const spouses = await Promise.all(ids.map(id => getPerson(id)));
  return spouses.filter((p): p is Person => !!p);
}

export async function getChildren(personId: string): Promise<Person[]> {
  const db = await initDatabase();
  const result = await db.query(
    'SELECT * FROM persons WHERE father_id = ? OR mother_id = ? ORDER BY birth_date, name',
    [personId, personId]
  );
  return result.values?.map(mapPersonRow) || [];
}

export async function getParents(personId: string): Promise<{ father?: Person; mother?: Person }> {
  const person = await getPerson(personId);
  if (!person) return {};
  const result: { father?: Person; mother?: Person } = {};
  if (person.fatherId) result.father = await getPerson(person.fatherId) || undefined;
  if (person.motherId) result.mother = await getPerson(person.motherId) || undefined;
  return result;
}

export async function getSiblings(personId: string): Promise<Person[]> {
  const person = await getPerson(personId);
  if (!person || (!person.fatherId && !person.motherId)) return [];
  const db = await initDatabase();
  const result = await db.query(
    `SELECT * FROM persons WHERE id != ?
       AND ((father_id IS NOT NULL AND father_id = ?) OR (mother_id IS NOT NULL AND mother_id = ?))
     ORDER BY birth_date, name`,
    [personId, person.fatherId ?? null, person.motherId ?? null]
  );
  return result.values?.map(mapPersonRow) || [];
}

export async function searchPersons(query: string): Promise<Person[]> {
  const db = await initDatabase();
  const result = await db.query(
    `SELECT * FROM persons WHERE name LIKE ? OR nickname LIKE ? ORDER BY generation, name`,
    [`%${query}%`, `%${query}%`]
  );
  return result.values?.map(mapPersonRow) || [];
}

export async function getGenerationStats(): Promise<{ generation: number; count: number }[]> {
  const db = await initDatabase();
  const result = await db.query(
    'SELECT generation, COUNT(*) as count FROM persons GROUP BY generation ORDER BY generation'
  );
  return result.values?.map((row: any) => ({ generation: row.generation, count: row.count })) || [];
}

export async function createMarriage(data: Omit<Marriage, 'id' | 'createdAt'>): Promise<Marriage> {
  const db = await initDatabase();
  if (data.husbandId === data.wifeId) throw new RelationError('Suami dan istri tidak boleh orang yang sama.');
  if (!(await getPerson(data.husbandId)) || !(await getPerson(data.wifeId))) {
    throw new RelationError('Suami atau istri tidak ditemukan.');
  }
  const id = uuidv4();
  const timestamp = now();

  await db.run(
    `INSERT INTO marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, data.husbandId, data.wifeId, data.marriageDate || null, data.marriagePlace || null, data.divorceDate || null, timestamp]
  );

  const husband = await getPerson(data.husbandId);
  const wife = await getPerson(data.wifeId);
  if (husband && wife) {
    await updatePerson(husband.id, { spouseIds: [...new Set([...husband.spouseIds, wife.id])] });
  }

  return { ...data, id, createdAt: timestamp };
}

export async function updateMarriage(id: string, data: Partial<Omit<Marriage, 'id' | 'createdAt'>>): Promise<Marriage | null> {
  const db = await initDatabase();
  const existing = await db.query('SELECT * FROM marriages WHERE id = ?', [id]);
  if (!existing.values?.length) return null;
  const current = mapMarriageRow(existing.values[0]);
  const updated = { ...current, ...data };
  await db.run(
    `UPDATE marriages SET marriage_date = ?, marriage_place = ?, divorce_date = ? WHERE id = ?`,
    [updated.marriageDate || null, updated.marriagePlace || null, updated.divorceDate || null, id]
  );
  return updated;
}

export async function deleteMarriage(id: string): Promise<void> {
  const db = await initDatabase();
  await db.run('DELETE FROM marriages WHERE id = ?', [id]);
}

export async function getMarriagesByPerson(personId: string): Promise<Marriage[]> {
  const db = await initDatabase();
  const result = await db.query(
    'SELECT * FROM marriages WHERE husband_id = ? OR wife_id = ?',
    [personId, personId]
  );
  return result.values?.map(mapMarriageRow) || [];
}

export async function addMediaFile(data: Omit<MediaFile, 'id' | 'createdAt'>): Promise<MediaFile> {
  const db = await initDatabase();
  const id = uuidv4();
  const timestamp = now();

  await db.run(
    `INSERT INTO media_files (id, person_id, file_name, file_path, mime_type, size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, data.personId, data.fileName, data.filePath, data.mimeType, data.size, timestamp]
  );

  return { ...data, id, createdAt: timestamp };
}

export async function getMediaFiles(personId: string): Promise<MediaFile[]> {
  const db = await initDatabase();
  const result = await db.query('SELECT * FROM media_files WHERE person_id = ?', [personId]);
  return result.values || [];
}

export async function deleteMediaFile(id: string): Promise<void> {
  const db = await initDatabase();
  await db.run('DELETE FROM media_files WHERE id = ?', [id]);
}