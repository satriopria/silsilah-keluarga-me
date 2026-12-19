import { describe, it, expect } from 'vitest';
import { baseScale, centeredOffset, clampOffset, cropRect, zoomAround } from './imageTools';

const BOX = 300;

describe('imageTools: hitungan potong', () => {
  it('skala dasar membuat sisi terpendek memenuhi kotak', () => {
    expect(baseScale(4000, 3000, BOX)).toBeCloseTo(0.1);
    expect(baseScale(600, 1200, BOX)).toBeCloseTo(0.5);
  });

  it('posisi awal di tengah: kotak melihat bagian tengah gambar', () => {
    const s = baseScale(4000, 3000, BOX); // 0.1 → gambar 400x300 di kotak 300x300
    const o = centeredOffset(4000, 3000, BOX, s);
    expect(o.y).toBeCloseTo(0);
    expect(o.x).toBeCloseTo(-50);
    const r = cropRect(o, BOX, s);
    expect(r.size).toBeCloseTo(3000);
    expect(r.sx).toBeCloseTo(500); // (4000-3000)/2
    expect(r.sy).toBeCloseTo(0);
  });

  it('geser dibatasi: tidak pernah ada ruang kosong di dalam kotak', () => {
    const s = baseScale(4000, 3000, BOX);
    expect(clampOffset({ x: 50, y: 50 }, 4000, 3000, BOX, s)).toEqual({ x: 0, y: 0 });
    const far = clampOffset({ x: -9999, y: -9999 }, 4000, 3000, BOX, s);
    expect(far.x).toBeCloseTo(BOX - 4000 * s); // -100
    expect(far.y).toBeCloseTo(0);              // tinggi pas, tidak bisa bergeser
  });

  it('zoom di titik pusat menjaga titik itu tetap di tempatnya', () => {
    const s = baseScale(2000, 2000, BOX);
    const o = centeredOffset(2000, 2000, BOX, s);
    const before = { x: (150 - o.x) / s, y: (150 - o.y) / s }; // titik gambar di pusat kotak
    const o2 = zoomAround(o, s, s * 2, 150, 150, 2000, 2000, BOX);
    const after = { x: (150 - o2.x) / (s * 2), y: (150 - o2.y) / (s * 2) };
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('semakin diperbesar, area yang dipotong semakin kecil', () => {
    const s = baseScale(2000, 2000, BOX);
    const o = centeredOffset(2000, 2000, BOX, s);
    const o2 = zoomAround(o, s, s * 4, 150, 150, 2000, 2000, BOX);
    expect(cropRect(o2, BOX, s * 4).size).toBeCloseTo(cropRect(o, BOX, s).size / 4);
  });
});
