import { getAllPersons, getMarriagesByPerson, getMediaFiles } from './repository';
import { INSERT_PERSON_SQL, personInsertValues, type Person, type Marriage } from './database';
import { normalizeBackupPersons } from './familyRules';
import type { capSQLiteSet } from '@capacitor-community/sqlite';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';

export interface MediaFile {
  id: string;
  personId: string;
  fileName: string;
  filePath: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface BackupData {
  version: number;
  exportedAt: string;
  persons: Person[];
  marriages: Marriage[];
  mediaFiles: MediaFile[];
}

export async function exportToJson(): Promise<string> {
  const persons = await getAllPersons();
  const allMarriages: Marriage[] = [];
  const allMediaFiles: MediaFile[] = [];

  for (const person of persons) {
    const marriages = await getMarriagesByPerson(person.id);
    allMarriages.push(...marriages);
    const mediaFiles = await getMediaFiles(person.id);
    allMediaFiles.push(...mediaFiles);
  }

  const uniqueMarriages = Array.from(new Map(allMarriages.map(m => [m.id, m])).values());
  const uniqueMediaFiles = Array.from(new Map(allMediaFiles.map(m => [m.id, m])).values());

  const backup: BackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    persons,
    marriages: uniqueMarriages,
    mediaFiles: uniqueMediaFiles
  };

  return JSON.stringify(backup, null, 2);
}

export async function saveBackupToFile(): Promise<string> {
  const json = await exportToJson();
  const fileName = `silsilah-backup-${new Date().toISOString().split('T')[0]}.json`;
  
  if (Capacitor.getPlatform() === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return fileName;
  } else {
    // `path` hanya nama file: folder induk sudah ditentukan oleh `directory`.
    // (Dulu path berisi "DOCUMENTS/nama.json" sehingga muncul galat "Parent folder doesn't exist".)
    let written;
    try {
      written = await Filesystem.writeFile({
        path: fileName, data: json, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true,
      });
    } catch {
      // Izin Documents ditolak/tidak tersedia: tulis ke cache, pengguna tetap bisa menyimpan lewat menu bagikan.
      written = await Filesystem.writeFile({
        path: fileName, data: json, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true,
      });
    }

    await Share.share({
      title: 'Backup Silsilah Keluarga',
      text: `Backup tanggal ${new Date().toLocaleDateString('id-ID')}`,
      files: [written.uri], // Share butuh URI hasil tulis, bukan path buatan sendiri
      dialogTitle: 'Simpan atau bagikan backup',
    });

    return fileName;
  }
}

type ImportResult = { success: boolean; message: string; stats?: { persons: number; marriages: number; mediaFiles: number } };

/** Periksa satu baris dari file cadangan; isi nilai yang tidak ada di cadangan versi lama. */
function coercePerson(raw: any, index: number, now: string): Person {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) throw new Error(`Anggota ke-${index + 1} tidak punya ID.`);
  if (typeof raw.name !== 'string' || !raw.name.trim()) throw new Error(`Anggota ke-${index + 1} tidak punya nama.`);
  if (raw.gender !== 'male' && raw.gender !== 'female') throw new Error(`${raw.name}: jenis kelamin tidak valid.`);
  const spouseIds: string[] = Array.isArray(raw.spouseIds) ? raw.spouseIds : raw.spouseId ? [raw.spouseId] : [];
  return {
    id: raw.id, name: raw.name.trim(), gender: raw.gender,
    nickname: raw.nickname || undefined,
    birthDate: raw.birthDate || undefined, deathDate: raw.deathDate || undefined,
    birthPlace: raw.birthPlace || undefined, deathPlace: raw.deathPlace || undefined,
    isAlive: typeof raw.isAlive === 'boolean' ? raw.isAlive : !raw.deathDate,
    bio: raw.bio || undefined, photoPath: raw.photoPath || undefined,
    fatherId: raw.fatherId || undefined, motherId: raw.motherId || undefined,
    spouseIds, childIds: [], generation: 0,
    createdAt: raw.createdAt || now, updatedAt: raw.updatedAt || now,
  };
}

export async function importFromJson(jsonString: string): Promise<ImportResult> {
  try {
    const backup = JSON.parse(jsonString) as BackupData;

    if (!backup.persons || !Array.isArray(backup.persons)) {
      return { success: false, message: 'Format backup tidak valid: data persons tidak ditemukan' };
    }

    // Semua pemeriksaan dilakukan SEBELUM data lama disentuh.
    const now = new Date().toISOString();
    const { persons, repairs } = normalizeBackupPersons(backup.persons.map((p, i) => coercePerson(p, i, now)));
    const known = new Set(persons.map(p => p.id));
    const marriages = (backup.marriages || []).filter(m => known.has(m.husbandId) && known.has(m.wifeId));
    const mediaFiles = (backup.mediaFiles || []).filter(m => known.has(m.personId));

    const set: capSQLiteSet[] = [
      // Plugin native mewajibkan kunci `values` di setiap pernyataan (galat "no value for values"),
      // jadi DELETE tanpa parameter diberi parameter semu.
      { statement: 'DELETE FROM media_files WHERE 1 = ?', values: [1] },
      { statement: 'DELETE FROM marriages WHERE 1 = ?', values: [1] },
      { statement: 'DELETE FROM persons WHERE 1 = ?', values: [1] },
      // persons sudah terurut: orang tua lebih dulu daripada anak
      ...persons.map(p => ({ statement: INSERT_PERSON_SQL, values: personInsertValues(p) })),
      ...marriages.map(m => ({
        statement: `INSERT INTO marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
        values: [m.id, m.husbandId, m.wifeId, m.marriageDate || null, m.marriagePlace || null, m.divorceDate || null, m.createdAt || now],
      })),
      ...mediaFiles.map(m => ({
        statement: `INSERT INTO media_files (id, person_id, file_name, file_path, mime_type, size, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
        values: [m.id, m.personId, m.fileName, m.filePath, m.mimeType, m.size, m.createdAt || now],
      })),
    ];

    const { initDatabase } = await import('./database');
    const db = await initDatabase();
    // Satu transaksi: kalau satu baris gagal, data lama tetap utuh.
    await db.executeSet(set, true);

    return {
      success: true,
      message: repairs ? `Import berhasil (${repairs} rujukan rusak diperbaiki)` : 'Import berhasil',
      stats: { persons: persons.length, marriages: marriages.length, mediaFiles: mediaFiles.length },
    };
  } catch (error) {
    return { success: false, message: `Import gagal: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

export async function pickAndImportBackup(): Promise<{ success: boolean; message: string; stats?: { persons: number; marriages: number; mediaFiles: number } }> {
  if (Capacitor.getPlatform() === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) {
          resolve({ success: false, message: 'Tidak ada file dipilih' });
          return;
        }
        const text = await file.text();
        const result = await importFromJson(text);
        resolve({ success: result.success, message: result.message, stats: result.stats });
      };
      input.click();
    });
  } else {
    try {
      const result = await Filesystem.readdir({ path: '', directory: Directory.Documents });
      const jsonFiles = result.files.filter(f => f.name.endsWith('.json'));

      if (jsonFiles.length === 0) {
        return { success: false, message: 'Tidak ada file backup ditemukan di folder Documents' };
      }

      const latestFile = jsonFiles.sort((a, b) => b.name.localeCompare(a.name))[0];
      const fileContent = await Filesystem.readFile({
        path: latestFile.name,
        directory: Directory.Documents,
        encoding: Encoding.UTF8
      });

      const importResult = await importFromJson(fileContent.data as string);
      return { success: importResult.success, message: importResult.message, stats: importResult.stats };
    } catch (error) {
      return { success: false, message: `Gagal membaca file: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
  }
}