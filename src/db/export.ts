import { getAllPersons, getMarriagesByPerson, getMediaFiles } from './repository';
import { type Person, type Marriage } from './database';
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
    const filePath = `${Directory.Documents}/${fileName}`;
    await Filesystem.writeFile({
      path: filePath,
      data: json,
      directory: Directory.Documents,
      encoding: Encoding.UTF8
    });
    
    await Share.share({
      title: 'Backup Silsilah Keluarga',
      text: `Backup otomatis tanggal ${new Date().toLocaleDateString('id-ID')}`,
      files: [filePath], // Use the actual file path instead of just filename
      dialogTitle: 'Simpan atau bagikan backup'
    });
    
    return fileName;
  }
}

export async function importFromJson(jsonString: string): Promise<{ success: boolean; message: string; stats?: { persons: number; marriages: number; mediaFiles: number } }> {
  try {
    const backup = JSON.parse(jsonString) as BackupData;

    if (!backup.persons || !Array.isArray(backup.persons)) {
      return { success: false, message: 'Format backup tidak valid: data persons tidak ditemukan' };
    }

    const { initDatabase } = await import('./database');
    const db = await initDatabase();

    // Remove BEGIN TRANSACTION, execute statements independently or handle in one execute call if possible. 
    // To be safe and simple, we will execute them sequentially.

    await db.run('DELETE FROM media_files');
    await db.run('DELETE FROM marriages');
    await db.run('DELETE FROM persons');

    for (const person of backup.persons) {
        await db.run(
          `INSERT INTO persons (id, name, gender, birth_date, death_date, birth_place, death_place, bio, photo_path, father_id, mother_id, spouse_id, child_ids, generation, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            person.id,
            person.name,
            person.gender,
            person.birthDate || null,
            person.deathDate || null,
            person.birthPlace || null,
            person.deathPlace || null,
            person.bio || null,
            person.photoPath || null,
            person.fatherId || null,
            person.motherId || null,
            person.spouseId || null,
            JSON.stringify(person.childIds),
            person.generation,
            person.createdAt,
            person.updatedAt
          ]
        );
      }

      for (const marriage of backup.marriages || []) {
        await db.run(
          `INSERT INTO marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [marriage.id, marriage.husbandId, marriage.wifeId, marriage.marriageDate || null, marriage.marriagePlace || null, marriage.divorceDate || null, marriage.createdAt]
        );
      }

      for (const media of backup.mediaFiles || []) {
        await db.run(
          `INSERT INTO media_files (id, person_id, file_name, file_path, mime_type, size, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [media.id, media.personId, media.fileName, media.filePath, media.mimeType, media.size, media.createdAt]
        );
      }

      return {
        success: true,
        message: 'Import berhasil',
        stats: {
          persons: backup.persons.length,
          marriages: backup.marriages?.length || 0,
          mediaFiles: backup.mediaFiles?.length || 0
        }
      };
    } catch (error) {
      throw error;
    }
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