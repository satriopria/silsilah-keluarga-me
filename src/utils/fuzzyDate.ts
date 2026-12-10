/**
 * Tanggal lahir/wafat bisa tidak lengkap. Disimpan sebagai teks di kolom yang sama (tanpa migrasi):
 *   "1965-03-21"  tanggal lengkap
 *   "1965"        hanya tahun
 *   "~1965"       tahun perkiraan ("sekitar")
 */
export type DateMode = 'full' | 'year' | 'approx';

export function dateMode(v?: string | null): DateMode | null {
  if (!v) return null;
  if (v.startsWith('~')) return 'approx';
  return /^\d{4}$/.test(v) ? 'year' : 'full';
}

export const yearOf = (v?: string | null): string | undefined => v?.match(/\d{4}/)?.[0];

/** Tahun untuk ruang sempit: "1965" atau "±1965". */
export function yearLabel(v?: string | null): string {
  const y = yearOf(v);
  if (!y) return '';
  return dateMode(v) === 'approx' ? `±${y}` : y;
}

/** Teks lengkap berbahasa Indonesia untuk halaman detail. */
export function formatDateId(v?: string | null): string {
  const mode = dateMode(v);
  if (!v || !mode) return '';
  if (mode === 'year') return v;
  if (mode === 'approx') return `sekitar ${yearOf(v)}`;
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Wafat lebih awal dari lahir? Bandingkan tanggal bila keduanya lengkap, selain itu bandingkan tahun. */
export function deathBeforeBirth(birth?: string | null, death?: string | null): boolean {
  if (!birth || !death) return false;
  if (dateMode(birth) === 'full' && dateMode(death) === 'full') return death < birth;
  const b = yearOf(birth), d = yearOf(death);
  return !!b && !!d && Number(d) < Number(b);
}

/** Usia (perkiraan bila tahun saja), dihitung sampai `death` bila ada. */
export function ageYears(birth: string, death?: string | null, now = new Date()): number | undefined {
  const by = yearOf(birth);
  if (!by) return undefined;
  const end = death ? yearOf(death) : String(now.getFullYear());
  if (!end) return undefined;
  let age = Number(end) - Number(by);
  if (dateMode(birth) === 'full' && !death) {
    const b = new Date(birth);
    const m = now.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  }
  return age < 0 ? undefined : age;
}

/** Kosong, "YYYY", "~YYYY", atau "YYYY-MM-DD". */
export const isValidFuzzy = (v: string): boolean => v === '' || /^~?\d{4}$/.test(v) || /^\d{4}-\d{2}-\d{2}$/.test(v);
