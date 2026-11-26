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
    `INSERT INTO persons (id, name, gender, birth_date, death_date, birth_place, death_place, is_alive, bio, photo_path, father_id, mother_id, spouse_ids, child_ids, generation, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.name,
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
      JSON.stringify(data.spouseIds),
      JSON.stringify(data.childIds),
      data.generation,
      timestamp,
      timestamp
    ]
  );

  await updateFamilyLinks(id, data.fatherId, data.motherId, data.spouseIds, data.childIds);

  return { ...data, id, createdAt: timestamp, updatedAt: timestamp };
}

export async function updatePerson(id: string, data: Partial<Person>): Promise<Person | null> {
  const db = await initDatabase();
  const existing = await getPerson(id);
  if (!existing) return null;

  const updated = { ...existing, ...data, updatedAt: now() };

  await db.run(
    `UPDATE persons SET
      name = ?, gender = ?, birth_date = ?, death_date = ?, birth_place = ?, death_place = ?, is_alive = ?,
      bio = ?, photo_path = ?, father_id = ?, mother_id = ?, spouse_ids = ?, child_ids = ?,
      generation = ?, updated_at = ?
     WHERE id = ?`,
    [
      updated.name,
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
      JSON.stringify(updated.spouseIds),
      JSON.stringify(updated.childIds),
      updated.generation,
      updated.updatedAt,
      id
    ]
  );

  await updateFamilyLinks(id, updated.fatherId, updated.motherId, updated.spouseIds, updated.childIds);

  return updated;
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
  spouseIds: string[] = [],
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

  for (const spouseId of spouseIds) {
    const spouse = await getPerson(spouseId);
    if (spouse && !spouse.spouseIds.includes(personId)) {
      const newSpouseIds = [...spouse.spouseIds, personId];
      await db.run('UPDATE persons SET spouse_ids = ?, updated_at = ? WHERE id = ?', [JSON.stringify(newSpouseIds), now(), spouseId]);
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
  const person = await getPerson(personId);
  if (!person) return [];
  const spouses: Person[] = [];
  for (const spouseId of person.spouseIds) {
    const spouse = await getPerson(spouseId);
    if (spouse) spouses.push(spouse);
  }
  return spouses;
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
  if (husband && !husband.spouseIds.includes(data.wifeId)) {
    await updatePerson(data.husbandId, { spouseIds: [...husband.spouseIds, data.wifeId] });
  }
  if (wife && !wife.spouseIds.includes(data.husbandId)) {
    await updatePerson(data.wifeId, { spouseIds: [...wife.spouseIds, data.husbandId] });
  }

  return { ...data, id, createdAt: timestamp };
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