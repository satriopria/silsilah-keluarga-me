import { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { useFamilyStore } from './store/useFamilyStore';
import { initDatabase } from './db/database';
import { saveBackupToFile, pickAndImportBackup } from './db/export';
import { FamilyChart } from './components/FamilyChart';
import { PersonDetail } from './components/PersonDetail';
import { SearchBar } from './components/SearchBar';
import { PersonForm } from './components/PersonForm';
import type { Person } from './db/database';
import './App.css';

function App() {
  const {
    persons,
    currentPersonId,
    viewMode,
    generationStats,
    error,
    loadAll,
    loadStats,
    setCurrentPerson,
    setViewMode,
    setTheme,
    clearError,
    theme
  } = useFamilyStore();

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        clearError();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [error, clearError]);

  const [showPersonDetail, setShowPersonDetail] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const init = async () => {
      try {
        await initDatabase();
        await loadAll();
        await loadStats();
      } catch (err) {
        console.error('Database initialization failed:', err);
      }
    };
    init();
  }, [loadAll, loadStats]);



  const handlePersonSelect = useCallback((person: Person | string) => {
    const personId = typeof person === 'string' ? person : person.id;
    setCurrentPerson(personId);
    setShowPersonDetail(true);
  }, [setCurrentPerson]);

  const handleAddPerson = useCallback(() => {
    setShowAddForm(true);
  }, []);

  const handleAddSuccess = useCallback(() => {
    setShowAddForm(false);
    loadAll();
    loadStats();
  }, [loadAll, loadStats]);

  const handleExport = async () => {
    try {
      await saveBackupToFile();
      alert('Backup berhasil disimpan!');
    } catch (err) {
      alert('Gagal export: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
    setShowExportDialog(false);
  };

  const handleImport = async () => {
    const result = await pickAndImportBackup();
    if (result.success) {
      alert(`Import berhasil: ${result.stats?.persons} orang, ${result.stats?.marriages} pernikahan`);
      await loadAll();
      await loadStats();
    } else {
      alert('Import gagal: ' + result.message);
    }
    setShowImportDialog(false);
  };

  const currentPerson = persons.find(p => p.id === currentPersonId);
  const rootPerson = persons.find(p => p.generation === 0) || persons[0];

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <h1>🌳 Silsilah Keluarga</h1>
        </div>
        <div className="header-center">
          <SearchBar onSelect={handlePersonSelect} />
        </div>
        <div className="header-right">
          <div className="view-toggle" role="group" aria-label="Tampilan">
            <button
              className={viewMode === 'tree' ? 'active' : ''}
              onClick={() => setViewMode('tree')}
              title="Pohon (Tree)"
            >🌲</button>
            <button
              className={viewMode === 'list' ? 'active' : ''}
              onClick={() => setViewMode('list')}
              title="Daftar"
            >📋</button>
            <button
              className={viewMode === 'relation' ? 'active' : ''}
              onClick={() => setViewMode('relation')}
              title="Daftar Relasi"
            >🔗</button>
          </div>
          <button className="btn btn-primary btn-add-sm" onClick={handleAddPerson}>➕ Tambah</button>
          <button className="btn btn-secondary" aria-label="Pengaturan" onClick={() => setShowSettings(true)}>⚙️</button>
          {showSettings && (
            <div className="modal-overlay" onClick={() => setShowSettings(false)}>
              <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>Pengaturan</h2>
                  <button className="modal-close" onClick={() => setShowSettings(false)}>✕</button>
                </div>
                <div className="modal-body" style={{ padding: 0 }}>
                    <button style={{width: '100%', padding: '16px', textAlign: 'left', display: 'block'}} onClick={() => { setShowExportDialog(true); setShowSettings(false); }}>📤 Export Backup (JSON)</button>
                    <button style={{width: '100%', padding: '16px', textAlign: 'left', display: 'block'}} onClick={() => { setShowImportDialog(true); setShowSettings(false); }}>📥 Import Backup</button>
                    <hr />
                    <button style={{width: '100%', padding: '16px', textAlign: 'left', display: 'block'}} onClick={() => { setShowAddForm(true); setShowSettings(false); }}>➕ Tambah Anggota</button>
                    <button style={{width: '100%', padding: '16px', textAlign: 'left', display: 'block'}} onClick={() => { setTheme(theme === 'light' ? 'dark' : 'light'); setShowSettings(false); }}>{theme === 'light' ? '🌙 Mode Gelap' : '☀️ Mode Terang'}</button>
                    <hr />
                    <button style={{width: '100%', padding: '16px', textAlign: 'left', display: 'block'}} onClick={() => { if(confirm('Hapus SEMUA data?')) { localStorage.clear(); location.reload(); } }}>🗑️ Reset Semua Data</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div className="error-toast" onClick={clearError}>
          ⚠️ {error}
        </div>
      )}

      <main className="app-main">
        {viewMode === 'list' && (
          <PersonListView 
            persons={persons} 
            onSelect={handlePersonSelect} 
            onAdd={handleAddPerson} 
          />
        )}
        {viewMode === 'relation' && (
          <RelationListView 
            persons={persons} 
            onSelect={handlePersonSelect} 
            onAdd={handleAddPerson} 
          />
        )}
        {viewMode === 'tree' && (
          <ChartView
            rootPersonId={rootPerson?.id || ''}
            viewMode={viewMode}
            onPersonClick={(person: Person) => handlePersonSelect(person.id)}
            onAdd={handleAddPerson}
          />
        )}
      </main>

      <StatsBar stats={generationStats} total={persons.length} />

      {showPersonDetail && currentPerson && (
        <PersonDetail person={currentPerson} onClose={() => { setShowPersonDetail(false); }} />
      )}

      {showAddForm && (
        <PersonForm person={null} onClose={() => setShowAddForm(false)} onSuccess={handleAddSuccess} />
      )}

      {showExportDialog && (
        <ConfirmDialog
          title="Export Backup"
          message="Simpan file JSON backup ke perangkat? File berisi semua data keluarga dan bisa dipulihkan kapan saja."
          onConfirm={handleExport}
          onCancel={() => setShowExportDialog(false)}
          confirmText="Export"
        />
      )}

      {showImportDialog && (
        <ConfirmDialog
          title="Import Backup"
          message="⚠️ Import akan MENGHAPUS semua data saat ini dan diganti dengan data dari file backup. Lanjutkan?"
          onConfirm={handleImport}
          onCancel={() => setShowImportDialog(false)}
          confirmText="Import"
          confirmClass="btn-danger"
        />
      )}
    </div>
  );
}

function PersonListView({ persons, onSelect, onAdd }: { persons: Person[]; onSelect: (person: Person | string) => void; onAdd: () => void }) {
  const genderIcon = (gender: string) => gender === 'male' ? '♂' : gender === 'female' ? '♀' : '⚧';

  if (persons.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🌱</div>
        <h2>Belum ada data keluarga</h2>
        <p>Mulai dengan menambah anggota keluarga pertama (biasanya leluhur tertua)</p>
        <button className="btn btn-primary" onClick={onAdd}>➕ Tambah Anggota Pertama</button>
      </div>
    );
  }

  return (
    <div className="person-list">
      {persons.map(person => (
        <button key={person.id} className="person-card" onClick={() => onSelect(person.id)}>
          <div className="card-avatar">{genderIcon(person.gender)}</div>
          <div className="card-info">
            <div className="card-name">{person.name}</div>
            <div className="card-meta">
              {person.birthDate && `Lahir: ${person.birthDate.split('-')[0]}`}
              {person.birthPlace && ` • ${person.birthPlace}`}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function RelationListView({ persons, onSelect, onAdd }: { persons: Person[]; onSelect: (person: Person | string) => void; onAdd: () => void }) {
  const genderIcon = (gender: string) => gender === 'male' ? '♂' : gender === 'female' ? '♀' : '⚧';

  if (persons.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🌱</div>
        <h2>Belum ada data relasi</h2>
        <button className="btn btn-primary" onClick={onAdd}>➕ Tambah Anggota Pertama</button>
      </div>
    );
  }

  const sortedPersons = [...persons].sort((a, b) => a.generation - b.generation);

  return (
    <div className="person-list relation-list">
      {sortedPersons.map(person => (
        <button key={person.id} className="person-card" onClick={() => onSelect(person.id)}>
          <div className="card-avatar">{genderIcon(person.gender)}</div>
          <div className="card-info">
            <div className="card-name">{person.name} <span className="generation-badge">Gen {person.generation}</span></div>
            <div className="card-relations">
              {person.fatherId && <span className="relation-tag">👨 Ayah</span>}
              {person.motherId && <span className="relation-tag">👩 Ibu</span>}
              {person.spouseIds.length > 0 && <span className="relation-tag">💑 {person.spouseIds.length} Pasangan</span>}
              {person.childIds.length > 0 && <span className="relation-tag">👶 {person.childIds.length} Anak</span>}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function ChartView({ rootPersonId, viewMode, onPersonClick, onAdd }: { rootPersonId: string; viewMode: 'tree' | 'fan'; onPersonClick: (person: Person) => void; onAdd: () => void }) {
  if (!rootPersonId) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🌳</div>
        <h2>Belum ada data untuk divisualisasikan</h2>
        <p>Tambah anggota keluarga pertama untuk memulai pohon silsilah</p>
        <button className="btn btn-primary" onClick={onAdd}>➕ Tambah Anggota Pertama</button>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <FamilyChart
        rootPersonId={rootPersonId}
        viewMode={viewMode}
        onPersonClick={onPersonClick}
        className="family-chart"
      />
    </div>
  );
}

function StatsBar({ stats, total }: { stats: { generation: number; count: number }[]; total: number }) {
  return (
    <footer className="stats-bar">
      <div className="stat-total">👥 Total: <strong>{total}</strong> orang</div>
      <div className="stat-generations">
        {stats.map(s => (
          <span key={s.generation} className="gen-badge">Gen {s.generation}: {s.count}</span>
        ))}
        {stats.length === 0 && <span className="gen-badge">Belum ada generasi</span>}
      </div>
      <div className="stat-platform">📱 {Capacitor.getPlatform() === 'web' ? 'PWA' : 'APK'}</div>
    </footer>
  );
}

function ConfirmDialog({ title, message, onConfirm, onCancel, confirmText = 'Ya', confirmClass = 'btn-primary' }: {
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  confirmClass?: string;
}) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onCancel}>✕</button>
        </div>
        <div className="modal-body">
          <p>{message}</p>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onCancel}>Batal</button>
          <button className={`btn ${confirmClass}`} onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}

export default App;