import { displayName, duplicateNames } from '../utils/personLabel';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, formatData } from 'family-chart';
import type { Person } from '../db/database';
import { getAllPersons } from '../db/repository';
import { getPhotoUrl } from '../utils/fileStorage';
import { yearLabel } from '../utils/fuzzyDate';
import { centerSpouses } from '../utils/spouseLayout';
import { captureTreePng, deliverFile, pngToPdfDataUri } from '../utils/exportTree';
import 'family-chart/styles/family-chart.css';
import './FamilyChart.css';

interface FamilyChartProps {
  rootPersonId: string;
  viewMode: 'tree' | 'fan';
  onPersonClick: (person: Person) => void;
  className?: string;
}

// Jarak titik tengah antarkartu. Kartu berukuran 116 x 44 (lihat CSS).
// Mode 'fan' = horizontal: x = jarak antargenerasi, y = jarak antarsaudara.
const SPACING = {
  tree: { x: 138, y: 72 },
  fan: { x: 150, y: 58 },
};

type Rels = { parents: string[]; spouses: string[]; children: string[] };
type Group = { mainId: string; name: string; size: number };
type ChartPerson = {
  id: string;
  data: { gender: 'M' | 'F'; name: string; title: string; address?: string; nickname?: string; birthDate?: string; deathDate?: string; avatar?: string; deceased: boolean; divorced: string[]; spouseOrder: string[] };
  rels: Rels;
};

/** Relasi dua arah; ID yang tidak ada dibuang. */
function buildRels(persons: Person[]) {
  const rels = new Map<string, Rels>(
    persons.map(p => [p.id, { parents: [], spouses: [], children: [] }])
  );
  const add = (list: string[], id: string) => {
    if (!list.includes(id)) list.push(id);
  };
  const linkParent = (parentId: string | null | undefined, childId: string) => {
    if (!parentId || parentId === childId) return;
    const parent = rels.get(parentId);
    const child = rels.get(childId);
    if (!parent || !child) return;
    if (!child.parents.includes(parentId) && child.parents.length >= 2) return;
    add(child.parents, parentId);
    add(parent.children, childId);
  };
  const linkSpouse = (a: string, b: string | null | undefined) => {
    if (!b || a === b || !rels.has(a) || !rels.has(b)) return;
    add(rels.get(a)!.spouses, b);
    add(rels.get(b)!.spouses, a);
  };

  persons.forEach(p => {
    linkParent(p.fatherId, p.id);
    linkParent(p.motherId, p.id);
  });
  persons.forEach(p => {
    (p.childIds ?? []).forEach(childId => linkParent(p.id, childId));
    (p.spouseIds?.length ? p.spouseIds : [p.spouseId]).forEach(spouseId => linkSpouse(p.id, spouseId));
  });
  // Dua orang tua dari anak yang sama dianggap pasangan, agar keduanya tampil.
  rels.forEach(r => {
    if (r.parents.length === 2) linkSpouse(r.parents[0], r.parents[1]);
  });
  return rels;
}

/** Siapa saja yang tergambar bila `mainId` jadi pusat: dirinya dan keturunannya,
 *  ditambah pasangan masing-masing (pasangan tidak diperluas ke leluhur atau anak dari pasangan lain). */
function coverOf(mainId: string, rels: Map<string, Rels>) {
  const lineage = new Set<string>([mainId]);
  const queue = [mainId];
  while (queue.length) {
    rels.get(queue.pop()!)!.children.forEach(id => {
      if (!lineage.has(id)) {
        lineage.add(id);
        queue.push(id);
      }
    });
  }
  const seen = new Set(lineage);
  lineage.forEach(id => rels.get(id)!.spouses.forEach(sp => seen.add(sp)));
  return seen;
}

/** Bagi semua orang ke dalam sesedikit mungkin keluarga, mulai dari leluhur. */
function buildGroups(persons: Person[], rels: Map<string, Rels>): Group[] {
  const byId = new Map(persons.map(p => [p.id, p]));
  const left = new Set(persons.map(p => p.id));
  const roots = persons
    .filter(p => rels.get(p.id)!.parents.length === 0)
    .map(p => ({ id: p.id, cover: coverOf(p.id, rels) }))
    .sort((a, b) => b.cover.size - a.cover.size);

  const groups: Group[] = [];
  const take = (id: string, cover: Set<string>) => {
    if (![...cover].some(x => left.has(x))) return;
    groups.push({ mainId: id, name: byId.get(id)!.name, size: cover.size });
    cover.forEach(x => left.delete(x));
  };
  roots.forEach(r => take(r.id, r.cover));
  while (left.size) {
    const id = [...left][0]; // sisa yang saling menjadi leluhur (data berputar)
    take(id, coverOf(id, rels));
    left.delete(id);
  }
  return groups;
}

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const getYear = (value: unknown) => yearLabel(value == null ? undefined : String(value)) || undefined;

function makeCardHtml(focusId: string) {
  return (d: any) => {
    const p = d.data.data;
    const name = p.name || 'Tanpa nama';
    const title = p.title || name;
    const initials = String(name).trim().split(/\s+/).slice(0, 2)
      .map((w: string) => w.charAt(0).toUpperCase()).join('');
    const born = getYear(p.birthDate);
    const died = getYear(p.deathDate);
    const years = died ? `${born ?? '?'}–${died}` : born ?? '';
    const status = p.deceased ? `${p.gender === 'F' ? 'Almh.' : 'Alm.'} ${years}`.trim() : years;
    // Panggilan ikut tampil di baris kedua (membantu membedakan nama yang sama).
    // (Nama kembar sudah memuat panggilan di judul kartu, jadi tidak diulang.)
    const showNick = p.nickname && title === name;
    const label = [showNick ? `“${p.nickname}”` : '', p.address, status].filter(Boolean).join(' · ');
    const photo = p.avatar
      ? `<img src="${escapeHtml(p.avatar)}" alt="" loading="lazy">`
      : escapeHtml(initials);
    return `
      <div class="card-inner kartu ${p.gender === 'M' ? 'kartu--l' : 'kartu--p'} ${p.deceased ? 'kartu--wafat' : ''} ${d.data.id === focusId ? 'kartu--fokus' : ''}">
        <div class="kartu-foto">${photo}</div>
        <div class="kartu-teks">
          <div class="kartu-nama">${escapeHtml(title)}</div>
          ${label ? `<div class="kartu-tahun">${escapeHtml(label)}</div>` : ''}
        </div>
      </div>`;
  };
}

const CARD_HALF_H = 22; // setengah tinggi kartu (44px)
const supportsCssPath = typeof CSS !== 'undefined' && CSS.supports?.('d', 'path("M0 0")');

/** Jalur melengkung di atas kartu: dari tengah-atas `x1` ke tengah-atas `x2` pada tinggi `lift`. */
function arcPath(x1: number, x2: number, y: number, lift: number): string {
  const top = y - CARD_HALF_H;
  const peak = top - lift;
  const dir = x2 > x1 ? 1 : -1;
  const r = Math.min(7, lift, Math.abs(x2 - x1) / 2);
  return `M${x1},${top} V${peak + r} Q${x1},${peak} ${x1 + dir * r},${peak} H${x2 - dir * r} `
    + `Q${x2},${peak} ${x2},${peak + r} V${top}`;
}

/**
 * Dipasang setelah setiap updateTree:
 * 1. Garis ke pasangan ke-2 dst. dibelokkan melengkung di atas kartu, tiap pasangan dengan
 *    ketinggian sendiri, supaya tidak menumpuk di bawah kartu pasangan lain (tampak seperti rantai).
 * 2. Pasangan yang sudah bercerai diberi kelas `link--cerai` (garis putus-putus).
 */
/** Garis siku ke anak dengan tinggi garis datar `hy` sendiri (ujung membulat seperti garis bawaan family-chart). */
function stepPath(px: number, py: number, cx: number, cy: number, hy: number): string {
  const dx = cx - px;
  if (Math.abs(dx) < 1) return `M${px},${py} V${cy}`;
  const dir = dx > 0 ? 1 : -1;
  const r = Math.min(7, Math.abs(dx) / 2, Math.abs(cy - hy), Math.abs(hy - py));
  return `M${px},${py} V${hy - r} Q${px},${hy} ${px + dir * r},${hy} H${cx - dir * r} `
    + `Q${cx},${hy} ${cx},${hy + r} V${cy}`;
}

/**
 * Anak dari beberapa pasangan (termasuk anak bawaan tanpa pasangan) digantung pada ketinggian garis datar yang
 * berbeda, supaya garis datar kelompok yang berdampingan tidak tampak menyambung.
 */
function staggerChildLink(path: SVGPathElement, link: any) {
  const [parent, other] = link.source as any[];
  const child = link.target;
  const key = (c: any) => (parent.spouses ?? []).find((s: any) => c.data?.rels?.parents?.includes(s.data.id)) ?? parent;
  const groups: any[] = [];
  for (const c of parent.children ?? []) { const k = key(c); if (!groups.includes(k)) groups.push(k); }
  if (groups.length < 2 || !supportsCssPath) { path.style.removeProperty('d'); return; }

  const startX = (k: any) => (typeof k?.sx === 'number' ? k.sx : parent.x);
  // Jangkauan datar tiap kelompok pasangan: yang menjangkau lebih jauh diberi garis lebih tinggi (dekat orang tua),
  // sehingga turunan anak yang lebih dekat tidak memotong garis datarnya.
  const reach = (k: any) => Math.max(...(parent.children ?? []).filter((c: any) => key(c) === k).map((c: any) => Math.abs(c.x - startX(k))));
  // Anak bawaan selalu paling tinggi; kelompok pasangan di bawahnya, yang menjangkau lebih jauh lebih tinggi.
  const ranked = [...groups].sort((g1, g2) => (g1 === parent ? -1 : 0) - (g2 === parent ? -1 : 0) || reach(g2) - reach(g1) || groups.indexOf(g1) - groups.indexOf(g2));

  const top = parent.y + CARD_HALF_H;                       // tepi bawah kartu orang tua
  const levels = [top + 6, top + 14, top + 22];             // ruang antar generasi 72px, tepi atas anak di +50
  const mine = other ?? parent;
  const hy = levels[ranked.indexOf(mine) % levels.length];
  const px = startX(mine);
  path.style.setProperty('d', `path("${stepPath(px, parent.y, child.x, child.y, hy)}")`);
}

function markSpouseLinks(root: HTMLElement) {
  root.querySelectorAll<SVGPathElement>('path.link').forEach(path => {
    const link = (path as any).__data__;
    if (Array.isArray(link?.source) && !link.is_ancestry && link.target?.data) { staggerChildLink(path, link); return; }
    if (!link?.spouse) { path.style.removeProperty('d'); return; }

    const a = link.source?.data?.data;
    const b = link.target?.data;
    const divorced = Array.isArray(a?.divorced) && !!b?.id && a.divorced.includes(b.id);
    path.classList.toggle('link--cerai', divorced);

    // Hanya pasangan yang tidak bersebelahan dengan orangnya yang perlu garis melengkung.
    const far = (link.source?.spouses ?? []).filter((s: any) => Math.abs(s.x - link.source.x) > SPACING.tree.x * 1.5)
      .sort((p: any, q: any) => Math.abs(p.x - link.source.x) - Math.abs(q.x - link.source.x));
    const order = far.indexOf(link.target);
    if (order >= 0 && !link.is_ancestry && supportsCssPath) {
      const lift = 12 + order * 9;
      // CSS `d` mengalahkan atribut d yang terus ditulis ulang oleh animasi family-chart.
      path.style.setProperty('d', `path("${arcPath(link.source.x, link.target.x, link.source.y, lift)}")`);
    } else {
      path.style.removeProperty('d');
    }
  });
}

function ChartPanel({ data, mainId, focusId, viewMode, onPick, title }: {
  title: string;
  data: ChartPerson[];
  mainId: string;
  focusId: string;
  viewMode: 'tree' | 'fan';
  onPick: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fitRef = useRef<() => void>(() => {});
  const [saving, setSaving] = useState<'png' | 'pdf' | null>(null);
  const [saveError, setSaveError] = useState('');

  const save = async (kind: 'png' | 'pdf') => {
    if (!ref.current || saving) return;
    setSaving(kind);
    setSaveError('');
    try {
      const png = await captureTreePng(ref.current, title);
      await deliverFile(kind === 'png' ? png.dataUrl : await pngToPdfDataUri(png), title, kind);
    } catch (e) {
      // Pembatalan menu bagikan oleh pengguna bukan galat.
      const msg = e instanceof Error ? e.message : String(e);
      if (!/cancel/i.test(msg)) setSaveError(`Gagal menyimpan: ${msg}`);
    } finally {
      setSaving(null);
    }
  };
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const spacing = SPACING[viewMode];
    const chart = createChart(el, formatData(structuredClone(data)));
    if (viewMode === 'fan') chart.setOrientationHorizontal();
    else chart.setOrientationVertical();
    chart
      .setCardXSpacing(spacing.x)
      .setCardYSpacing(spacing.y)
      .setTransitionTime(250)
      .setShowSiblingsOfMain(false)
      .setSingleParentEmptyCard(false);
    // Pasangan >1: orang itu di tengah, pasangan di kiri dan kanan (lihat utils/spouseLayout).
    if (viewMode !== 'fan') {
      // Urutan pasangan mengikuti urutan input (pasangan pertama di kiri). Idempoten: selalu diurut dari kunci tetap.
      chart.setSortSpousesFunction((d: any) => {
        const order: string[] = d.data?.spouseOrder ?? [];
        const idx = (id: string) => { const i = order.indexOf(id); return i < 0 ? 999 : i; };
        const female = d.data?.gender !== 'M';
        d.rels.spouses?.sort((a: string, b: string) => (female ? idx(b) - idx(a) : idx(a) - idx(b)));
      });
      // Orang dengan 2+ pasangan: anak bawaan (orang tua lainnya tidak diinput) di ujung kanan, setelah anak dari pasangan.
      chart.setModifyTreeHierarchy((root: any, isAncestry: boolean) => {
        if (isAncestry) return;
        root.each((n: any) => {
          const spouseIds: string[] = n.data?.rels?.spouses ?? [];
          // Dengan satu pasangan, urutan bawaan family-chart sudah menaruh anak bawaan di ujung yang jauh dari pasangan.
          if (!n.children || n.children.length < 2 || spouseIds.length < 2) return;
          const solo = (c: any) => !spouseIds.some(id => c.data?.rels?.parents?.includes(id));
          n.children = [...n.children.filter((c: any) => !solo(c)), ...n.children.filter(solo)];
        });
      });
      chart.beforeUpdate = () => centerSpouses(chart.store.getTree()?.data ?? [], spacing.x);
    }
    chart.setCardHtml()
      .setCardInnerHtmlCreator(makeCardHtml(focusId))
      .setOnCardClick((_e: Event, d: any) => pickRef.current(d.data.id));
    chart.updateMainId(mainId);
    chart.updateTree({ initial: true });
    markSpouseLinks(el);

    // Pohon besar yang dipaskan jadi terlalu kecil: tampilkan skala nyaman dan biarkan digeser.
    const dim = chart.store.getTree()?.dim;
    const box = el.getBoundingClientRect();
    const fitScale = dim ? Math.min(box.width / dim.width, box.height / dim.height) : 1;
    if (fitScale < 0.55) {
      chart.updateTree({ initial: false, tree_position: 'main_to_middle', scale: 0.8, transition_time: 0 });
      markSpouseLinks(el);
    }
    fitRef.current = () => {
      chart.updateTree({ initial: false, tree_position: 'fit', transition_time: 300 });
      markSpouseLinks(el);
    };
    return () => el.replaceChildren();
  }, [data, mainId, focusId, viewMode]);

  return (
    <div className="silsilah-badan">
      <div ref={ref} className="f3" />
      {saveError && <p className="silsilah-galat" role="alert">{saveError}</p>}
      <div className="silsilah-aksi">
        <button type="button" className="silsilah-paskan" disabled={!!saving} onClick={() => save('png')}>
          {saving === 'png' ? 'Memproses…' : 'PNG'}
        </button>
        <button type="button" className="silsilah-paskan" disabled={!!saving} onClick={() => save('pdf')}>
          {saving === 'pdf' ? 'Memproses…' : 'PDF'}
        </button>
        <button type="button" className="silsilah-paskan" onClick={() => fitRef.current()}>
          Paskan
        </button>
      </div>
    </div>
  );
}

export function FamilyChart({ rootPersonId, viewMode, onPersonClick, className = '' }: FamilyChartProps) {
  const [persons, setPersons] = useState<Person[]>([]);
  const [chartData, setChartData] = useState<ChartPerson[]>([]);
  const [rels, setRels] = useState<Map<string, Rels>>(new Map());
  const [openMain, setOpenMain] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const panelRefs = useRef(new Map<string, HTMLElement>());
  const clickRef = useRef(onPersonClick);
  clickRef.current = onPersonClick;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = await getAllPersons();
      const r = buildRels(list);
      const dups = duplicateNames(list);
      const data: ChartPerson[] = await Promise.all(list.map(async p => ({
        id: p.id,
        data: {
          gender: (p.gender === 'male' ? 'M' : 'F') as 'M' | 'F',
          name: p.name,
          title: displayName(p, dups),
          // Alamat hanya ikut tampil di kartu untuk nama kembar (pembeda).
          address: dups.has(p.name.trim().toLocaleLowerCase('id')) && p.address?.trim() ? p.address.trim().slice(0, 28) : undefined,
          nickname: p.nickname,
          birthDate: p.birthDate,
          deathDate: p.deathDate,
          avatar: p.photoPath ? await getPhotoUrl(p.photoPath) : undefined,
          deceased: !p.isAlive,
          divorced: p.divorcedIds ?? [],
          spouseOrder: p.spouseIds ?? [],
        },
        rels: r.get(p.id)!,
      })));
      if (cancelled) return;
      setPersons(list);
      setRels(r);
      setChartData(data);
      setLoaded(true);
    })().catch(err => console.error('Failed to render chart:', err));
    return () => { cancelled = true; };
  }, [rootPersonId]);

  const groups = useMemo(() => buildGroups(persons, rels), [persons, rels]);
  const personById = useMemo(() => new Map(persons.map(p => [p.id, p])), [persons]);

  // Buka keluarga yang memuat orang terpilih; kalau tidak ada, yang terbesar.
  const defaultOpen = useMemo(() => {
    const hit = groups.find(g => coverOf(g.mainId, rels).has(rootPersonId));
    return (hit ?? groups[0])?.mainId ?? null;
  }, [groups, rels, rootPersonId]);
  // null = belum memilih (pakai default); '' = pengguna menutup semua panel.
  const active = openMain === ''
    ? null
    : openMain && groups.some(g => g.mainId === openMain) ? openMain : defaultOpen;
  const toggle = (id: string, open: boolean, el: HTMLElement | null) => {
    setOpenMain(open ? '' : id);
    if (!open && el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const pick = (id: string) => {
    const person = personById.get(id);
    if (person) clickRef.current(person);
  };

  if (loaded && persons.length === 0) {
    return (
      <div className={`silsilah silsilah--kosong ${className}`}>
        <p>Belum ada anggota keluarga. Tekan Tambah untuk mulai.</p>
      </div>
    );
  }

  return (
    <div className={`silsilah family-chart-container ${className}`}>
      {groups.map(g => {
        const open = g.mainId === active;
        return (
          <section key={g.mainId} className={`silsilah-panel ${open ? 'terbuka' : ''}`}
            ref={el => { if (el) panelRefs.current.set(g.mainId, el); else panelRefs.current.delete(g.mainId); }}>
            <button
              type="button"
              className="silsilah-judul"
              aria-expanded={open}
              onClick={() => toggle(g.mainId, open, panelRefs.current.get(g.mainId) ?? null)}
            >
              <span className="silsilah-nama">Keluarga {g.name}</span>
              <span className="silsilah-jumlah">{g.size} orang</span>
              <svg className="silsilah-panah" width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {open && (
              <ChartPanel title={g.name} data={chartData} mainId={g.mainId} focusId={rootPersonId} viewMode={viewMode} onPick={pick} />
            )}
          </section>
        );
      })}
    </div>
  );
}

const iconProps = {
  width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
} as const;

export function FamilyChartControls({ onExport, onCenter, onResetZoom }: {
  onExport: () => void;
  onCenter: () => void;
  onResetZoom: () => void;
}) {
  return (
    <div className="family-chart-controls">
      <button type="button" onClick={onCenter} title="Pusatkan" aria-label="Pusatkan">
        <svg {...iconProps}><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
      </button>
      <button type="button" onClick={onResetZoom} title="Reset zoom" aria-label="Reset zoom">
        <svg {...iconProps}><circle cx="11" cy="11" r="7" /><path d="M21 21l-5-5M8 11h6" /></svg>
      </button>
      <button type="button" className="utama" onClick={onExport} title="Export PNG" aria-label="Export PNG">
        <svg {...iconProps}><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
      </button>
    </div>
  );
}
