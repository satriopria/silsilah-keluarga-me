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
  /** Alamat tempat tinggal (opsional); ikut membedakan orang bernama sama. */
  address?: string;
  isAlive: boolean;
  bio?: string;
  nickname?: string;
  photoPath?: string;
  fatherId?: string;
  motherId?: string;
  spouseId?: string;
  spouseIds: string[];
  /** Subset dari spouseIds: pasangan yang sudah bercerai (tetap tampil di pohon, garis putus-putus). */
  divorcedIds: string[];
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
    address TEXT,
    is_alive INTEGER NOT NULL DEFAULT 1,
    bio TEXT,
    photo_path TEXT,
    nickname TEXT,
    father_id TEXT,
    mother_id TEXT,
    spouse_id TEXT,
    spouse_ids TEXT NOT NULL DEFAULT '[]',
    divorced_ids TEXT NOT NULL DEFAULT '[]',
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

/**
 * Satu-satunya daftar kolom `persons`. INSERT dan UPDATE dibangun dari sini, sehingga
 * jumlah placeholder dan nilai tidak mungkin lagi tidak cocok.
 */
const PERSON_COLUMNS = [
  'id', 'name', 'nickname', 'gender', 'birth_date', 'death_date', 'birth_place', 'death_place', 'address',
  'is_alive', 'bio', 'photo_path', 'father_id', 'mother_id', 'spouse_id', 'spouse_ids', 'divorced_ids', 'child_ids',
  'generation', 'created_at', 'updated_at',
] as const;
type PersonColumn = (typeof PERSON_COLUMNS)[number];

export const INSERT_PERSON_SQL =
  `INSERT INTO persons (${PERSON_COLUMNS.join(', ')}) VALUES (${PERSON_COLUMNS.map(() => '?').join(', ')})`;

const UPDATABLE = PERSON_COLUMNS.filter(c => c !== 'id' && c !== 'created_at');
export const UPDATE_PERSON_SQL = `UPDATE persons SET ${UPDATABLE.map(c => `${c} = ?`).join(', ')} WHERE id = ?`;

/** Nilai untuk SQLite: teks kosong dan undefined selalu menjadi NULL, tidak pernah ''. */
function personRow(p: Person): Record<PersonColumn, string | number | null> {
  const t = (v?: string | null) => (v && v.trim() ? v : null);
  return {
    id: p.id,
    name: p.name,
    nickname: t(p.nickname),
    gender: p.gender,
    birth_date: t(p.birthDate),
    death_date: t(p.deathDate),
    birth_place: t(p.birthPlace),
    death_place: t(p.deathPlace),
    address: t(p.address),
    is_alive: p.isAlive ? 1 : 0,
    bio: t(p.bio),
    photo_path: t(p.photoPath),
    father_id: t(p.fatherId),
    mother_id: t(p.motherId),
    spouse_id: t(p.spouseIds[0] ?? p.spouseId),
    spouse_ids: JSON.stringify(p.spouseIds),
    divorced_ids: JSON.stringify(p.divorcedIds ?? []),
    child_ids: JSON.stringify(p.childIds),
    generation: p.generation,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}
export const personInsertValues = (p: Person) => PERSON_COLUMNS.map(c => personRow(p)[c]);
export const personUpdateValues = (p: Person) => [...UPDATABLE.map(c => personRow(p)[c]), p.id];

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
    // Foreign key harus aktif secara eksplisit (SQLite mematikannya secara bawaan).
    // `false` = di luar transaksi, karena PRAGMA ini diabaikan di dalam transaksi.
    await connection.execute('PRAGMA foreign_keys = ON;', false);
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
    // Migrasi database lama: kolom alamat.
    try {
      const columns = (await connection.query('PRAGMA table_info(persons)')).values?.map((v: any) => v.name) || [];
      if (!columns.includes('address')) {
        await connection.execute('ALTER TABLE persons ADD COLUMN address TEXT');
      }
    } catch (error) {
      console.warn('Address migration skipped:', error);
    }
    // Migrasi database lama: kolom status cerai.
    try {
      const columns = (await connection.query('PRAGMA table_info(persons)')).values?.map((v: any) => v.name) || [];
      if (!columns.includes('divorced_ids')) {
        await connection.execute("ALTER TABLE persons ADD COLUMN divorced_ids TEXT NOT NULL DEFAULT '[]'");
      }
    } catch (error) {
      console.warn('Divorce migration skipped:', error);
    }

    // Seed a small starter family on a fresh installation so the chart is
    // immediately useful. Existing databases are left untouched.
    const personCount = await connection.query('SELECT COUNT(*) as count FROM persons');
    if (Number(personCount.values?.[0]?.count || 0) === 0) {
      const now = new Date().toISOString();
      const mk = (id: string, name: string, gender: Person['gender'], extra: Partial<Person>): Person => ({
        id, name, gender, isAlive: true, spouseIds: [], divorcedIds: [], childIds: [], generation: 0, createdAt: now, updatedAt: now, ...extra,
      });
      // URUTAN PENTING: orang tua harus dimasukkan lebih dulu daripada anaknya,
      // kalau tidak foreign key father_id/mother_id gagal.
      const starterPersons: Person[] = [
        mk('seed-salekan', 'Salekan', 'male', { spouseIds: ['seed-jujuk'], childIds: ['seed-satrio'] }),
        mk('seed-jujuk', 'Jujuk', 'female', { spouseIds: ['seed-salekan'], childIds: ['seed-satrio'] }),
        mk('seed-sugiarto', 'Sugiarto', 'male', { spouseIds: ['seed-ririn'], childIds: ['seed-sherly'] }),
        mk('seed-ririn', 'Ririn', 'female', { spouseIds: ['seed-sugiarto'], childIds: ['seed-sherly'] }),
        mk('seed-satrio', 'Satrio', 'male', { fatherId: 'seed-salekan', motherId: 'seed-jujuk', spouseIds: ['seed-sherly'], generation: 1 }),
        mk('seed-sherly', 'Sherly', 'female', { fatherId: 'seed-sugiarto', motherId: 'seed-ririn', spouseIds: ['seed-satrio'], generation: 1 }),
      ];
      // Semuanya dalam satu transaksi: seed berhasil seluruhnya atau tidak sama sekali.
      await connection.executeSet(
        starterPersons.map(p => ({ statement: INSERT_PERSON_SQL, values: personInsertValues(p) })),
        true
      );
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
    initPromise = null;
  }
}

function parseIdList(raw: unknown): string[] {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  } catch {
    return [];
  }
}

export function mapPersonRow(row: any): Person {
  // Data lama: kolom spouse_ids berisi '[]' padahal spouse_id terisi. Gabungkan keduanya.
  const spouseIds = parseIdList(row.spouse_ids);
  if (row.spouse_id && !spouseIds.includes(row.spouse_id)) spouseIds.unshift(row.spouse_id);
  return {
    id: row.id,
    name: row.name,
    gender: row.gender,
    birthDate: row.birth_date ?? undefined,
    deathDate: row.death_date ?? undefined,
    birthPlace: row.birth_place ?? undefined,
    deathPlace: row.death_place ?? undefined,
    address: row.address ?? undefined,
    isAlive: row.is_alive !== 0,
    bio: row.bio ?? undefined,
    photoPath: row.photo_path ?? undefined,
    nickname: row.nickname ?? undefined,
    fatherId: row.father_id || undefined,
    motherId: row.mother_id || undefined,
    spouseId: spouseIds[0],
    spouseIds,
    divorcedIds: parseIdList(row.divorced_ids).filter(id => spouseIds.includes(id)),
    childIds: parseIdList(row.child_ids),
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