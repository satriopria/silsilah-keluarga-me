import { useRef, useState } from 'react';
import './ImportDialog.css';

interface Props {
  /** Menerima teks JSON; mengembalikan pesan galat bila gagal, atau null bila berhasil. */
  onImport: (json: string) => Promise<string | null>;
  onClose: () => void;
}

/** Import cadangan: pilih file .json dari penyimpanan mana pun, atau tempel teks JSON. */
export function ImportDialog({ onImport, onClose }: Props) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // supaya file yang sama bisa dipilih ulang
    if (!file) return;
    try {
      setText(await file.text());
      setFileName(file.name);
      setError('');
    } catch {
      setError('File tidak bisa dibaca.');
    }
  };

  const run = async () => {
    if (!text.trim()) { setError('Pilih file atau tempel teks JSON dulu.'); return; }
    setBusy(true);
    setError('');
    const msg = await onImport(text);
    setBusy(false);
    if (msg) setError(msg);
  };

  return (
    <div className="imp-backdrop" role="presentation">
      <div className="imp-box" role="dialog" aria-modal="true" aria-label="Import backup">
        <h2>Import Backup</h2>
        <p className="imp-warn">Import akan menghapus semua data saat ini dan menggantinya dengan isi backup.</p>

        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" hidden onChange={pickFile} />
        <button type="button" className="imp-btn" onClick={() => fileRef.current?.click()}>
          {fileName ? `File: ${fileName}` : 'Pilih file backup…'}
        </button>

        <label htmlFor="imp-text">Atau tempel teks JSON</label>
        <textarea id="imp-text" rows={6} value={text} spellCheck={false} placeholder='{"version":1,"persons":[…]}'
          onChange={e => { setText(e.target.value); setFileName(''); }} />

        {error && <p className="imp-error" role="alert">{error}</p>}

        <div className="imp-actions">
          <button type="button" className="imp-btn" onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className="imp-btn danger" onClick={run} disabled={busy}>
            {busy ? 'Mengimpor…' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
