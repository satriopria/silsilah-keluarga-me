import { CapacitorSQLite, SQLiteDBConnection, SQLiteConnection } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';

const DB_NAME = 'family_tree.db';
const DB_VERSION = 1;

let db: SQLiteDBConnection | null = null;
let initPromise: Promise<SQLiteDBConnection> | null = null;

export interface Person {
  id: string;
  name: string;
  gender: 'male' | 'female';
  birthDate?: string;
  deathDate?: string;
  birthPlace?: string;
  deathPlace?: string;
  isAlive: boolean;
  bio?: string;
  nickname?: string;
  photoPath?: string;
  fatherId?: string;
  motherId?: string;
  spouseId?: string;
  spouseIds: string[];
  childIds: string[];
  generation: number;
  createdAt: string;
  updatedAt: string;
}

export interface Marriage {
  id: string;
  husbandId: string;
  wifeId: string;
  marriageDate?: string;
  marriagePlace?: string;
  divorceDate?: string;
  createdAt: string;
}

export interface MediaFile {
  id: string;
  personId: string;
  fileName: string;
  filePath: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS persons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
    birth_date TEXT,
    death_date TEXT,
    birth_place TEXT,
    death_place TEXT,
    is_alive INTEGER NOT NULL DEFAULT 1,
    bio TEXT,
    photo_path TEXT,
    nickname TEXT,
    father_id TEXT,
    mother_id TEXT,
    spouse_id TEXT,
    spouse_ids TEXT NOT NULL DEFAULT '[]',
    child_ids TEXT NOT NULL DEFAULT '[]',
    generation INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (father_id) REFERENCES persons(id),
    FOREIGN KEY (mother_id) REFERENCES persons(id)
  );

  CREATE INDEX IF NOT EXISTS idx_persons_father ON persons(father_id);
  CREATE INDEX IF NOT EXISTS idx_persons_mother ON persons(mother_id);
  CREATE INDEX IF NOT EXISTS idx_persons_generation ON persons(generation);

  CREATE TABLE IF NOT EXISTS marriages (
    id TEXT PRIMARY KEY,
    husband_id TEXT NOT NULL,
    wife_id TEXT NOT NULL,
    marriage_date TEXT,
    marriage_place TEXT,
    divorce_date TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (husband_id) REFERENCES persons(id),
    FOREIGN KEY (wife_id) REFERENCES persons(id)
  );

  CREATE INDEX IF NOT EXISTS idx_marriages_husband ON marriages(husband_id);
  CREATE INDEX IF NOT EXISTS idx_marriages_wife ON marriages(wife_id);

  CREATE TABLE IF NOT EXISTS media_files (
    id TEXT PRIMARY KEY,
    person_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (person_id) REFERENCES persons(id)
  );

  CREATE INDEX IF NOT EXISTS idx_media_person ON media_files(person_id);
`;

export function initDatabase(): Promise<SQLiteDBConnection> {
  if (db) return Promise.resolve(db);
  if (initPromise) return initPromise;

  initPromise = (async (): Promise<SQLiteDBConnection> => {
    const sqliteConnection = new SQLiteConnection(CapacitorSQLite);

    if (Capacitor.getPlatform() === 'web') {
      await sqliteConnection.initWebStore();
    }

    let connection: SQLiteDBConnection;
    try {
      const isConn = await sqliteConnection.isConnection(DB_NAME, false);
      if (isConn.result) {
        connection = await sqliteConnection.retrieveConnection(DB_NAME, false);
      } else {
        connection = await sqliteConnection.createConnection(
          DB_NAME,
          false,
          'no-encryption',
          DB_VERSION,
          false
        );
      }
    } catch {
      connection = await sqliteConnection.createConnection(
        DB_NAME,
        false,
        'no-encryption',
        DB_VERSION,
        false
      );
    }

    await connection.open();
    // Drop old tables to reset data as requested (one-time reset for schema change)
    try {
      // Check if schema needs reset (if spouse_ids exists but spouse_id doesn't)
      const res = await connection.query("PRAGMA table_info(persons)");
      const columns = res.values?.map((v: any) => v.name) || [];
      if (columns.includes('spouse_ids') && !columns.includes('spouse_id')) {
        await connection.execute("DROP TABLE IF EXISTS persons; DROP TABLE IF EXISTS marriages; DROP TABLE IF EXISTS media_files;");
      }
    } catch (e) {
      console.error("Migration check failed", e);
    }
    
    await connection.execute(SCHEMA);
    // Migrasi database lama: tambahkan daftar pasangan tanpa menghapus data.
    try {
      const columns = (await connection.query('PRAGMA table_info(persons)')).values?.map((v: any) => v.name) || [];
      if (!columns.includes('spouse_ids')) {
        await connection.execute("ALTER TABLE persons ADD COLUMN spouse_ids TEXT NOT NULL DEFAULT '[]'");
        if (columns.includes('spouse_id')) {
          await connection.run("UPDATE persons SET spouse_ids = CASE WHEN spouse_id IS NULL OR spouse_id = '' THEN '[]' ELSE json_array(spouse_id) END");
        }
      }
    } catch (error) {
      console.warn('Multi-pasangan migration skipped:', error);
    }

    // Seed a small starter family on a fresh installation so the chart is
    // immediately useful. Existing databases are left untouched.
    const personCount = await connection.query('SELECT COUNT(*) as count FROM persons');
    if (Number(personCount.values?.[0]?.count || 0) === 0) {
      const now = new Date().toISOString();
      const starterPersons = [
        { id: 'seed-satrio', name: 'Satrio', gender: 'male', fatherId: 'seed-salekan', motherId: 'seed-jujuk', spouseId: 'seed-sherly', children: [] },
        { id: 'seed-sherly', name: 'Sherly', gender: 'female', fatherId: 'seed-sugiarto', motherId: 'seed-ririn', spouseId: 'seed-satrio', children: [] },
        { id: 'seed-salekan', name: 'Salekan', gender: 'male', spouseId: 'seed-jujuk', children: ['seed-satrio'] },
        { id: 'seed-jujuk', name: 'Jujuk', gender: 'female', spouseId: 'seed-salekan', children: ['seed-satrio'] },
        { id: 'seed-sugiarto', name: 'Sugiarto', gender: 'male', spouseId: 'seed-ririn', children: ['seed-sherly'] },
        { id: 'seed-ririn', name: 'Ririn', gender: 'female', spouseId: 'seed-sugiarto', children: ['seed-sherly'] }
      ];

      for (const person of starterPersons) {
        const parentIds = [person.fatherId, person.motherId].filter(Boolean);
        await connection.run(
          `INSERT INTO persons (id, name, gender, is_alive, father_id, mother_id, spouse_id, child_ids, generation, created_at, updated_at)
           VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`,
          [
            person.id,
            person.name,
            person.gender,
            person.fatherId || null,
            person.motherId || null,
            person.spouseId || null,
            JSON.stringify(person.children),
            parentIds.length ? 1 : 0,
            now,
            now
          ]
        );
      }
    }

    db = connection;
    return connection;
  })();

  return initPromise;
}

export function getDb(): SQLiteDBConnection | null {
  return db;
}

export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
  }
}

export function mapPersonRow(row: any): Person {
  return {
    id: row.id,
    name: row.name,
    gender: row.gender,
    birthDate: row.birth_date,
    deathDate: row.death_date,
    birthPlace: row.birth_place,
    deathPlace: row.death_place,
    isAlive: row.is_alive !== 0,
    bio: row.bio,
    photoPath: row.photo_path,
    nickname: row.nickname,
    fatherId: row.father_id,
    motherId: row.mother_id,
    spouseId: row.spouse_id,
    spouseIds: JSON.parse(row.spouse_ids || (row.spouse_id ? `["${row.spouse_id}"]` : '[]')),
    childIds: JSON.parse(row.child_ids || '[]'),
    generation: row.generation,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapMarriageRow(row: any): Marriage {
  return {
    id: row.id,
    husbandId: row.husband_id,
    wifeId: row.wife_id,
    marriageDate: row.marriage_date,
    marriagePlace: row.marriage_place,
    divorceDate: row.divorce_date,
    createdAt: row.created_at
  };
}