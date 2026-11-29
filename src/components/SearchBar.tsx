import { useState, useEffect, useRef } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import type { Person } from '../db/database';
import { debounce } from '../utils/helpers';

interface SearchBarProps {
  onSelect: (person: Person) => void;
  placeholder?: string;
}

export function SearchBar({ onSelect, placeholder = 'Cari nama anggota keluarga...' }: SearchBarProps) {
  const { search, searchResults, searchQuery } = useFamilyStore();
  const [localQuery, setLocalQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const debouncedSearch = useRef(debounce((q: string) => search(q), 300)).current;

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalQuery(value);
    debouncedSearch(value);
    setShowResults(true);
    setHighlightIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showResults || searchResults.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightIndex(prev => Math.min(prev + 1, searchResults.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightIndex(prev => Math.max(prev - 1, -1));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightIndex >= 0) {
          onSelect(searchResults[highlightIndex]);
          setShowResults(false);
          setLocalQuery('');
          inputRef.current?.blur();
        }
        break;
      case 'Escape':
        setShowResults(false);
        setHighlightIndex(-1);
        break;
    }
  };

  const handleResultClick = (person: Person) => {
    onSelect(person);
    setShowResults(false);
    setLocalQuery('');
    inputRef.current?.blur();
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node) &&
          resultsRef.current && !resultsRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const genderIcon = (gender: string) => {
  const icon = gender === 'male' ? '♂' : gender === 'female' ? '♀' : '⚧';
  return <span className={`gender-icon ${gender === 'male' ? 'male' : 'female'}`}>{icon}</span>;
};

  return (
    <div className="search-container">
      <div className="search-input-wrapper">
        <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={localQuery}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowResults(localQuery.length > 0 || searchResults.length > 0)}
          placeholder={placeholder}
          className="search-input"
          autoComplete="off"
        />
        {localQuery && (
          <button className="search-clear" onClick={() => { setLocalQuery(''); search(''); inputRef.current?.focus(); }}>
            ✕
          </button>
        )}
      </div>

      {showResults && (localQuery || searchResults.length > 0) && (
        <div ref={resultsRef} className="search-results">
          {searchResults.length === 0 && localQuery ? (
            <div className="search-empty">Tidak ditemukan: "{localQuery}"</div>
          ) : (
            searchResults.map((person, index) => (
              <button
                key={person.id}
                className={`search-result-item ${index === highlightIndex ? 'highlighted' : ''}`}
                onClick={() => handleResultClick(person)}
                onMouseEnter={() => setHighlightIndex(index)}
              >
                <div className="result-avatar">{genderIcon(person.gender)}</div>
                <div className="result-info">
                  <span className="result-name">{person.name}</span>
                  <span className="result-meta">
                    {person.birthDate ? `Lahir: ${person.birthDate.split('-')[0]}` : ''}
                    {person.deathDate ? ` • Wafat: ${person.deathDate.split('-')[0]}` : ''}
                    {person.birthPlace ? ` • ${person.birthPlace}` : ''}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}