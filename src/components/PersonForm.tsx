import { useEffect, useMemo, useState } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import { PhotoCropper } from './PhotoCropper';
import { pickImage, validateImageFile, savePhoto, getPhotoUrl } from '../utils/fileStorage';
import type { Person } from '../db/database';
import { dateMode, deathBeforeBirth, isValidFuzzy, yearOf, type DateMode } from '../utils/fuzzyDate';
import { duplicateNames, personLabel, sameName } from '../utils/personLabel';
import './PersonForm.css';

type Gender = 'male' | 'female';

interface FormData {
  name: string;
  nickname: string;
  gender: Gender;
  isAlive: boolean;
  birthDate: string;
  birthPlace: string;
  address: string;
  deathDate: string;
  deathPlace: string;
  bio: string;
  fatherId: string;
  motherId: string;
  spouseIds: string[];
  divorcedIds: string[];
  childIds: string[];
}

interface Props {
  person?: Person | null;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

const EMPTY: FormData = {
  name: '', nickname: '', gender: 'male', isAlive: true,
  birthDate: '', birthPlace: '', address: '', deathDate: '', deathPlace: '', bio: '',
  fatherId: '', motherId: '', spouseIds: [], divorcedIds: [], childIds: [],
};

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const today = () => new Date().toISOString().slice(0, 10);

/** Tanggal lengkap, hanya tahun, atau tahun perkiraan (±). Nilai disimpan sebagai teks: lihat utils/fuzzyDate. */
function DateField({ id, text, value, onChange, error }: {
  id: string; text: string; value: string; onChange: (v: string) => void; error?: string;
}) {
  const [mode, setMode] = useState<DateMode>(() => dateMode(value) ?? 'full');
  const switchTo = (next: DateMode) => {
    if (next === mode) return;
    const y = yearOf(value) ?? '';
    onChange(next === 'full' ? (dateMode(value) === 'full' ? value : '') : next === 'approx' ? (y ? `~${y}` : '') : y);
    setMode(next);
  };
  const modes: [DateMode, string, string][] = [['full', 'Tgl', 'Tanggal lengkap'], ['year', 'Tahun', 'Hanya tahun'], ['approx', '±', 'Tahun perkiraan']];
  return (
    <div className="pf-field">
      <div className="pf-labelrow">
        <label htmlFor={id}>{text}</label>
        <div className="pf-mini" role="group" aria-label={`Bentuk ${text.toLowerCase()}`}>
          {modes.map(([m, short, long]) => (
            <button key={m} type="button" className={mode === m ? 'on' : ''} aria-pressed={mode === m}
              aria-label={long} title={long} onClick={() => switchTo(m)}>{short}</button>
          ))}
        </div>
      </div>
      {mode === 'full'
        ? <input id={id} type="date" max={today()} value={value} onChange={e => onChange(e.target.value)} />
        : <input id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="mis. 1965"
            value={value.replace(/\D/g, '')}
            onChange={e => { const d = e.target.value.replace(/\D/g, '').slice(0, 4); onChange(d && mode === 'approx' ? `~${d}` : d); }} />}
      {error && <span className="pf-error">{error}</span>}
    </div>
  );
}

function fromPerson(p: Person): FormData {
  return {
    name: p.name,
    nickname: p.nickname || '',
    gender: p.gender,
    isAlive: p.isAlive,
    birthDate: p.birthDate || '',
    birthPlace: p.birthPlace || '',
    address: p.address || '',
    deathDate: p.deathDate || '',
    deathPlace: p.deathPlace || '',
    bio: p.bio || '',
    fatherId: p.fatherId || '',
    motherId: p.motherId || '',
    spouseIds: p.spouseIds?.length ? p.spouseIds : p.spouseId ? [p.spouseId] : [],
    divorcedIds: p.divorcedIds || [],
    childIds: p.childIds || [],
  };
}

/** Semua keturunan `rootIds` (untuk mencegah siklus: leluhur tak boleh jadi anak keturunannya). */
function descendantsOf(persons: Person[], rootId: string): Set<string> {
  const out = new Set<string>();
  const stack = [rootId];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const p of persons) {
      if ((p.fatherId === cur || p.motherId === cur) && !out.has(p.id)) {
        out.add(p.id);
        stack.push(p.id);
      }
    }
  }
  return out;
}

function ParentSelect({ id, text, value, options, onChange, labelOf }: {
  id: string; text: string; value: string; options: Person[]; onChange: (v: string) => void; labelOf: (p: Person) => string;
}) {
  return (
    <div className="pf-field">
      <label htmlFor={id}>{text}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">— Tidak diketahui —</option>
        {options.map(p => <option key={p.id} value={p.id}>{labelOf(p)}</option>)}
      </select>
    </div>
  );
}

function MultiPicker({ title, selected, options, byId, onChange, emptyText, flagged, flagLabel, onFlag, labelOf }: {
  title: string; selected: string[]; options: Person[]; byId: Map<string, Person>;
  onChange: (ids: string[]) => void; emptyText: string;
  /** Tanda tambahan per item (mis. cerai): id yang bertanda, teks tombol, dan aksi ubah. */
  flagged?: string[]; flagLabel?: string; onFlag?: (id: string) => void; labelOf: (p: Person) => string;
}) {
  const [q, setQ] = useState('');
  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return options
      .filter(p => !selected.includes(p.id) && p.name.toLowerCase().includes(needle))
      .slice(0, 6);
  }, [q, options, selected]);

  return (
    <div className="pf-field">
      <span className="pf-label">{title}</span>
      {selected.length === 0
        ? <p className="pf-hint">{emptyText}</p>
        : (
          <ul className="pf-chips">
            {selected.map(id => (
              <li key={id} className="pf-chip">
                <span>{byId.get(id) ? labelOf(byId.get(id)!) : '(tidak dikenal)'}</span>
                {onFlag && (
                  <button type="button" className={`pf-flag ${flagged?.includes(id) ? 'on' : ''}`}
                    aria-pressed={!!flagged?.includes(id)} onClick={() => onFlag(id)}>{flagLabel}</button>
                )}
                <button type="button" aria-label={`Hapus ${byId.get(id)?.name ?? ''}`}
                  onClick={() => onChange(selected.filter(x => x !== id))}>×</button>
              </li>
            ))}
          </ul>
        )}
      <input type="search" value={q} placeholder={`Cari nama untuk ${title.toLowerCase()}…`}
        aria-label={`Cari ${title}`} onChange={e => setQ(e.target.value)} />
      {matches.length > 0 && (
        <ul className="pf-results">
          {matches.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => { onChange([...selected, p.id]); setQ(''); }}>
                {labelOf(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PersonForm({ person, onClose, onSuccess }: Props) {
  const persons = useFamilyStore(s => s.persons);
  const addPerson = useFamilyStore(s => s.addPerson);
  const editPerson = useFamilyStore(s => s.editPerson);
  const editing = !!person;

  // ID dibuat sekali di awal, supaya foto & baris DB memakai ID yang sama.
  const [personId] = useState(() => person?.id ?? newId());
  const [form, setForm] = useState<FormData>(() => (person ? fromPerson(person) : EMPTY));
  const [initial] = useState<FormData>(() => (person ? fromPerson(person) : EMPTY));
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [cropSource, setCropSource] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormData>(k: K, v: FormData[K]) => setForm(x => ({ ...x, [k]: v }));

  useEffect(() => {
    if (person?.photoPath) getPhotoUrl(person.photoPath).then(setPhotoPreview).catch(() => {});
  }, [person?.photoPath]);

  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, []);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial) || !!photoFile;
  const close = () => {
    if (!dirty || confirm('Buang perubahan yang belum disimpan?')) onClose();
  };

  const byId = useMemo(() => new Map(persons.map(p => [p.id, p])), [persons]);
  const dups = useMemo(() => duplicateNames(persons), [persons]);
  const labelOf = (p: Person) => personLabel(p, byId, dups);
  const others = useMemo(
    () => persons.filter(p => p.id !== personId).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [persons, personId],
  );
  // Keturunan orang ini tidak boleh dipilih sebagai orang tua (mencegah siklus).
  const blocked = useMemo(() => {
    const s = descendantsOf(persons, personId);
    form.childIds.forEach(id => { s.add(id); descendantsOf(persons, id).forEach(d => s.add(d)); });
    return s;
  }, [persons, personId, form.childIds]);

  const fathers = others.filter(p => p.gender === 'male' && !blocked.has(p.id));
  const mothers = others.filter(p => p.gender === 'female' && !blocked.has(p.id));
  const spouseOptions = others;
  // Anak yang bisa dipilih: slot orang tua sesuai gender masih kosong (atau sudah milik orang ini),
  // dan bukan leluhur dari orang ini.
  const childOptions = useMemo(() => {
    const ancestors = new Set<string>();
    const walk = (id: string) => {
      const p = byId.get(id);
      [p?.fatherId, p?.motherId].forEach(x => { if (x && !ancestors.has(x)) { ancestors.add(x); walk(x); } });
    };
    [form.fatherId, form.motherId].forEach(x => { if (x) { ancestors.add(x); walk(x); } });
    return others.filter(p => {
      if (ancestors.has(p.id) || p.id === form.fatherId || p.id === form.motherId) return false;
      const slot = form.gender === 'male' ? p.fatherId : p.motherId;
      return !slot || slot === personId;
    });
  }, [others, byId, form.fatherId, form.motherId, form.gender, personId]);

  const pickPhoto = async () => {
    const f = await pickImage();
    if (!f) return;
    const check = validateImageFile(f);
    if (!check.valid) { setErrors(e => ({ ...e, photo: check.error || 'Foto tidak valid' })); return; }
    setErrors(e => { const { photo: _p, ...rest } = e; return rest; });
    setCropSource(f); // dipotong dulu; hasilnya baru menjadi foto anggota
  };

  const onCropped = (cropped: File) => {
    setCropSource(null);
    setPhotoFile(cropped);
    setPhotoPreview(prev => { if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev); return URL.createObjectURL(cropped); });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setErrors({ name: 'Nama wajib diisi' }); return; }
    if (!isValidFuzzy(form.birthDate)) { setErrors({ birthDate: 'Tahun harus 4 angka' }); return; }
    if (!form.isAlive && !isValidFuzzy(form.deathDate)) { setErrors({ deathDate: 'Tahun harus 4 angka' }); return; }
    if (!form.isAlive && deathBeforeBirth(form.birthDate, form.deathDate)) {
      setErrors({ deathDate: 'Tanggal wafat tidak boleh sebelum tanggal lahir' });
      return;
    }
    // Nama kembar: minta konfirmasi agar tidak tidak sengaja membuat orang ganda.
    const nameChanged = !person || !sameName(person.name, form.name);
    const twins = nameChanged ? persons.filter(p => p.id !== personId && sameName(p.name, form.name)) : [];
    if (twins.length && !confirm(`Sudah ada nama yang sama:\n${twins.map(p => `• ${personLabel(p, byId, new Set([p.name.trim().toLocaleLowerCase('id')]))}`).join('\n')}\n\nTetap simpan sebagai orang yang berbeda?`)) {
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      const photoPath = photoFile ? await savePhoto(photoFile, personId) : person?.photoPath;
      // Nilai kosong dikirim sebagai undefined → disimpan NULL (bukan '' yang melanggar FK).
      const data = {
        name: form.name.trim(),
        nickname: form.nickname.trim() || undefined,
        gender: form.gender,
        isAlive: form.isAlive,
        birthDate: form.birthDate || undefined,
        birthPlace: form.birthPlace.trim() || undefined,
        address: form.address.trim() || undefined,
        deathDate: form.isAlive ? undefined : form.deathDate || undefined,
        deathPlace: form.isAlive ? undefined : form.deathPlace.trim() || undefined,
        bio: form.bio.trim() || undefined,
        photoPath,
        fatherId: form.fatherId || undefined,
        motherId: form.motherId || undefined,
        spouseIds: form.spouseIds,
        divorcedIds: form.divorcedIds,
        childIds: form.childIds,
      };
      if (editing && person) await editPerson(person.id, data);
      else await addPerson({ ...data, id: personId });
      await onSuccess();
      onClose();
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Gagal menyimpan' });
    } finally {
      setSubmitting(false);
    }
  };

  const initials = form.name.trim().split(/\s+/).slice(0, 2).map(x => x[0]?.toUpperCase()).join('');

  return (
    <div className="pf-backdrop" role="presentation">
      <form className="pf-sheet" role="dialog" aria-modal="true" aria-label={editing ? 'Ubah anggota' : 'Tambah anggota'}
        onSubmit={submit} noValidate>
        <header className="pf-head">
          <h2>{editing ? 'Ubah anggota' : 'Tambah anggota'}</h2>
          <button type="button" className="pf-x" aria-label="Tutup" onClick={close}>×</button>
        </header>

        <div className="pf-body">
          <div className="pf-identity">
            <button type="button" className={`pf-photo ${form.gender === 'male' ? 'm' : 'f'}`}
              onClick={pickPhoto} aria-label="Pilih foto">
              {photoPreview ? <img src={photoPreview} alt="" /> : (initials || '＋')}
            </button>
            <div className="pf-identity-fields">
              <div className="pf-field">
                <label htmlFor="pf-name">Nama lengkap</label>
                <input id="pf-name" value={form.name} autoComplete="off"
                  aria-invalid={!!errors.name} onChange={e => set('name', e.target.value)} />
                {errors.name && <span className="pf-error">{errors.name}</span>}
              </div>
              <div className="pf-field">
                <label htmlFor="pf-nick">Panggilan</label>
                <input id="pf-nick" value={form.nickname} autoComplete="off"
                  onChange={e => set('nickname', e.target.value)} />
              </div>
            </div>
          </div>
          {errors.photo && <span className="pf-error">{errors.photo}</span>}

          <div className="pf-row">
            <div className="pf-field">
              <span className="pf-label">Jenis kelamin</span>
              <div className="pf-seg" role="group" aria-label="Jenis kelamin">
                <button type="button" className={form.gender === 'male' ? 'on m' : ''}
                  aria-pressed={form.gender === 'male'} onClick={() => set('gender', 'male')}>Laki-laki</button>
                <button type="button" className={form.gender === 'female' ? 'on f' : ''}
                  aria-pressed={form.gender === 'female'} onClick={() => set('gender', 'female')}>Perempuan</button>
              </div>
            </div>
            <div className="pf-field">
              <span className="pf-label">Status</span>
              <div className="pf-seg" role="group" aria-label="Status">
                <button type="button" className={form.isAlive ? 'on' : ''}
                  aria-pressed={form.isAlive} onClick={() => set('isAlive', true)}>Hidup</button>
                <button type="button" className={!form.isAlive ? 'on' : ''}
                  aria-pressed={!form.isAlive} onClick={() => set('isAlive', false)}>Wafat</button>
              </div>
            </div>
          </div>

          <div className="pf-row">
            <DateField id="pf-bd" text="Tanggal lahir" value={form.birthDate} error={errors.birthDate}
              onChange={v => set('birthDate', v)} />
            <div className="pf-field">
              <label htmlFor="pf-bp">Tempat lahir</label>
              <input id="pf-bp" value={form.birthPlace} onChange={e => set('birthPlace', e.target.value)} />
            </div>
          </div>

          <div className="pf-field">
            <label htmlFor="pf-addr">Alamat <span className="pf-opt">(opsional; membedakan nama yang sama)</span></label>
            <input id="pf-addr" value={form.address} autoComplete="off" placeholder="Dusun/Desa, Kecamatan, Kota"
              onChange={e => set('address', e.target.value)} />
          </div>

          {!form.isAlive && (
            <div className="pf-row">
              <DateField id="pf-dd" text="Tanggal wafat" value={form.deathDate} error={errors.deathDate}
                onChange={v => set('deathDate', v)} />
              <div className="pf-field">
                <label htmlFor="pf-dp">Tempat wafat</label>
                <input id="pf-dp" value={form.deathPlace} onChange={e => set('deathPlace', e.target.value)} />
              </div>
            </div>
          )}

          <fieldset className="pf-group">
            <legend>Hubungan keluarga</legend>
            <ParentSelect id="pf-father" text="Ayah" value={form.fatherId} options={fathers} labelOf={labelOf}
              onChange={v => set('fatherId', v)} />
            <ParentSelect id="pf-mother" text="Ibu" value={form.motherId} options={mothers} labelOf={labelOf}
              onChange={v => set('motherId', v)} />
            <MultiPicker title="Pasangan" labelOf={labelOf} selected={form.spouseIds} options={spouseOptions} byId={byId}
              onChange={ids => setForm(x => ({ ...x, spouseIds: ids, divorcedIds: x.divorcedIds.filter(d => ids.includes(d)) }))}
              emptyText="Belum ada pasangan."
              flagged={form.divorcedIds} flagLabel="Cerai"
              onFlag={id => set('divorcedIds', form.divorcedIds.includes(id) ? form.divorcedIds.filter(d => d !== id) : [...form.divorcedIds, id])} />
            <MultiPicker title="Anak" labelOf={labelOf} selected={form.childIds} options={childOptions} byId={byId}
              onChange={ids => set('childIds', ids)} emptyText="Belum ada anak." />
          </fieldset>

          <div className="pf-field">
            <label htmlFor="pf-bio">Catatan</label>
            <textarea id="pf-bio" rows={3} value={form.bio} onChange={e => set('bio', e.target.value)} />
          </div>

          {errors.submit && <p className="pf-error pf-error-box" role="alert">{errors.submit}</p>}
        </div>

        <footer className="pf-foot">
          <button type="button" className="pf-btn" onClick={close}>Batal</button>
          <button type="submit" className="pf-btn primary" disabled={submitting}>
            {submitting ? 'Menyimpan…' : 'Simpan'}
          </button>
        </footer>
      </form>
      {cropSource && <PhotoCropper file={cropSource} onCancel={() => setCropSource(null)} onDone={onCropped} />}
    </div>
  );
}
