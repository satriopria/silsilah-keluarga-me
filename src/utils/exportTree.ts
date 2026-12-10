import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const PAD = 24;
const TITLE_H = 34;
const MAX_SIDE = 4096; // batas aman ukuran kanvas di WebView Android

type View = { tx: number; ty: number; k: number };

function readView(el: HTMLElement): View {
  const m = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\)\s*scale\(([-\d.e]+)\)/.exec(el.getAttribute('style') ?? '');
  return m ? { tx: +m[1], ty: +m[2], k: +m[3] } : { tx: 0, ty: 0, k: 1 };
}

/**
 * Menyusun salinan tree pada ukuran asli (tanpa zoom/geser) di luar layar, lalu memotretnya.
 * Seluruh tree ikut, bukan hanya bagian yang sedang terlihat.
 */
export async function captureTreePng(chartRoot: HTMLElement, title: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const cardsView = chartRoot.querySelector<HTMLElement>('div.cards_view');
  const linksView = chartRoot.querySelector<SVGGElement>('g.links_view');
  if (!cardsView || !linksView) throw new Error('Tree belum siap diekspor.');
  const cards = [...cardsView.querySelectorAll<HTMLElement>('.card_cont')];
  if (!cards.length) throw new Error('Tidak ada kartu untuk diekspor.');

  const { tx, ty, k } = readView(cardsView);
  const origin = cardsView.parentElement!.getBoundingClientRect();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  // .card_cont hanya titik penempatan; ukuran kartu sebenarnya ada pada elemen di dalamnya.
  const boxOf = (c: HTMLElement) => (c.querySelector<HTMLElement>('.card-inner') ?? c.firstElementChild ?? c) as HTMLElement;
  cards.forEach(c => {
    const r = boxOf(c).getBoundingClientRect();
    minX = Math.min(minX, (r.left - origin.left - tx) / k);
    minY = Math.min(minY, (r.top - origin.top - ty) / k);
    maxX = Math.max(maxX, (r.right - origin.left - tx) / k);
    maxY = Math.max(maxY, (r.bottom - origin.top - ty) / k);
  });
  const lb = linksView.getBBox(); // garis melengkung ke pasangan ke-2 dst. bisa lebih tinggi dari kartu
  if (lb.width || lb.height) {
    minX = Math.min(minX, lb.x); minY = Math.min(minY, lb.y);
    maxX = Math.max(maxX, lb.x + lb.width); maxY = Math.max(maxY, lb.y + lb.height);
  }

  const width = Math.ceil(maxX - minX + PAD * 2);
  const height = Math.ceil(maxY - minY + PAD * 2 + TITLE_H);
  const ox = PAD - minX, oy = PAD + TITLE_H - minY;

  const svgNs = 'http://www.w3.org/2000/svg';
  const wrap = document.createElement('div');
  wrap.className = 'silsilah';
  wrap.style.cssText = `position:relative;overflow:hidden;width:${width}px;height:${height}px;background:#f8faf8;`;
  const f3 = document.createElement('div');
  f3.className = 'f3';
  f3.style.cssText = `position:relative;overflow:hidden;width:${width}px;height:${height}px;`;
  const heading = document.createElement('div');
  heading.textContent = title;
  heading.style.cssText = `position:absolute;left:${PAD}px;top:${PAD / 2}px;font:700 16px/24px system-ui,sans-serif;color:#1a2822;`;
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.style.cssText = 'position:absolute;left:0;top:0;';
  const g = document.createElementNS(svgNs, 'g');
  g.setAttribute('transform', `translate(${ox},${oy})`);
  const linksClone = linksView.cloneNode(true) as SVGGElement;
  // Pemotret tidak menerapkan stylesheet ke SVG, jadi tulis gaya garis langsung pada setiap path.
  const srcPaths = [...linksView.querySelectorAll('path')];
  [...linksClone.querySelectorAll('path')].forEach((path, i) => {
    const cs = getComputedStyle(srcPaths[i]);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', cs.stroke);
    path.setAttribute('stroke-width', cs.strokeWidth);
    if (cs.strokeDasharray && cs.strokeDasharray !== 'none') path.setAttribute('stroke-dasharray', cs.strokeDasharray);
    const d = srcPaths[i].style.getPropertyValue('d');
    const m = /^path\("(.*)"\)$/.exec(d);
    if (m) path.setAttribute('d', m[1]); // jalur melengkung buatan kita ada di properti CSS `d`
    path.style.removeProperty('d');
  });
  g.appendChild(linksClone);
  svg.appendChild(g);
  const layer = document.createElement('div');
  layer.style.cssText = `position:absolute;left:0;top:0;transform:translate(${ox}px,${oy}px);`;
  cards.forEach(c => layer.appendChild(c.cloneNode(true)));
  f3.append(heading, svg, layer);
  wrap.appendChild(f3);
  // Penampung di luar layar; node yang dipotret sendiri tidak boleh ikut bergeser (hasilnya kosong).
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  holder.appendChild(wrap);
  document.body.appendChild(holder);

  try {
    const { toPng } = await import('html-to-image');
    const pixelRatio = Math.min(2, MAX_SIDE / Math.max(width, height));
    const dataUrl = await toPng(wrap, { width, height, pixelRatio, cacheBust: false, backgroundColor: '#f8faf8' });
    return { dataUrl, width, height };
  } finally {
    holder.remove();
  }
}

export async function pngToPdfDataUri(png: { dataUrl: string; width: number; height: number }): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const landscape = png.width >= png.height;
  const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'px', format: [png.width, png.height], compress: true });
  pdf.addImage(png.dataUrl, 'PNG', 0, 0, png.width, png.height);
  return pdf.output('datauristring');
}

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '-') || 'silsilah';

/** Simpan: di HP lewat menu bagikan (simpan ke galeri/Drive/WhatsApp); di web diunduh. */
export async function deliverFile(dataUri: string, baseName: string, ext: 'png' | 'pdf'): Promise<string> {
  const fileName = `${safeName(baseName)}.${ext}`;
  if (!Capacitor.isNativePlatform()) {
    const a = document.createElement('a');
    a.href = dataUri;
    a.download = fileName;
    a.click();
    return fileName;
  }
  const base64 = dataUri.slice(dataUri.indexOf(',') + 1);
  // Tanpa `encoding` agar Capacitor menulis data biner dari base64.
  const written = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache, recursive: true });
  await Share.share({ title: baseName, files: [written.uri], dialogTitle: 'Simpan atau bagikan' });
  return fileName;
}
