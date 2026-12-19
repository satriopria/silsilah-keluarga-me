import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@capacitor-community/sqlite', async () => (await import('../test/sqliteShim')).createSqliteMock());

type Repo = typeof import('./repository');
type Dbm = typeof import('./database');
type Exp = typeof import('./export');
let repo: Repo, dbm: Dbm, exp: Exp;

const base = { isAlive: true, gender: 'male' as const };
const add = (name: string, extra: Record<string, unknown> = {}) =>
  repo.createPerson({ ...base, name, ...extra } as Parameters<Repo['createPerson']>[0]);
const rows = async () => (await (await dbm.initDatabase()).query('SELECT * FROM persons ORDER BY name')).values as any[];
const byName = async (name: string) => (await repo.getAllPersons()).find(p => p.name === name)!;

beforeEach(async () => {
  vi.resetModules(); // database baru (in-memory) untuk setiap tes
  dbm = await import('./database');
  repo = await import('./repository');
  exp = await import('./export');
  await dbm.initDatabase();
});

describe('sanity: foreign key benar-benar aktif di tes ini', () => {
  it('menolak father_id yang tidak ada (galat asli di HP)', async () => {
    const db = await dbm.initDatabase();
    await expect(
      db.run(`INSERT INTO persons (id,name,gender,father_id,created_at,updated_at) VALUES ('x','X','male','tidak-ada','t','t')`)
    ).rejects.toThrow(/FOREIGN KEY/i);
  });
  it('string kosong juga ditolak: inilah penyebab umum galat FK', async () => {
    const db = await dbm.initDatabase();
    await expect(
      db.run(`INSERT INTO persons (id,name,gender,father_id,created_at,updated_at) VALUES ('x','X','male','','t','t')`)
    ).rejects.toThrow(/FOREIGN KEY/i);
  });
});

describe('seed', () => {
  it('memasukkan 6 orang tanpa melanggar foreign key (orang tua lebih dulu)', async () => {
    const all = await repo.getAllPersons();
    expect(all.map(p => p.name).sort()).toEqual(['Jujuk', 'Ririn', 'Salekan', 'Satrio', 'Sherly', 'Sugiarto']);
  });
  it('pasangan dan anak terbaca benar dari data seed', async () => {
    const satrio = await byName('Satrio');
    const sherly = await byName('Sherly');
    expect(satrio.spouseIds).toEqual([sherly.id]);
    expect(sherly.spouseIds).toEqual([satrio.id]);
    expect((await byName('Salekan')).childIds).toEqual([satrio.id]);
    expect(satrio.generation).toBe(1);
  });
});

describe('tambah anggota', () => {
  it('tanpa orang tua: string kosong, spasi, dan undefined menjadi NULL', async () => {
    await add('Rina', { fatherId: '', motherId: '   ', spouseIds: [], childIds: [] });
    const row = (await rows()).find(r => r.name === 'Rina');
    expect(row.father_id).toBeNull();
    expect(row.mother_id).toBeNull();
    expect(row.nickname).toBeNull();
    expect(row.generation).toBe(0);
  });

  it('ayah/ibu yang tidak ada: ditolak dengan pesan jelas dan TIDAK ada baris tertulis', async () => {
    const before = (await rows()).length;
    await expect(add('Rina', { fatherId: 'tidak-ada' })).rejects.toThrow(/Ayah tidak ditemukan/);
    expect((await rows()).length).toBe(before);
  });

  it('ayah harus laki-laki, ibu harus perempuan, dan tidak boleh orang yang sama', async () => {
    const jujuk = await byName('Jujuk');
    const salekan = await byName('Salekan');
    await expect(add('A', { fatherId: jujuk.id })).rejects.toThrow(/bukan laki-laki/);
    await expect(add('B', { motherId: salekan.id })).rejects.toThrow(/bukan perempuan/);
  });

  it('memakai ID dari pemanggil (supaya foto dan orangnya memakai ID yang sama)', async () => {
    const p = await add('Foto', { id: 'id-dari-form', photoPath: 'file://family_photos/id-dari-form_1.jpg' });
    expect(p.id).toBe('id-dari-form');
  });

  it('dengan ayah dan ibu: generasi dihitung, daftar anak orang tua ikut terisi', async () => {
    const salekan = await byName('Salekan');
    const jujuk = await byName('Jujuk');
    const adik = await add('Adik Satrio', { fatherId: salekan.id, motherId: jujuk.id });
    expect(adik.generation).toBe(1);
    expect((await byName('Salekan')).childIds).toContain(adik.id);
    expect((await byName('Jujuk')).childIds).toContain(adik.id);
  });

  it('nama kosong ditolak', async () => {
    await expect(add('   ')).rejects.toThrow(/Nama wajib diisi/);
  });
});

describe('ubah anggota: tidak ada tautan basi', () => {
  it('mengganti ayah memindahkan anak dari ayah lama ke ayah baru', async () => {
    const salekan = await byName('Salekan');
    const sugiarto = await byName('Sugiarto');
    const satrio = await byName('Satrio');
    await repo.updatePerson(satrio.id, { fatherId: sugiarto.id });
    expect((await byName('Salekan')).childIds).not.toContain(satrio.id);
    expect((await byName('Sugiarto')).childIds).toContain(satrio.id);
    expect(salekan.id).not.toBe(sugiarto.id);
  });

  it('mengosongkan ayah (string kosong) melepas tautan', async () => {
    const satrio = await byName('Satrio');
    await repo.updatePerson(satrio.id, { fatherId: '' });
    const after = await byName('Satrio');
    expect(after.fatherId).toBeUndefined();
    expect((await byName('Salekan')).childIds).not.toContain(satrio.id);
  });

  it('memilih anak mengisi ayah (laki-laki) atau ibu (perempuan) pada baris anak', async () => {
    const budi = await add('Budi', {});
    const siti = await add('Siti', { gender: 'female' });
    const anak = await add('Anak');
    await repo.updatePerson(budi.id, { childIds: [anak.id] });
    await repo.updatePerson(siti.id, { childIds: [anak.id] });
    const after = await byName('Anak');
    expect(after.fatherId).toBe(budi.id);
    expect(after.motherId).toBe(siti.id);
    expect(after.generation).toBe(1);
  });

  it('anak yang sudah punya ayah lain ditolak dengan pesan jelas', async () => {
    const budi = await add('Budi', {});
    const satrio = await byName('Satrio');
    await expect(repo.updatePerson(budi.id, { childIds: [satrio.id] })).rejects.toThrow(/sudah punya ayah \(Salekan\)/);
  });

  it('menghapus anak dari daftar melepas penunjuk orang tuanya', async () => {
    const salekan = await byName('Salekan');
    await repo.updatePerson(salekan.id, { childIds: [] });
    expect((await byName('Satrio')).fatherId).toBeUndefined();
  });

  it('lingkaran keturunan ditolak', async () => {
    const salekan = await byName('Salekan');
    const satrio = await byName('Satrio');
    await expect(repo.updatePerson(salekan.id, { fatherId: satrio.id })).rejects.toThrow(/leluhur dirinya sendiri/);
  });

  it('pasangan selalu dua arah, termasuk saat dilepas', async () => {
    const budi = await add('Budi', {});
    const siti = await add('Siti', { gender: 'female' });
    await repo.updatePerson(budi.id, { spouseIds: [siti.id] });
    expect((await byName('Siti')).spouseIds).toEqual([budi.id]);
    await repo.updatePerson(budi.id, { spouseIds: [] });
    expect((await byName('Siti')).spouseIds).toEqual([]);
    expect((await byName('Siti')).spouseId).toBeUndefined();
  });

  it('banyak pasangan (menikah ulang) didukung', async () => {
    const budi = await add('Budi', {});
    const s1 = await add('S1', { gender: 'female' });
    const s2 = await add('S2', { gender: 'female' });
    await repo.updatePerson(budi.id, { spouseIds: [s1.id, s2.id] });
    expect((await byName('Budi')).spouseIds).toEqual([s1.id, s2.id]);
    expect((await byName('S2')).spouseIds).toEqual([budi.id]);
  });

  it('yang masih hidup tidak menyimpan tanggal wafat', async () => {
    const budi = await add('Budi', { isAlive: false, deathDate: '2020-01-01', deathPlace: 'Kediri' });
    expect(budi.deathDate).toBe('2020-01-01');
    const hidup = await repo.updatePerson(budi.id, { isAlive: true });
    expect(hidup!.deathDate).toBeUndefined();
  });
});

describe('hapus anggota', () => {
  it('menghapus orang tua yang punya anak tidak melanggar foreign key', async () => {
    const salekan = await byName('Salekan');
    await expect(repo.deletePerson(salekan.id)).resolves.toBeUndefined();
    const satrio = await byName('Satrio');
    expect(satrio.fatherId).toBeUndefined();
    expect(satrio.motherId).toBeDefined();
    expect((await byName('Jujuk')).spouseIds).toEqual([]);
  });

  it('menghapus orang yang punya pernikahan dan media tidak melanggar foreign key', async () => {
    const satrio = await byName('Satrio');
    const sherly = await byName('Sherly');
    await repo.createMarriage({ husbandId: satrio.id, wifeId: sherly.id, marriageDate: '2020-01-01' });
    await repo.addMediaFile({ personId: satrio.id, fileName: 'a.jpg', filePath: 'x', mimeType: 'image/jpeg', size: 1 });
    await expect(repo.deletePerson(satrio.id)).resolves.toBeUndefined();
    expect(await repo.getMarriagesByPerson(sherly.id)).toEqual([]);
    expect(await repo.getMediaFiles(satrio.id)).toEqual([]);
  });

  it('menghapus ID yang tidak ada tidak melempar galat', async () => {
    await expect(repo.deletePerson('tidak-ada')).resolves.toBeUndefined();
  });
});

describe('relasi yang dibaca layar detail', () => {
  it('getSpouses/getChildren/getSiblings berasal dari data dasar', async () => {
    const salekan = await byName('Salekan');
    const jujuk = await byName('Jujuk');
    const adik = await add('Adik', { fatherId: salekan.id, motherId: jujuk.id });
    const satrio = await byName('Satrio');
    expect((await repo.getSpouses(salekan.id)).map(p => p.name)).toEqual(['Jujuk']);
    expect((await repo.getChildren(salekan.id)).map(p => p.name).sort()).toEqual(['Adik', 'Satrio']);
    expect((await repo.getSiblings(satrio.id)).map(p => p.id)).toEqual([adik.id]);
  });
});

describe('backup: ekspor lalu impor', () => {
  it('menyimpan status wafat, panggilan, dan pasangan (dulu hilang saat impor)', async () => {
    const budi = await add('Budi', { nickname: 'Bud', isAlive: false, deathDate: '2001-02-03', birthDate: '1950-01-01' });
    const siti = await add('Siti', { gender: 'female' });
    await repo.updatePerson(budi.id, { spouseIds: [siti.id] });
    const json = await exp.exportToJson();

    vi.resetModules();
    dbm = await import('./database');
    repo = await import('./repository');
    exp = await import('./export');
    await dbm.initDatabase();
    const result = await exp.importFromJson(json);
    expect(result.success).toBe(true);
    const back = await byName('Budi');
    expect(back.isAlive).toBe(false);
    expect(back.nickname).toBe('Bud');
    expect(back.deathDate).toBe('2001-02-03');
    expect(back.spouseIds).toEqual([(await byName('Siti')).id]);
  });

  it('anak yang tertulis sebelum orang tuanya di file tetap bisa diimpor', async () => {
    const json = JSON.stringify({
      version: 1, exportedAt: 't', marriages: [], mediaFiles: [],
      persons: [
        { id: 'anak', name: 'Anak', gender: 'male', fatherId: 'ayah', createdAt: 't', updatedAt: 't' },
        { id: 'ayah', name: 'Ayah', gender: 'male', createdAt: 't', updatedAt: 't' },
      ],
    });
    const result = await exp.importFromJson(json);
    expect(result.success).toBe(true);
    expect((await byName('Anak')).fatherId).toBe('ayah');
    expect((await byName('Anak')).generation).toBe(1);
  });

  it('rujukan ke orang yang tidak ada diperbaiki, bukan menggagalkan impor', async () => {
    const json = JSON.stringify({
      persons: [{ id: 'a', name: 'A', gender: 'male', fatherId: 'hilang', createdAt: 't', updatedAt: 't' }],
    });
    const result = await exp.importFromJson(json);
    expect(result.success).toBe(true);
    expect(result.message).toMatch(/diperbaiki/);
    expect((await byName('A')).fatherId).toBeUndefined();
  });

  it('file rusak membatalkan impor dan data lama tetap utuh', async () => {
    const before = (await rows()).length;
    const result = await exp.importFromJson(JSON.stringify({ persons: [{ id: 'a', name: '', gender: 'male' }] }));
    expect(result.success).toBe(false);
    expect((await rows()).length).toBe(before);
  });
});

describe('pasangan cerai', () => {
  const pair = async () => {
    const a = await add('Suami');
    const b = await add('Istri', { gender: 'female' });
    await repo.updatePerson(a.id, { spouseIds: [b.id] });
    return { a, b };
  };

  it('ditandai di kedua sisi dan tetap berstatus pasangan', async () => {
    const { a, b } = await pair();
    await repo.updatePerson(a.id, { divorcedIds: [b.id] });
    const [sa, sb] = [await byName('Suami'), await byName('Istri')];
    expect(sa.divorcedIds).toEqual([b.id]);
    expect(sb.divorcedIds).toEqual([a.id]);
    expect(sa.spouseIds).toEqual([b.id]);
    expect(sb.spouseIds).toEqual([a.id]);
  });

  it('bisa dibatalkan dari sisi mana pun', async () => {
    const { a, b } = await pair();
    await repo.updatePerson(a.id, { divorcedIds: [b.id] });
    await repo.updatePerson(b.id, { divorcedIds: [] });
    expect((await byName('Suami')).divorcedIds).toEqual([]);
    expect((await byName('Istri')).divorcedIds).toEqual([]);
  });

  it('mengubah data lain tidak menghapus status cerai', async () => {
    const { a, b } = await pair();
    await repo.updatePerson(a.id, { divorcedIds: [b.id] });
    await repo.updatePerson(a.id, { name: 'Suami Baru' });
    expect((await byName('Suami Baru')).divorcedIds).toEqual([b.id]);
  });

  it('cerai hanya berlaku untuk pasangan: id lain diabaikan', async () => {
    const { a } = await pair();
    const c = await add('Orang Lain');
    await repo.updatePerson(a.id, { divorcedIds: [c.id] });
    expect((await byName('Suami')).divorcedIds).toEqual([]);
  });

  it('melepas pasangan atau menghapus orangnya membersihkan status cerai', async () => {
    const { a, b } = await pair();
    await repo.updatePerson(a.id, { divorcedIds: [b.id] });
    await repo.updatePerson(a.id, { spouseIds: [] });
    expect((await byName('Istri')).divorcedIds).toEqual([]);
    await repo.updatePerson(a.id, { spouseIds: [b.id], divorcedIds: [b.id] });
    await repo.deletePerson(b.id);
    expect((await byName('Suami')).divorcedIds).toEqual([]);
  });

  it('ikut tersimpan lewat ekspor lalu impor', async () => {
    const { a, b } = await pair();
    await repo.updatePerson(a.id, { divorcedIds: [b.id] });
    const json = await exp.exportToJson();
    await exp.importFromJson(json);
    expect((await byName('Suami')).divorcedIds).toEqual([b.id]);
    expect((await byName('Istri')).divorcedIds).toEqual([a.id]);
  });
});

describe('alamat', () => {
  it('tersimpan apa adanya (dirapikan), kosong menjadi NULL, dan bisa diubah', async () => {
    await add('Rina', { address: '  Jl. Mawar 3, Pare  ' });
    await add('Sita', { address: '   ' });
    expect((await byName('Rina')).address).toBe('Jl. Mawar 3, Pare');
    expect((await byName('Sita')).address).toBeUndefined();
    expect((await rows()).find(r => r.name === 'Sita').address).toBeNull();

    const rina = await byName('Rina');
    await repo.updatePerson(rina.id, { address: 'Dusun Krajan' } as any);
    expect((await byName('Rina')).address).toBe('Dusun Krajan');
    await repo.updatePerson(rina.id, { address: '' } as any);
    expect((await byName('Rina')).address).toBeUndefined();
  });

  it('ikut backup: ekspor lalu impor mengembalikan alamat', async () => {
    await add('Rina', { address: 'Jl. Mawar 3' });
    const json = await exp.exportToJson();
    await repo.createPerson({ ...base, name: 'Lain' } as any);
    await exp.importFromJson(json);
    expect((await byName('Rina')).address).toBe('Jl. Mawar 3');
  });
});
