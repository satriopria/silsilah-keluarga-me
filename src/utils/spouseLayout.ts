/**
 * family-chart menaruh semua pasangan berderet di satu sisi, sehingga garis ke pasangan yang jauh
 * lewat di bawah kartu pasangan yang dekat. Di sini kartu orang tersebut dipindah ke tengah,
 * pasangan di kiri dan kanannya:   [pasangan A] [orang] [pasangan B]
 *
 * Slot kartu yang dipakai tetap sama dengan hasil family-chart (hanya urutannya ditukar), jadi
 * lebar pohon tidak berubah. Urutan kiri-ke-kanan mengikuti urutan anak yang dibuat family-chart
 * (anak dikelompokkan per pasangan), sehingga anak tetap berada di bawah pasangan orang tuanya.
 *
 * Dipanggil dari `chart.beforeUpdate`, yaitu setelah pohon dihitung dan sebelum digambar.
 * Hanya untuk tata letak vertikal.
 */
export interface LayoutNode {
  x: number;
  y: number;
  sx?: number;
  sy?: number;
  added?: boolean;
  is_ancestry?: boolean;
  depth: number;
  sibling?: boolean;
  psx?: number;
  psy?: number;
  parent?: LayoutNode | null;
  spouses?: LayoutNode[];
  data: { id?: string; data?: { gender?: string }; rels?: { parents?: string[] } };
  _spouseCentered?: boolean;
}

export function centerSpouses(tree: LayoutNode[], sep: number): void {
  for (const d of tree) {
    const spouses = d.spouses;
    if (d.added || d.is_ancestry || d._spouseCentered || !spouses || spouses.length < 2) continue;
    d._spouseCentered = true;

    const n = spouses.length;
    const female = d.data.data?.gender !== 'M';
    const side = female ? 1 : -1; // sisi tempat family-chart menaruh orang ini (perempuan di kanan)
    const center = d.x - (n / 2) * sep * side; // titik tengah blok n+1 kartu

    // Urutan kiri-ke-kanan pasangan = urutan kelompok anak dari family-chart.
    const ordered = female ? [...spouses].reverse() : [...spouses];
    const at = Math.floor(n / 2); // orang ini di tengah; pasangan terakhir (bila ganjil) di sisi kanan
    const row: LayoutNode[] = [...ordered.slice(0, at), d, ...ordered.slice(at)];
    row.forEach((node, i) => { node.x = center + (i - n / 2) * sep; });
    d.sx = d.x; // titik gantung anak bawaan (tanpa pasangan) ikut posisi baru orang ini
    d.sy = d.y;

    const beside = new Set([row[at - 1], row[at + 1]].filter(Boolean));
    for (const sp of spouses) {
      // Pasangan di sebelah orang ini: anak bergantung di titik tengah garis. Yang lebih jauh: dari kartunya.
      sp.sx = beside.has(sp) ? (sp.x + d.x) / 2 : sp.x;
      sp.sy = sp.y;
    }
  }

  // Titik gantung anak dihitung family-chart dari posisi lama; hitung ulang.
  for (const c of tree) {
    if (c.is_ancestry || c.depth === 0 || c.added || c.sibling) continue;
    const p1 = c.parent;
    if (!p1) continue;
    const p2 = (p1.spouses ?? []).find(s => c.data.rels?.parents?.includes(s.data.id as string));
    if (p2) {
      c.psx = p2.sx;
      c.psy = p2.y;
    }
  }
}
