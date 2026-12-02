import { initDatabase, mapPersonRow, mapMarriageRow, type Person, type Marriage, type MediaFile } from './database';
import { v4 as uuidv4 } from 'uuid';

const now = () => new Date().toISOString();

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

export async function createPerson(data: Omit<Person, 'id' | 'createdAt' | 'updatedAt'>): Promise<Person> {
  const db = await initDatabase();
  const id = uuidv4();
  const timestamp = now();

  await db.run(
    `INSERT INTO persons (id, name, nickname, gender, birth_date, death_date, birth_place, death_place, is_alive, bio, photo_path, father_id, mother_id, spouse_id, spouse_ids, child_ids, generation, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.name,
      data.nickname || null,
      data.gender,
      data.birthDate || null,
      data.deathDate || null,
      data.birthPlace || null,
      data.deathPlace || null,
      data.isAlive ? 1 : 0,
      data.bio || null,
      data.photoPath || null,
      data.fatherId || null,
      data.motherId || null,
      data.spouseId || null,
      JSON.stringify(data.spouseIds || (data.spouseId ? [data.spouseId] : [])),
      JSON.stringify(data.childIds),
      data.generation,
      timestamp,
      timestamp
    ]
  );

  await updateFamilyLinks(id, data.fatherId, data.motherId, data.spouseId, data.childIds);
  await recalculateGenerations();

  return { ...data, id, createdAt: timestamp, updatedAt: timestamp };
}

export async function updatePerson(id: string, data: Partial<Person>): Promise<Person | null> {
  const db = await initDatabase();
  const existing = await getPerson(id);
  if (!existing) return null;

  const updated = { ...existing, ...data, updatedAt: now() };

  await db.run(
    `UPDATE persons SET
      name = ?, nickname = ?, gender = ?, birth_date = ?, death_date = ?, birth_place = ?, death_place = ?, is_alive = ?,
      bio = ?, photo_path = ?, father_id = ?, mother_id = ?, spouse_id = ?, spouse_ids = ?, child_ids = ?,
      generation = ?, updated_at = ?
     WHERE id = ?`,
    [
      updated.name,
      updated.nickname || null,
      updated.gender,
      updated.birthDate || null,
      updated.deathDate || null,
      updated.birthPlace || null,
      updated.deathPlace || null,
      updated.isAlive ? 1 : 0,
      updated.bio || null,
      updated.photoPath || null,
      updated.fatherId || null,
      updated.motherId || null,
      updated.spouseId || null,
      JSON.stringify(updated.spouseIds || (updated.spouseId ? [updated.spouseId] : [])),
      JSON.stringify(updated.childIds),
      updated.generation,
      updated.updatedAt,
      id
    ]
  );

  await updateFamilyLinks(id, updated.fatherId, updated.motherId, updated.spouseId, updated.childIds);
  await recalculateGenerations();

  return (await getPerson(id)) || updated;
}

export async function deletePerson(id: string): Promise<void> {
  const db = await initDatabase();
  await db.run('DELETE FROM persons WHERE id = ?', [id]);
  await db.run('DELETE FROM marriages WHERE husband_id = ? OR wife_id = ?', [id, id]);
  await db.run('DELETE FROM media_files WHERE person_id = ?', [id]);
}

async function updateFamilyLinks(
  personId: string,
  fatherId?: string | null,
  motherId?: string | null,
  spouseId?: string | null,
  childIds: string[] = []
): Promise<void> {
  const db = await initDatabase();

  if (fatherId) {
    const father = await getPerson(fatherId);
    if (father && !father.childIds.includes(personId)) {
      const newChildIds = [...father.childIds, personId];
      await db.run('UPDATE persons SET child_ids = ?, updated_at = ? WHERE id = ?', [JSON.stringify(newChildIds), now(), fatherId]);
    }
  }

  if (motherId) {
    const mother = await getPerson(motherId);
    if (mother && !mother.childIds.includes(personId)) {
      const newChildIds = [...mother.childIds, personId];
      await db.run('UPDATE persons SET child_ids = ?, updated_at = ? WHERE id = ?', [JSON.stringify(newChildIds), now(), motherId]);
    }
  }

  if (spouseId) {
    const spouse = await getPerson(spouseId);
    if (spouse && spouse.spouseId !== personId) {
      await db.run('UPDATE persons SET spouse_id = ?, updated_at = ? WHERE id = ?', [personId, now(), spouseId]);
    }
  }

  for (const childId of childIds) {
    const child = await getPerson(childId);
    if (child) {
      const updates: string[] = [];
      const params: any[] = [];
      if (!child.fatherId && personId) {
        updates.push('father_id = ?');
        params.push(personId);
      }
      if (updates.length > 0) {
        params.push(now(), childId);
        await db.run(`UPDATE persons SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`, params);
      }
    }
  }
}

export async function getSpouses(personId: string): Promise<Person[]> {
  const db = await initDatabase();
  const result = await db.query('SELECT * FROM marriages WHERE husband_id = ? OR wife_id = ?', [personId, personId]);
  const ids = (result.values || []).map((row: any) => row.husband_id === personId ? row.wife_id : row.husband_id);
  const spouses = await Promise.all([...new Set(ids)].map(id => getPerson(id)));
  return spouses.filter((p): p is Person => !!p);
}

export async function getChildren(personId: string): Promise<Person[]> {
  const person = await getPerson(personId);
  if (!person) return [];
  const children: Person[] = [];
  for (const childId of person.childIds) {
    const child = await getPerson(childId);
    if (child) children.push(child);
  }
  return children;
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
  if (!person) return [];
  const siblings: Person[] = [];

  if (person.fatherId) {
    const father = await getPerson(person.fatherId);
    if (father) {
      for (const childId of father.childIds) {
        if (childId !== personId) {
          const child = await getPerson(childId);
          if (child) siblings.push(child);
        }
      }
    }
  }

  return siblings;
}

export async function searchPersons(query: string): Promise<Person[]> {
  const db = await initDatabase();
  const result = await db.query(
    `SELECT * FROM persons WHERE name LIKE ? ORDER BY generation, name`,
    [`%${query}%`]
  );
  return result.values?.map(mapPersonRow) || [];
}

/** Recalculate every person's generation from their parent links.
 * Root people (without parents) are generation 0; descendants are one level below
 * their deepest known parent. Repeating until stable also handles edits to links.
 */
export async function recalculateGenerations(): Promise<void> {
  const db = await initDatabase();
  const persons = await getAllPersons();
  const byId = new Map(persons.map(person => [person.id, person]));
  const generations = new Map<string, number>();

  const calculate = (id: string, visiting = new Set<string>()): number => {
    if (generations.has(id)) return generations.get(id)!;
    const person = byId.get(id);
    if (!person || visiting.has(id)) return 0;
    const nextVisiting = new Set(visiting).add(id);
    const parentIds = [person.fatherId, person.motherId].filter(Boolean) as string[];
    const parentGenerations = parentIds
      .filter(parentId => byId.has(parentId))
      .map(parentId => calculate(parentId, nextVisiting));
    const generation = parentGenerations.length ? Math.max(...parentGenerations) + 1 : 0;
    generations.set(id, generation);
    return generation;
  };

  for (const person of persons) calculate(person.id);
  for (const person of persons) {
    const generation = generations.get(person.id) ?? 0;
    if (person.generation !== generation) {
      await db.run('UPDATE persons SET generation = ?, updated_at = ? WHERE id = ?', [generation, now(), person.id]);
    }
  }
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
  const id = uuidv4();
  const timestamp = now();

  await db.run(
    `INSERT INTO marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, data.husbandId, data.wifeId, data.marriageDate || null, data.marriagePlace || null, data.divorceDate || null, timestamp]
  );

  const husband = await getPerson(data.husbandId);
  const wife = await getPerson(data.wifeId);
  if (husband && husband.spouseId !== data.wifeId) {
    await updatePerson(data.husbandId, { spouseId: data.wifeId });
  }
  if (wife && wife.spouseId !== data.husbandId) {
    await updatePerson(data.wifeId, { spouseId: data.husbandId });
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