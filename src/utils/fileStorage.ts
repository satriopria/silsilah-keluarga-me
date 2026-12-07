import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';

const PHOTOS_DIR = 'family_photos';

export async function ensurePhotosDir(): Promise<void> {
  if (Capacitor.getPlatform() === 'web') return;

  try {
    await Filesystem.mkdir({
      path: PHOTOS_DIR,
      directory: Directory.Data,
      recursive: true
    });
  } catch (error) {
    // Directory might already exist
  }
}

export async function savePhoto(file: File, personId: string): Promise<string> {
  await ensurePhotosDir();

  const timestamp = Date.now();
  const extension = file.name.split('.').pop() || 'jpg';
  const fileName = `${personId}_${timestamp}.${extension}`;

  if (Capacitor.getPlatform() === 'web') {
    return URL.createObjectURL(file);
  }

  const base64 = await fileToBase64(file);

  await Filesystem.writeFile({
    path: `${PHOTOS_DIR}/${fileName}`,
    data: base64,
    directory: Directory.Data,
    // Tanpa `encoding`, Capacitor menganggap data sebagai base64 dan menulis berkas biner.
    // Dengan Encoding.UTF8 yang tertulis adalah teks base64-nya, sehingga foto tidak bisa dibaca.
    recursive: true
  });

  return `file://${PHOTOS_DIR}/${fileName}`;
}

export async function deletePhoto(filePath: string): Promise<void> {
  if (Capacitor.getPlatform() === 'web') {
    URL.revokeObjectURL(filePath);
    return;
  }

  const fileName = filePath.split('/').pop();
  if (!fileName) return;

  try {
    await Filesystem.deleteFile({
      path: `${PHOTOS_DIR}/${fileName}`,
      directory: Directory.Data
    });
  } catch (error) {
    console.warn('Failed to delete photo:', error);
  }
}

export async function getPhotoUrl(filePath: string): Promise<string> {
  if (Capacitor.getPlatform() === 'web') {
    return filePath;
  }

  if (filePath.startsWith('file://')) {
    const fileName = filePath.split('/').pop();
    if (!fileName) return '';

    try {
      const result = await Filesystem.readFile({
        path: `${PHOTOS_DIR}/${fileName}`,
        directory: Directory.Data
      });
      return `data:image/jpeg;base64,${result.data}`;
    } catch (error) {
      console.warn('Failed to read photo:', error);
      return '';
    }
  }

  return filePath;
}

export async function listPhotos(): Promise<string[]> {
  if (Capacitor.getPlatform() === 'web') return [];

  try {
    const result = await Filesystem.readdir({
      path: PHOTOS_DIR,
      directory: Directory.Data
    });
    return result.files.map(f => f.name);
  } catch (error) {
    return [];
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
  });
}

export async function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0] || null;
      resolve(file);
    };
    input.click();
  });
}

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  const maxSize = 10 * 1024 * 1024;
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

  if (!allowedTypes.includes(file.type)) {
    return { valid: false, error: 'Format file tidak didukung. Gunakan JPG, PNG, WebP, atau HEIC.' };
  }

  if (file.size > maxSize) {
    return { valid: false, error: 'Ukuran file terlalu besar. Maksimal 10 MB.' };
  }

  return { valid: true };
}