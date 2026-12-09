import type { Person } from '../db/database';
import './PersonList.css';

const year = (v?: string) => v?.match(/\d{4}/)?.[0];

function meta(p: Person): string {
  const born = year(p.birthDate);
  const died = year(p.deathDate);
  const years = !p.isAlive ? `${born ?? '?'}–${died ?? '?'}` : born ?? '';
  return [years, p.birthPlace].filter(Boolean).join(' · ');
}

/** Daftar ringkas: satu baris per orang agar ratusan anggota muat banyak per layar. */
export function PersonList({ persons, onSelect }: { persons: Person[]; onSelect: (id: string) => void }) {
  const sorted = [...persons].sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
  return (
    <ul className="pl-list">
      {sorted.map(p => {
        const text = meta(p);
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
              {!p.isAlive && <span className="pl-cross" role="img" aria-label="wafat" title="Wafat">†</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
