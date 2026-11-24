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
  photoPath?: string;
  fatherId?: string;
  motherId?: string;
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
    father_id TEXT,
    mother_id TEXT,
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
    try {
      await connection.execute("ALTER TABLE persons ADD COLUMN is_alive INTEGER NOT NULL DEFAULT 1");
    } catch {
      // Column already exists
    }
    await connection.execute(SCHEMA);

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
    fatherId: row.father_id,
    motherId: row.mother_id,
    spouseIds: JSON.parse(row.spouse_ids || '[]'),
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