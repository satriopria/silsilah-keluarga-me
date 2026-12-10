import { useMemo, useState } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import type { Person } from '../db/database';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
import { yearLabel } from '../utils/fuzzyDate';
import { duplicateNames, parentHint } from '../utils/personLabel';

export function SearchBar({ onSelect }: { onSelect: (person: Person) => void }) {
  const { persons } = useFamilyStore();
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);
  const byId = useMemo(() => new Map(persons.map(p => [p.id, p])), [persons]);
  const dups = useMemo(() => duplicateNames(persons), [persons]);

  const results = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return [];
    return persons
      .map(p => ({ p, hay: norm(`${p.name} ${p.nickname ?? ''}`) }))
      .filter(x => x.hay.includes(q))
      .sort((a, b) => Number(b.hay.startsWith(q)) - Number(a.hay.startsWith(q)) || a.p.name.localeCompare(b.p.name, 'id'))
      .slice(0, 8)
      .map(x => x.p);
  }, [persons, query]);

  const pick = (p: Person) => {
    onSelect(p);
    setQuery('');
    setFocus(false);
  };

  return (
    <div className="cari">
      <svg className="cari-ikon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M21 21l-5-5" /></svg>
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        placeholder={`Cari nama/panggilan di ${persons.length} anggota`}
        aria-label="Cari anggota keluarga"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 120)}
      />
      {focus && query.trim() && (
        <ul className="cari-hasil" role="listbox">
          {results.length === 0 && <li className="cari-kosong">Tidak ada nama yang cocok</li>}
          {results.map(p => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected="false" onPointerDown={e => { e.preventDefault(); pick(p); }}>
                <span className={`cari-titik ${p.gender === 'male' ? 'l' : 'p'}`} aria-hidden="true" />
                <span className="cari-nama">{p.name}{p.nickname ? ` (${p.nickname})` : ''}</span>
                <span className="cari-tahun">{[yearLabel(p.birthDate), dups.has(p.name.trim().toLocaleLowerCase('id')) ? parentHint(p, byId) : ''].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
