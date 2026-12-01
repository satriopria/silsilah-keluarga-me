import { useState, useEffect } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import { pickImage, validateImageFile, savePhoto } from '../utils/fileStorage';
import { getAllPersons } from '../db/repository';
import type { Person } from '../db/database';

type Gender = 'male' | 'female';

interface FormData {
  name: string;
  nickname: string;
  gender: Gender;
  birthDate: string;
  deathDate: string;
  birthPlace: string;
  deathPlace: string;
  isAlive: boolean;
  bio: string;
  photoPath: string;
  fatherId: string;
  motherId: string;
  spouseId: string;
  childIds: string[];
  generation: number;
}

interface PersonFormProps {
  person?: Person | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function PersonForm({ person, onClose, onSuccess }: PersonFormProps) {
  const { persons, addPerson, editPerson } = useFamilyStore();
  const isEditing = !!person;

  const [formData, setFormData] = useState<FormData>({
    name: '',
    nickname: '',
    gender: 'male',
    birthDate: '',
    deathDate: '',
    birthPlace: '',
    deathPlace: '',
    isAlive: true,
    bio: '',
    photoPath: '',
    fatherId: '',
    motherId: '',
    spouseId: '',
    childIds: [],
    generation: 0
  });

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (person) {
      setFormData({
        name: person.name,
        nickname: person.nickname || '',
        gender: person.gender,
        birthDate: person.birthDate || '',
        deathDate: person.deathDate || '',
        birthPlace: person.birthPlace || '',
        deathPlace: person.deathPlace || '',
        isAlive: person.isAlive,
        bio: person.bio || '',
        photoPath: person.photoPath || '',
        fatherId: person.fatherId || '',
        motherId: person.motherId || '',
        spouseId: person.spouseId || '',
        childIds: person.childIds,
        generation: person.generation
      });
      if (person.photoPath) {
        setPhotoPreview(person.photoPath);
      }
    }
  }, [person]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = 'Nama wajib diisi';
    if (formData.birthDate && formData.deathDate && formData.birthDate > formData.deathDate) {
      newErrors.deathDate = 'Tanggal wafat harus setelah tanggal lahir';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const calculateGeneration = async (): Promise<number> => {
    let gen = 0;
    const allPersons = await getAllPersons();
    
    if (formData.fatherId) {
      const father = allPersons.find(p => p.id === formData.fatherId);
      if (father && father.generation >= 0) {
        gen = Math.max(gen, father.generation + 1);
      }
    }
    
    if (formData.motherId) {
      const mother = allPersons.find(p => p.id === formData.motherId);
      if (mother && mother.generation >= 0) {
        gen = Math.max(gen, mother.generation + 1);
      }
    }
    
    return gen;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const generation = await calculateGeneration();
      const data = { ...formData, generation };

      if (photoFile) {
        const personId = person?.id || crypto.randomUUID();
        data.photoPath = await savePhoto(photoFile, personId);
      }

      if (isEditing && person) {
        await editPerson(person.id, data);
      } else {
        await addPerson(data);
      }

      onSuccess();
      onClose();
    } catch (error) {
      setErrors({ submit: error instanceof Error ? error.message : 'Gagal menyimpan' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePhotoPick = async () => {
    const file = await pickImage();
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setErrors({ photo: validation.error || 'File tidak valid' });
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setErrors({});
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setFormData(prev => ({ ...prev, photoPath: '' }));
  };

  const genderOptions: Array<{ value: Gender; label: string; icon: string }> = [
    { value: 'male', label: 'Laki-laki', icon: '♂' },
    { value: 'female', label: 'Perempuan', icon: '♀' }
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{isEditing ? 'Edit Anggota Keluarga' : 'Tambah Anggota Keluarga'}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="name">Nama *</label>
              <input
                id="name"
                type="text"
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Nama lengkap"
                className={errors.name ? 'error' : ''}
              />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="nickname">Nama Panggilan</label>
              <input
                id="nickname"
                type="text"
                value={formData.nickname}
                onChange={e => setFormData(prev => ({ ...prev, nickname: e.target.value }))}
                placeholder="Panggilan akrab"
              />
            </div>

            <div className="form-group">
              <label>Jenis Kelamin *</label>
              <div className="gender-selector">
                {genderOptions.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`gender-btn ${formData.gender === opt.value ? 'active' : ''} ${formData.gender === 'female' && opt.value === 'female' ? 'female-active' : ''}`}
                    onClick={() => setFormData(prev => ({ ...prev, gender: opt.value }))}
                  >
                    <span>{opt.icon}</span> {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="birthDate">Tanggal Lahir</label>
              <input
                id="birthDate"
                type="date"
                max={new Date().toISOString().split('T')[0]}
                value={formData.birthDate}
                onChange={e => setFormData(prev => ({ ...prev, birthDate: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="birthPlace">Tempat Lahir</label>
              <input
                id="birthPlace"
                type="text"
                value={formData.birthPlace}
                onChange={e => setFormData(prev => ({ ...prev, birthPlace: e.target.value }))}
                placeholder="Kota/Desa, Provinsi"
              />
            </div>

            <div className="form-group form-group-full">
              <label>Status Kehidupan</label>
              <div className="segmented-control">
                <button type="button" className={formData.isAlive ? 'active' : ''} onClick={() => setFormData(prev => ({ ...prev, isAlive: true }))}>Masih hidup</button>
                <button type="button" className={!formData.isAlive ? 'active' : ''} onClick={() => setFormData(prev => ({ ...prev, isAlive: false }))}>Sudah meninggal</button>
              </div>
            </div>

            {!formData.isAlive && <>
            <div className="form-group">
              <label htmlFor="deathDate">Tanggal Wafat</label>
              <input
                id="deathDate"
                type="date"
                max={new Date().toISOString().split('T')[0]}
                value={formData.deathDate}
                onChange={e => setFormData(prev => ({ ...prev, deathDate: e.target.value }))}
                className={errors.deathDate ? 'error' : ''}
              />
              {errors.deathDate && <span className="error-text">{errors.deathDate}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="deathPlace">Tempat Wafat</label>
              <input
                id="deathPlace"
                type="text"
                value={formData.deathPlace}
                onChange={e => setFormData(prev => ({ ...prev, deathPlace: e.target.value }))}
                placeholder="Kota/Desa, Provinsi"
              />
            </div>
            </>}
          </div>

          <div className="form-group">
            <label htmlFor="bio">Biografi / Catatan</label>
            <textarea
              id="bio"
              rows={3}
              value={formData.bio}
              onChange={e => setFormData(prev => ({ ...prev, bio: e.target.value }))}
              placeholder="Cerita hidup, pekerjaan, prestasi, dll."
            />
          </div>

          <div className="form-group">
            <label>Foto</label>
            <div className="photo-upload">
              {photoPreview ? (
                <div className="photo-preview">
                  <img src={photoPreview} alt="Preview" />
                  <button type="button" className="btn-remove" onClick={removePhoto}>Hapus</button>
                </div>
              ) : (
                <button type="button" className="btn-photo" onClick={handlePhotoPick}>
                  📷 Pilih Foto
                </button>
              )}
              {errors.photo && <span className="error-text">{errors.photo}</span>}
            </div>
          </div>

          <section className="family-relations-section" aria-labelledby="family-relations-title">
            <h3 id="family-relations-title">Hubungan Keluarga</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="fatherId">Ayah</label>
                <select
                  id="fatherId"
                  value={formData.fatherId}
                  onChange={e => setFormData(prev => ({ ...prev, fatherId: e.target.value }))}
                >
                  <option value="">-- Pilih Ayah --</option>
                  {persons.filter(p => p.gender === 'male').map(p => (
                    <option key={p.id} value={p.id}>{p.name} {p.birthDate ? `(${p.birthDate.split('-')[0]})` : ''}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="motherId">Ibu</label>
                <select
                  id="motherId"
                  value={formData.motherId}
                  onChange={e => setFormData(prev => ({ ...prev, motherId: e.target.value }))}
                >
                  <option value="">-- Pilih Ibu --</option>
                  {persons.filter(p => p.gender === 'female').map(p => (
                    <option key={p.id} value={p.id}>{p.name} {p.birthDate ? `(${p.birthDate.split('-')[0]})` : ''}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="spouseId">Pasangan</label>
                <select
                  id="spouseId"
                  value={formData.spouseId}
                  onChange={e => setFormData(prev => ({ ...prev, spouseId: e.target.value }))}
                >
                  <option value="">-- Pilih Pasangan --</option>
                  {persons.filter(p => p.id !== person?.id).map(p => (
                    <option key={p.id} value={p.id}>{p.name} {p.birthDate ? `(${p.birthDate.split('-')[0]})` : ''}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Anak</label>
                <div className="relation-picker">
                  {persons.filter(p => p.id !== person?.id).map(p => (
                    <label key={p.id} className="relation-option">
                      <input type="checkbox" checked={formData.childIds.includes(p.id)} onChange={e => setFormData(prev => ({ ...prev, childIds: e.target.checked ? [...prev.childIds, p.id] : prev.childIds.filter(id => id !== p.id) }))} />
                      <span>{p.name}</span>
                    </label>
                  ))}
                  {!persons.some(p => p.id !== person?.id) && <small>Belum ada anggota lain</small>}
                </div>
              </div>
            </div>
          </section>

          {errors.submit && <div className="error-banner">{errors.submit}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Menyimpan...' : (isEditing ? 'Simpan Perubahan' : 'Tambah')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}