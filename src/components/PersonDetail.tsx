import { useState, useEffect } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import type { Person } from '../db/database';
import { getPhotoUrl } from '../utils/fileStorage';
import { PersonForm } from './PersonForm';

interface PersonDetailProps {
  person: Person | null;
  onClose: () => void;
}

export function PersonDetail({ person, onClose }: PersonDetailProps) {
  const { getSpouses, getChildren, getParents, getSiblings, removePerson, setCurrentPerson } = useFamilyStore();
  const [spouses, setSpouses] = useState<Person[]>([]);
  const [children, setChildren] = useState<Person[]>([]);
  const [parents, setParents] = useState<{ father?: Person; mother?: Person }>({});
  const [siblings, setSiblings] = useState<Person[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!person) return;
    loadRelations();
    loadPhoto();
  }, [person]);

  const loadRelations = async () => {
    if (!person) return;
    const [spousesData, childrenData, parentsData, siblingsData] = await Promise.all([
      getSpouses(person.id),
      getChildren(person.id),
      getParents(person.id),
      getSiblings(person.id)
    ]);
    setSpouses(spousesData);
    setChildren(childrenData);
    setParents(parentsData);
    setSiblings(siblingsData);
  };

  const loadPhoto = async () => {
    if (person?.photoPath) {
      const url = await getPhotoUrl(person.photoPath);
      setPhotoUrl(url);
    }
  };

  const handleDelete = async () => {
    if (!person || !window.confirm(`Hapus ${person.name} dan semua relasinya?`)) return;
    setIsDeleting(true);
    try {
      await removePerson(person.id);
      onClose();
    } catch (error) {
      alert('Gagal menghapus: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditSuccess = () => {
    setShowEditForm(false);
    loadRelations();
    loadPhoto();
  };

  if (!person) return null;

  const genderIcon = (gender: string) => {
  const icon = gender === 'male' ? '♂' : gender === 'female' ? '♀' : '⚧';
  return <span className={`gender-icon ${gender === 'male' ? 'male' : 'female'}`}>{icon}</span>;
};
  const genderLabel = person.gender === 'male' ? 'Laki-laki' : person.gender === 'female' ? 'Perempuan' : 'Lainnya';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{person.name} {genderIcon(person.gender)}</h2>
            <span className="gender-badge">{genderLabel}</span>
          </div>
          <div className="header-actions">
            <button className="btn btn-secondary" onClick={() => setShowEditForm(true)} disabled={showEditForm}>
              ✏️ Edit
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? 'Menghapus...' : '🗑️ Hapus'}
            </button>
            <button className="modal-close" onClick={onClose}>✕</button>
          </div>
        </div>

        {showEditForm ? (
          <PersonForm person={person} onClose={() => setShowEditForm(false)} onSuccess={handleEditSuccess} />
        ) : (
          <div className="modal-body person-detail">
            <div className="detail-header">
              <div className="photo-section">
                {photoUrl ? (
                  <img src={photoUrl} alt={person.name} className="person-photo" />
                ) : (
                  <div className="person-photo placeholder">{genderIcon(person.gender)}</div>
                )}
              </div>

              <div className="basic-info">
                {person.birthDate && (
                  <div className="info-row">
                    <span className="label">Lahir:</span>
                    <span className="value">{formatDate(person.birthDate)} {person.birthPlace ? `, ${person.birthPlace}` : ''}</span>
                  </div>
                )}
                {person.deathDate && (
                  <div className="info-row">
                    <span className="label">Wafat:</span>
                    <span className="value">{formatDate(person.deathDate)} {person.deathPlace ? `, ${person.deathPlace}` : ''}</span>
                  </div>
                )}
                {!person.deathDate && person.birthDate && (
                  <div className="info-row">
                    <span className="label">Usia:</span>
                    <span className="value">{calculateAge(person.birthDate)} tahun</span>
                  </div>
                )}
                {person.bio && (
                  <div className="bio">
                    <span className="label">Bio:</span>
                    <p>{person.bio}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="relations-grid">
              <RelationCard title="Orang Tua" icon="👨‍👩‍👧">
                {parents.father && (
                  <PersonLink person={parents.father} relation="Ayah" onClick={() => setCurrentPerson(parents.father!.id)} />
                )}
                {parents.mother && (
                  <PersonLink person={parents.mother} relation="Ibu" onClick={() => setCurrentPerson(parents.mother!.id)} />
                )}
                {!parents.father && !parents.mother && <p className="empty">Belum diisi</p>}
              </RelationCard>

              <RelationCard title={`Pasangan (${spouses.length})`} icon="💑">
                {spouses.map(s => (
                  <PersonLink key={s.id} person={s} relation="Pasangan" onClick={() => setCurrentPerson(s.id)} />
                ))}
                {spouses.length === 0 && <p className="empty">Belum ada pasangan</p>}
              </RelationCard>

              <RelationCard title={`Anak (${children.length})`} icon="👶">
                {children.map(c => (
                  <PersonLink key={c.id} person={c} relation="Anak" onClick={() => setCurrentPerson(c.id)} />
                ))}
                {children.length === 0 && <p className="empty">Belum ada anak</p>}
              </RelationCard>

              <RelationCard title={`Saudara Kandung (${siblings.length})`} icon="👫">
                {siblings.map(s => (
                  <PersonLink key={s.id} person={s} relation="Saudara" onClick={() => setCurrentPerson(s.id)} />
                ))}
                {siblings.length === 0 && <p className="empty">Tidak ada saudara kandung</p>}
              </RelationCard>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PersonLink({ person, relation, onClick }: { person: Person; relation: string; onClick: () => void }) {
  const genderIcon = (gender: string) => {
  const icon = gender === 'male' ? '♂' : gender === 'female' ? '♀' : '⚧';
  return <span className={`gender-icon ${gender === 'male' ? 'male' : 'female'}`}>{icon}</span>;
};
  return (
    <button className="person-link" onClick={onClick}>
      <span className="person-name">{person.name} {genderIcon(person.gender)}</span>
      <span className="person-relation">{relation}</span>
      {person.birthDate && <span className="person-year">({person.birthDate.split('-')[0]})</span>}
    </button>
  );
}

function RelationCard({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <div className="relation-card">
      <h4><span>{icon}</span> {title}</h4>
      <div className="relation-list">{children}</div>
    </div>
  );
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

function calculateAge(birthDate: string): number {
  const birth = new Date(birthDate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}