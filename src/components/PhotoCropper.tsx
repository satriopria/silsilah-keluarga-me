import { useEffect, useMemo, useRef, useState } from 'react';
import {
  baseScale, centeredOffset, clampOffset, cropRect, cropToJpeg, loadImage, zoomAround, type Offset,
} from '../utils/imageTools';
import './PhotoCropper.css';

const MAX_ZOOM = 4;

interface Props {
  file: File;
  onCancel: () => void;
  /** Menerima foto hasil potong (JPEG persegi yang sudah dikecilkan). */
  onDone: (cropped: File) => void;
}

/** Potong foto dari galeri: geser dan cubit/geser slider untuk memperbesar, hasilnya persegi dan kecil. */
export function PhotoCropper({ file, onCancel, onDone }: Props) {
  const box = useMemo(() => Math.max(200, Math.min(320, window.innerWidth - 56)), []);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    let alive = true;
    let url = '';
    loadImage(file).then(i => {
      url = i.src;
      if (!alive) { URL.revokeObjectURL(url); return; }
      setImg(i);
      setOffset(centeredOffset(i.naturalWidth, i.naturalHeight, box, baseScale(i.naturalWidth, i.naturalHeight, box)));
    }).catch(e => alive && setError(e instanceof Error ? e.message : 'Foto tidak bisa dibuka.'));
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [file, box]);

  const w = img?.naturalWidth ?? 0;
  const h = img?.naturalHeight ?? 0;
  const base = img ? baseScale(w, h, box) : 1;
  const scale = base * zoom;

  const applyZoom = (next: number, cx = box / 2, cy = box / 2) => {
    if (!img) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    setOffset(o => zoomAround(o, base * zoom, base * z, cx, cy, w, h, box));
    setZoom(z);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !img) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current.dist > 0) applyZoom(pinch.current.zoom * (d / pinch.current.dist));
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      setOffset(o => clampOffset({ x: o.x + dx, y: o.y + dy }, w, h, box, scale));
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const confirm = async () => {
    if (!img) return;
    setBusy(true);
    try {
      const blob = await cropToJpeg(img, cropRect(offset, box, scale));
      const name = file.name.replace(/\.[^.]+$/, '') || 'foto';
      onDone(new File([blob], `${name}.jpg`, { type: 'image/jpeg' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memproses foto.');
      setBusy(false);
    }
  };

  return (
    <div className="pc-backdrop" role="presentation">
      <div className="pc-sheet" role="dialog" aria-modal="true" aria-label="Potong foto">
        <h3 className="pc-title">Potong foto</h3>

        {error ? (
          <p className="pc-error" role="alert">{error}</p>
        ) : (
          <>
            <div className="pc-box" style={{ width: box, height: box }}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove}
              onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
              onWheel={e => applyZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}
              data-testid="pc-box">
              {img && (
                <img src={img.src} alt="" draggable={false}
                  style={{ width: w * scale, height: h * scale, transform: `translate(${offset.x}px, ${offset.y}px)` }} />
              )}
              {!img && <span className="pc-loading">Memuat…</span>}
              <span className="pc-guide" aria-hidden="true" />
            </div>
            <label className="pc-zoom">
              <span>Perbesar</span>
              <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} disabled={!img}
                aria-label="Perbesar" onChange={e => applyZoom(Number(e.target.value))} />
            </label>
            <p className="pc-hint">Geser foto untuk mengatur posisi. Lingkaran menunjukkan bagian yang tampil di kartu.</p>
          </>
        )}

        <div className="pc-actions">
          <button type="button" className="pc-btn" onClick={onCancel}>Batal</button>
          {!error && (
            <button type="button" className="pc-btn pc-primary" disabled={!img || busy} onClick={confirm}>
              {busy ? 'Memproses…' : 'Pakai foto'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
