/**
 * Pengganti @capacitor-community/sqlite untuk tes: SQLite SUNGGUHAN (node:sqlite) dengan
 * foreign key aktif, meniru perilaku plugin (run/query/execute/executeSet + transaksi).
 * Tujuannya: galat seperti "FOREIGN KEY constraint failed" muncul di tes, bukan di HP.
 */
import { createRequire } from 'node:module';

// Vite membuang awalan "node:" dari modul `node:sqlite` (bukan builtin klasik), jadi muat lewat require.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
type DatabaseSync = InstanceType<typeof DatabaseSync>;

type Row = Record<string, unknown>;
type SqlValue = string | number | null;
type SqlSet = { statement?: string; values?: unknown[] };

class Connection {
  constructor(readonly db: DatabaseSync) {}
  async open() { this.db.exec('PRAGMA foreign_keys = ON'); }
  async close() {}

  async execute(sql: string, transaction = true) {
    if (!transaction) { this.db.exec(sql); return { changes: { changes: 0 } }; }
    this.db.exec('BEGIN');
    try { this.db.exec(sql); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    return { changes: { changes: 0 } };
  }

  async run(sql: string, values: unknown[] = []) {
    const r = this.db.prepare(sql).run(...(values as SqlValue[]));
    return { changes: { changes: Number(r.changes) } };
  }

  async query(sql: string, values: unknown[] = []) {
    return { values: this.db.prepare(sql).all(...(values as SqlValue[])) as Row[] };
  }

  /** Seperti plugin: transaction=true membungkus semua dalam satu transaksi (rollback bila ada yang gagal). */
  async executeSet(set: SqlSet[], transaction = true) {
    if (transaction) this.db.exec('BEGIN');
    try {
      for (const { statement, values } of set) {
        if (!statement) continue;
        // Meniru plugin native Android: setiap item executeSet wajib punya `values` berisi array tak kosong.
        if (!Array.isArray(values) || values.length === 0) throw new Error('no value for values');
        if (values && values.length) this.db.prepare(statement).run(...(values as SqlValue[]));
        else this.db.exec(statement);
      }
      if (transaction) this.db.exec('COMMIT');
    } catch (e) {
      if (transaction) this.db.exec('ROLLBACK');
      throw e;
    }
    return { changes: { changes: 0 } };
  }
}

export function createSqliteMock() {
  const dbs = new Map<string, Connection>();
  class SQLiteConnection {
    constructor(_plugin: unknown) {}
    async initWebStore() {}
    // Selalu false: setiap modul database.ts yang baru mendapat database in-memory yang bersih.
    async isConnection(_name: string) { return { result: false }; }
    async retrieveConnection(name: string) { return dbs.get(name)!; }
    async createConnection(name: string) {
      const conn = new Connection(new DatabaseSync(':memory:'));
      dbs.set(name, conn);
      return conn;
    }
  }
  return { CapacitorSQLite: {}, SQLiteConnection, SQLiteDBConnection: class {} };
}
