import { useMemo } from 'react';
import type { Person } from '../db/database';
import { yearLabel } from '../utils/fuzzyDate';
import { duplicateNames, parentHint } from '../utils/personLabel';
import './PersonList.css';

function meta(p: Person, hint: string): string {
  const born = yearLabel(p.birthDate);
  const died = yearLabel(p.deathDate);
  const years = !p.isAlive ? `${born || '?'}–${died || '?'}` : born;
  return [years, p.birthPlace, hint].filter(Boolean).join(' · ');
}

/** Daftar ringkas: satu baris per orang agar ratusan anggota muat banyak per layar. */
export function PersonList({ persons, onSelect }: { persons: Person[]; onSelect: (id: string) => void }) {
  const byId = useMemo(() => new Map(persons.map(p => [p.id, p])), [persons]);
  const dups = useMemo(() => duplicateNames(persons), [persons]);
  const sorted = [...persons].sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
  return (
    <ul className="pl-list">
      {sorted.map(p => {
        // Nama kembar diberi keterangan orang tua agar bisa dibedakan.
        const text = meta(p, dups.has(p.name.trim().toLocaleLowerCase('id')) ? parentHint(p, byId) : '');
        return (
          <li key={p.id}>
            <button type="button" className={`pl-row ${p.gender === 'female' ? 'f' : 'm'} ${p.isAlive ? '' : 'wafat'}`}
              onClick={() => onSelect(p.id)}>
              <span className="pl-dot" aria-hidden="true">{p.name.trim().charAt(0).toUpperCase()}</span>
              <span className="pl-name">
                {p.name}
                {p.nickname ? <span className="pl-nick"> ({p.nickname})</span> : null}
              </span>
              {text && <span className="pl-meta">{text}</span>}
              {!p.isAlive && <span className="pl-cross">{p.gender === 'female' ? 'Almh.' : 'Alm.'}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
