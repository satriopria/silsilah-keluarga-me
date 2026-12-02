import { useEffect, useRef } from 'react';
import { createChart, Chart, formatData } from 'family-chart';
import type { Person } from '../db/database';
import { getAllPersons } from '../db/repository';
import { getPhotoUrl } from '../utils/fileStorage';
import 'family-chart/styles/family-chart.css';
import './FamilyChart.css';

interface FamilyChartProps {
  rootPersonId: string;
  viewMode: 'tree' | 'fan';
  onPersonClick: (person: Person) => void;
  className?: string;
}

// Jarak antarkartu (titik tengah ke titik tengah).
// Harus lebih besar dari ukuran kartu di CSS: 132 x 164.
const SPACING = {
  tree: { x: 156, y: 220 },
  fan: { x: 200, y: 188 },
};

type Rels = { parents: string[]; spouses: string[]; children: string[] };

/** Menyusun relasi dua arah dan membuang ID yang orangnya tidak ada. */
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

  // fatherId/motherId diprioritaskan, childIds hanya melengkapi
  persons.forEach(p => {
    linkParent(p.fatherId, p.id);
    linkParent(p.motherId, p.id);
  });
  persons.forEach(p => {
    (p.childIds ?? []).forEach(childId => linkParent(p.id, childId));
    linkSpouse(p.id, p.spouseId);
  });
  // Dua orang tua dari anak yang sama digambar sebagai pasangan,
  // agar keduanya muncul di pohon.
  rels.forEach(r => {
    if (r.parents.length === 2) linkSpouse(r.parents[0], r.parents[1]);
  });
  return rels;
}

/** Leluhur teratas dari seseorang. */
function topAncestor(id: string, rels: Map<string, Rels>) {
  const seen = new Set<string>();
  let current = id;
  while (!seen.has(current)) {
    seen.add(current);
    const parent = rels.get(current)?.parents[0];
    if (!parent) break;
    current = parent;
  }
  return current;
}

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const getYear = (value: unknown) => String(value ?? '').match(/\d{4}/)?.[0];

function cardHtml(d: any) {
  const p = d.data.data;
  const name = p.name || 'Tanpa nama';
  const initials = String(name).trim().split(/\s+/).slice(0, 2)
    .map((word: string) => word.charAt(0).toUpperCase()).join('');
  const born = getYear(p.birthDate);
  const died = getYear(p.deathDate);
  const years = died ? (born ? `${born} – ${died}` : `Wafat ${died}`) : born ? `Lahir ${born}` : '';
  const photo = p.avatar
    ? `<img src="${escapeHtml(p.avatar)}" alt="">`
    : `<span>${escapeHtml(initials)}</span>`;

  return `
    <div class="card-inner kartu ${p.gender === 'M' ? 'kartu--l' : 'kartu--p'}">
      <div class="kartu-foto">${photo}</div>
      <div class="kartu-nama" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
      <div class="kartu-tahun">${years}</div>
    </div>`;
}

export function FamilyChart({ rootPersonId, viewMode, onPersonClick, className = '' }: FamilyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Disimpan di ref agar pergantian fungsi dari parent tidak menggambar ulang pohon
  const clickRef = useRef(onPersonClick);
  clickRef.current = onPersonClick;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;

    const renderCharts = async () => {
      const persons = await getAllPersons();
      const rels = buildRels(persons);
      const chartData = await Promise.all(persons.map(async p => {
        const photoUrl = p.photoPath ? await getPhotoUrl(p.photoPath) : undefined;
        return {
          id: p.id,
          data: {
            gender: (p.gender === 'male' ? 'M' : 'F') as 'M' | 'F',
            name: p.name,
            birthDate: p.birthDate,
            deathDate: p.deathDate,
            avatar: photoUrl,
          },
          rels: rels.get(p.id)!,
        };
      }));
      if (cancelled || persons.length === 0) return;

      container.replaceChildren();
      const personById = new Map(persons.map(p => [p.id, p]));
      const pending = new Set(persons.map(p => p.id));
      const charts: Chart[] = [];
      const spacing = SPACING[viewMode];
      let mainId = personById.has(rootPersonId) ? rootPersonId : persons[0].id;

      // Satu pohon hanya memuat kerabat dari satu orang utama. Selama masih ada
      // anggota yang belum tampil, buat panel tambahan untuk mereka.
      while (pending.size > 0) {
        const panel = document.createElement('section');
        panel.className = 'silsilah-panel';
        const title = document.createElement('h3');
        title.className = 'silsilah-judul';
        const body = document.createElement('div');
        body.className = 'silsilah-badan';
        const element = document.createElement('div');
        element.className = 'f3';
        body.append(element);
        panel.append(title, body);
        container.append(panel);

        // Tiap chart mendapat salinan data karena library menandai objeknya
        const chart = createChart(element, formatData(structuredClone(chartData)));
        if (viewMode === 'fan') chart.setOrientationHorizontal();
        else chart.setOrientationVertical();
        chart
          .setCardXSpacing(spacing.x)
          .setCardYSpacing(spacing.y)
          .setTransitionTime(300)
          .setShowSiblingsOfMain(true)
          .setSingleParentEmptyCard(false);

        chart.setCardHtml()
          .setCardInnerHtmlCreator(cardHtml)
          .setOnCardClick((_e: Event, d: any) => {
            const person = personById.get(d.data.id);
            if (person) clickRef.current(person);
          });

        chart.updateMainId(mainId);
        chart.updateTree({ initial: true });
        charts.push(chart);

        pending.delete(mainId);
        chart.store.getTree()?.data.forEach((node: any) => pending.delete(node.data.id));

        title.textContent = `Keluarga ${personById.get(mainId)!.name}`;

        const remaining = [...pending];
        if (remaining.length === 0) break;
        const next = remaining.find(id => rels.get(id)!.parents.length > 0) ?? remaining[0];
        const ancestor = topAncestor(next, rels);
        mainId = ancestor;
      }

      container.classList.toggle('silsilah--banyak', charts.length > 1);
      // Paskan ulang setelah tinggi semua panel final
      charts.forEach(chart => chart.updateTree({ initial: true }));
    };

    renderCharts().catch(error => console.error('Failed to render chart:', error));

    return () => {
      cancelled = true;
      container.replaceChildren();
    };
  }, [rootPersonId, viewMode]);

  return (
    <div
      ref={containerRef}
      className={`silsilah family-chart-container ${className}`}
      style={{ width: '100%', height: '100%', minHeight: '600px' }}
    />
  );
}

const iconProps = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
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