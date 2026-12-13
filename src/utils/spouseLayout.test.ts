import { describe, it, expect } from 'vitest';
import { centerSpouses, type LayoutNode } from './spouseLayout';

const SEP = 100;
const node = (id: string, x: number, gender: string, extra: Partial<LayoutNode> = {}): LayoutNode => ({
  x, y: 0, depth: 0, data: { id, data: { gender } }, ...extra,
});

describe('centerSpouses', () => {
  it('menaruh perempuan dengan 2 pasangan di tengah, anak tetap di bawah pasangannya', () => {
    // family-chart: perempuan di x=0, pasangan berderet ke kiri (-100, -200)
    const imam = node('imam', -100, 'M');
    const arif = node('arif', -200, 'M');
    const dewi = node('dewi', 0, 'F', { spouses: [arif, imam] });
    const kidArif = node('ka', -150, 'F', { depth: 1, parent: dewi, data: { id: 'ka', data: { gender: 'F' }, rels: { parents: ['dewi', 'arif'] } } });
    centerSpouses([dewi, arif, imam, kidArif], SEP);

    expect(dewi.x).toBeGreaterThan(Math.min(arif.x, imam.x));
    expect(dewi.x).toBeLessThan(Math.max(arif.x, imam.x));
    const xs = [arif.x, dewi.x, imam.x].sort((a, b) => a - b);
    expect(xs[1] - xs[0]).toBe(SEP);
    expect(xs[2] - xs[1]).toBe(SEP);
    // titik gantung anak = tengah garis ke pasangan yang bersangkutan
    expect(kidArif.psx).toBe((arif.x + dewi.x) / 2);
    // anak bawaan (tanpa pasangan) digantung dari posisi baru Dewi
    expect(dewi.sx).toBe(dewi.x);
  });

  it('tidak mengubah orang dengan 0 atau 1 pasangan', () => {
    const sp = node('s', -100, 'M');
    const p = node('p', 0, 'F', { spouses: [sp] });
    const solo = node('q', 300, 'F');
    centerSpouses([p, sp, solo], SEP);
    expect([p.x, sp.x, solo.x]).toEqual([0, -100, 300]);
  });

  it('idempoten: dipanggil dua kali hasilnya sama', () => {
    const a = node('a', -200, 'M'), b = node('b', -100, 'M');
    const d = node('d', 0, 'F', { spouses: [a, b] });
    centerSpouses([d, a, b], SEP);
    const first = [d.x, a.x, b.x];
    centerSpouses([d, a, b], SEP);
    expect([d.x, a.x, b.x]).toEqual(first);
  });

  it('3 pasangan: orang di tengah blok, pasangan terjauh memakai sx kartunya sendiri', () => {
    const s = [node('a', -100, 'M'), node('b', -200, 'M'), node('c', -300, 'M')];
    const d = node('d', 0, 'F', { spouses: s });
    centerSpouses([d, ...s], SEP);
    const row = [...s, d].sort((p, q) => p.x - q.x);
    for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBe(SEP);
    const far = s.filter(sp => Math.abs(sp.x - d.x) > SEP);
    expect(far.length).toBe(1);
    expect(far[0].sx).toBe(far[0].x);
  });

  it('laki-laki dengan 2 pasangan juga di tengah', () => {
    const w1 = node('w1', 100, 'F'), w2 = node('w2', 200, 'F');
    const m = node('m', 0, 'M', { spouses: [w1, w2] });
    centerSpouses([m, w1, w2], SEP);
    const xs = [m.x, w1.x, w2.x].sort((p, q) => p - q);
    expect(m.x).toBe(xs[1]);
  });
});
