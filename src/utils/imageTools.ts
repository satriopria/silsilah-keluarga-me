/** Hasil foto dipotong persegi dan dikecilkan: cukup untuk kartu pohon dan detail, hemat penyimpanan. */
export const PHOTO_OUTPUT_PX = 480;
export const PHOTO_QUALITY = 0.8;
/** Batas ukuran berkas hasil; kualitas diturunkan bertahap bila terlewat. */
export const PHOTO_MAX_BYTES = 120 * 1024;

export interface Offset { x: number; y: number }

/** Skala dasar: sisi terpendek gambar tepat memenuhi kotak potong. */
export const baseScale = (imgW: number, imgH: number, box: number) => box / Math.min(imgW, imgH);

/** Geser dibatasi agar gambar selalu menutupi seluruh kotak potong. */
export function clampOffset(o: Offset, imgW: number, imgH: number, box: number, scale: number): Offset {
  const clamp = (v: number, size: number) => Math.min(0, Math.max(box - size * scale, v));
  return { x: clamp(o.x, imgW), y: clamp(o.y, imgH) };
}

/** Posisi awal: gambar di tengah kotak. */
export const centeredOffset = (imgW: number, imgH: number, box: number, scale: number): Offset =>
  clampOffset({ x: (box - imgW * scale) / 2, y: (box - imgH * scale) / 2 }, imgW, imgH, box, scale);

/** Perbesar/perkecil dengan titik pusat (cx, cy) di kotak tetap pada tempatnya. */
export function zoomAround(o: Offset, from: number, to: number, cx: number, cy: number,
  imgW: number, imgH: number, box: number): Offset {
  const k = to / from;
  return clampOffset({ x: cx - (cx - o.x) * k, y: cy - (cy - o.y) * k }, imgW, imgH, box, to);
}

/** Persegi pada gambar asli yang sedang terlihat di kotak potong. */
export function cropRect(o: Offset, box: number, scale: number) {
  return { sx: -o.x / scale, sy: -o.y / scale, size: box / scale };
}

/** Potong persegi dari `img` dan kecilkan ke `outPx`, hasilnya JPEG. */
export async function cropToJpeg(
  img: CanvasImageSource & { naturalWidth?: number },
  rect: { sx: number; sy: number; size: number },
  outPx = PHOTO_OUTPUT_PX,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = outPx; canvas.height = outPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Peramban tidak mendukung pemrosesan gambar.');
  ctx.fillStyle = '#fff'; // PNG transparan → latar putih (JPEG tidak punya transparansi)
  ctx.fillRect(0, 0, outPx, outPx);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.sx, rect.sy, rect.size, rect.size, 0, 0, outPx, outPx);

  const toBlob = (q: number) => new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Gagal membuat foto.'))), 'image/jpeg', q));
  let quality = PHOTO_QUALITY;
  let blob = await toBlob(quality);
  while (blob.size > PHOTO_MAX_BYTES && quality > 0.45) {
    quality -= 0.1;
    blob = await toBlob(quality);
  }
  return blob;
}

/** Muat berkas gambar; orientasi EXIF dihormati oleh peramban. */
export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve(img); };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak bisa dibuka. Coba format JPG atau PNG.'));
    };
    img.src = url;
  });
}
