import { useEffect, useMemo, useState } from 'react';
import { useFamilyStore } from '../store/useFamilyStore';
import { pickImage, validateImageFile, savePhoto, getPhotoUrl } from '../utils/fileStorage';
import { getMarriagesByPerson, createMarriage, updateMarriage, deleteMarriage } from '../db/repository';
import type { Person, Marriage } from '../db/database';
import './PersonForm.css';

type Gender = 'male' | 'female';
interface FormData { name:string; nickname:string; gender:Gender; birthDate:string; deathDate:string; birthPlace:string; deathPlace:string; isAlive:boolean; bio:string; photoPath:string; fatherId:string; motherId:string; childIds:string[]; generation:number; }
interface Props { person?: Person|null; onClose:()=>void; onSuccess:()=>void; }
const EMPTY:FormData={name:'',nickname:'',gender:'male',birthDate:'',deathDate:'',birthPlace:'',deathPlace:'',isAlive:true,bio:'',photoPath:'',fatherId:'',motherId:'',childIds:[],generation:0};
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const label=(p:Person)=>`${p.name}${p.birthDate?` (${p.birthDate.slice(0,4)})`:''}`;
const newId=()=>typeof crypto!=='undefined'&&'randomUUID' in crypto?crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const today=()=>new Date().toISOString().slice(0,10);
function PersonSelect({id,value,onChange,options,empty}:{id:string;value:string;onChange:(v:string)=>void;options:Person[];empty:string}){return <select id={id} value={value} onChange={e=>onChange(e.target.value)}><option value="">{empty}</option>{options.map(p=><option key={p.id} value={p.id}>{label(p)}</option>)}</select>}
function ChildPicker({options,value,onChange}:{options:Person[];value:string[];onChange:(ids:string[])=>void}){const[q,setQ]=useState('');const byId=useMemo(()=>new Map(options.map(p=>[p.id,p])),[options]);const shown=useMemo(()=>{const n=norm(q.trim());return options.filter(p=>!value.includes(p.id)&&(!n||norm(p.name).includes(n))).slice(0,30)},[options,value,q]);return (
    <div className="anak">
      {value.length>0 && (
        <ul className="anak-chip">
          {value.map(id=>byId.get(id)&&(
            <li key={id}>
              <button type="button" onClick={()=>onChange(value.filter(v=>v!==id))}>
                {byId.get(id)!.name}
                <span>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input type="search" placeholder={`Cari di ${options.length} anggota`} value={q} onChange={e=>setQ(e.target.value)}/>
      <ul className="anak-daftar">
        {shown.map(p=><li key={p.id}><button type="button" onClick={()=>onChange([...value,p.id])}><span className={`titik ${p.gender==='male'?'l':'p'}`}/>{label(p)}<span className="plus">+</span></button></li>)}{!shown.length&&<li className="anak-kosong">{q?'Tidak ada nama yang cocok':'Tidak ada anggota lain'}</li>}
      </ul>
    </div>
  )
}

export function PersonForm({person,onClose,onSuccess}:Props){
  const {persons,addPerson,editPerson}=useFamilyStore();
  const editing=!!person;
  const [form,setForm]=useState<FormData>(EMPTY);
  const [initial,setInitial]=useState<FormData>(EMPTY);
  const [marriages,setMarriages]=useState<Marriage[]>([]);
  const [photoPreview,setPhotoPreview]=useState<string|null>(null);
  const [photoFile,setPhotoFile]=useState<File|null>(null);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [submitting,setSubmitting]=useState(false);
  const set=<K extends keyof FormData>(k:K,v:FormData[K])=>setForm(x=>({...x,[k]:v}));
  useEffect(()=>{if(!person)return;const loaded={...EMPTY,name:person.name,nickname:person.nickname||'',gender:person.gender,birthDate:person.birthDate||'',deathDate:person.deathDate||'',birthPlace:person.birthPlace||'',deathPlace:person.deathPlace||'',isAlive:person.isAlive,bio:person.bio||'',photoPath:person.photoPath||'',fatherId:person.fatherId||'',motherId:person.motherId||'',childIds:person.childIds||[],generation:person.generation};setForm(loaded);setInitial(loaded);getMarriagesByPerson(person.id).then(setMarriages);if(person.photoPath)getPhotoUrl(person.photoPath).then(setPhotoPreview).catch(()=>{});},[person]);
  useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old}},[]);
  const [marriageDraft, setMarriageDraft] = useState({ spouseId: '', marriageDate: '', marriagePlace: '', divorceDate: '' });
  const dirty=JSON.stringify(form)!==JSON.stringify(initial)||!!photoFile;
  const close=()=>{if(!dirty||confirm('Buang perubahan yang belum disimpan?'))onClose()};
  const others=useMemo(()=>persons.filter(p=>p.id!==person?.id).sort((a,b)=>a.name.localeCompare(b.name,'id')),[persons,person]);
  const fathers=others.filter(p=>p.gender==='male'&&!form.childIds.includes(p.id));
  const mothers=others.filter(p=>p.gender==='female'&&!form.childIds.includes(p.id));
  const children=others.filter(p=>p.id!==form.fatherId&&p.id!==form.motherId);
  
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(!form.name.trim()){setErrors({name:'Nama wajib diisi'});return}
    setSubmitting(true);
    try{
      // Ensure persons array is up-to-date before calculation
      const currentPersons = persons;
      
      const data = {
        ...form,
        spouseIds: [],
        name: form.name.trim(),
        deathDate: form.isAlive ? '' : form.deathDate,
        deathPlace: form.isAlive ? '' : form.deathPlace,
        generation: Math.max(
          0,
          ...[form.fatherId, form.motherId].filter(id => id && id !== '').map(id => {
            const parent = currentPersons.find(p => p.id === id);
            return parent ? parent.generation + 1 : 1; // If parent exists, generation is parent's + 1; if not, treat as root (1)
          })
        )
      };
      
      let id = person?.id;
      if(photoFile){
        id = id || newId();
        data.photoPath = await savePhoto(photoFile, id);
      }
      if(editing&&person){
        await editPerson(person.id, data);
      } else {
        await addPerson(data);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Gagal menyimpan' });
    } finally {
      setSubmitting(false);
    }
  };
  
  const addMarriage = async () => {
    if (!person || !marriageDraft.spouseId || marriageDraft.spouseId === person.id) return;
    const spouse = persons.find(p => p.id === marriageDraft.spouseId);
    if (!spouse) return;
    const marriage = await createMarriage({
      husbandId: person.gender === 'male' ? person.id : spouse.id,
      wifeId: person.gender === 'female' ? person.id : spouse.id,
      marriageDate: marriageDraft.marriageDate || undefined,
      marriagePlace: marriageDraft.marriagePlace || undefined,
      divorceDate: marriageDraft.divorceDate || undefined,
    });
    setMarriages(current => [...current, marriage]);
    setMarriageDraft({ spouseId: '', marriageDate: '', marriagePlace: '', divorceDate: '' });
  };
  
  const setDivorce = async (marriage: Marriage, value: string) => {
    const updated = await updateMarriage(marriage.id, { divorceDate: value || undefined });
    if (updated) setMarriages(current => current.map(item => item.id === updated.id ? updated : item));
  };
  
  const removeMarriage = async (marriage: Marriage) => {
    if (!confirm('Hapus hubungan pernikahan ini?')) return;
    await deleteMarriage(marriage.id);
    setMarriages(current => current.filter(item => item.id !== marriage.id));
  };
  
  const photo=async()=>{
    const f=await pickImage();
    if(!f)return;
    const check=validateImageFile(f);
    if(!check.valid){setErrors({photo:check.error||'Foto tidak valid'});return}
    setPhotoFile(f);
    setPhotoPreview(URL.createObjectURL(f))
  };
  const initials=form.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('');
  
  return (
    <div className="lembar-latar">
      <form className="lembar" onSubmit={submit}>
        <header className="lembar-header">
          <h2>{editing?'Ubah anggota':'Tambah anggota'}</h2>
          <button type="button" className="lembar-close" onClick={close}>×</button>
        </header>
        <div className="form-badan">
          <div className="identitas">
            <div className="foto">
              <button type="button" className={`foto-bulat ${form.gender==='male'?'l':'p'}`} onClick={photo}>
                {photoPreview?<img src={photoPreview} alt=""/>:initials||'📷'}
              </button>
            </div>
            <div className="identitas-isi">
              <div className="form-group">
                <label>Nama lengkap</label>
                <input value={form.name} onChange={e=>set('name',e.target.value)}/>
                {errors.name&&<span className="error-text">{errors.name}</span>}
              </div>
              <div className="form-group">
                <label>Nama panggilan</label>
                <input value={form.nickname} onChange={e=>set('nickname',e.target.value)}/>
              </div>
              <div className="form-group">
                <span className="label">Jenis kelamin</span>
                <div className="seg-form">
                  <button type="button" className={form.gender==='male'?'aktif l':''} onClick={()=>set('gender','male')}>Laki-laki</button>
                  <button type="button" className={form.gender==='female'?'aktif p':''} onClick={()=>set('gender','female')}>Perempuan</button>
                </div>
              </div>
              <div className="form-group">
                <span className="label">Status</span>
                <div className="seg-form">
                  <button type="button" className={form.isAlive?'aktif':''} onClick={()=>set('isAlive',true)}>Hidup</button>
                  <button type="button" className={!form.isAlive?'aktif':''} onClick={()=>set('isAlive',false)}>Wafat</button>
                </div>
              </div>
              <div className="form-group">
                <label>Tanggal lahir</label>
                <input type="date" max={today()} value={form.birthDate} onChange={e=>set('birthDate',e.target.value)}/>
              </div>
              <div className="form-group">
                <label>Tempat lahir</label>
                <input value={form.birthPlace} onChange={e=>set('birthPlace',e.target.value)}/>
              </div>
              <div className="form-group">
                <label>Father ID</label>
                <input value={form.fatherId} onChange={e=>set('fatherId',e.target.value)}/>
              </div>
              <div className="form-group">
                <label>Mother ID</label>
                <input value={form.motherId} onChange={e=>set('motherId',e.target.value)}/>
              </div>
            </div>
          </div>
          <div className="dua">
            <div className="form-group">
              <label>Tanggal lahir</label>
              <input type="date" max={today()} value={form.birthDate} onChange={e=>set('birthDate',e.target.value)}/>
            </div>
            <div className="form-group">
              <label>Tempat lahir</label>
              <input value={form.birthPlace} onChange={e=>set('birthPlace',e.target.value)}/>
            </div>
          </div>
          {!form.isAlive && (
            <div className="dua">
              <div className="form-group">
                <label>Tanggal wafat</label>
                <input type="date" max={today()} value={form.deathDate} onChange={e=>set('deathDate',e.target.value)}/>
              </div>
              <div className="form-group">
                <label>Tempat wafat</label>
                <input value={form.deathPlace} onChange={e=>set('deathPlace',e.target.value)}/>
              </div>
            </div>
          )}
          {form.fatherId && <div className="form-group">
            <label>Ibu</label>
            <PersonSelect id="fatherId" value={form.fatherId} onChange={v=>set('fatherId',v)} options={fathers} empty="Pilih bapak"/>
          </div>}
          {form.motherId && <div className="form-group">
            <label>Ibu</label>
            <PersonSelect id="motherId" value={form.motherId} onChange={v=>set('motherId',v)} options={mothers} empty="Pilih ibu"/>
          </div>}
          <div className="form-group">
            <label>Bio</label>
            <textarea value={form.bio} onChange={e=>set('bio',e.target.value)} rows={3}/>
          </div>
          <div className="form-group">
            <label>Orang tua</label>
            <div className="person-link-container">
              <div className="person-link">Bapak: {form.fatherId ? (persons.find(p=>p.id===form.fatherId)?.name || 'ID TIDAK DIKENAL') : '—'}</div>
              <div className="person-link">Ibu: {form.motherId ? (persons.find(p=>p.id===form.motherId)?.name || 'ID TIDAK DIKENAL') : '—'}</div>
            </div>
          </div>
          <div className="form-group">
            <label>Anak</label>
            <div className="person-link-container">
              {children.map(c=> <div key={c.id} className="person-link">{c.name}</div>)}
            </div>
          </div>
          
          {(marriages.length>0 || marriageDraft.spouseId) && (
            <div className="marriages-section">
              <h3>Pernikahan</h3>
              {marriages.map(m=>{
                const husband=persons.find(p=>p.id===m.husbandId);
                const wife=persons.find(p=>p.id===m.wifeId);
                return <div key={m.id} className="pernikahan">
                  <span>{husband?.name||'—'} &amp; {wife?.name||'—'}</span>
                  <button type="button" onClick={()=>setDivorce(m,'')}>✕</button>
                </div>
              })}
              <div className="pernikahan-baru">
                <select value={marriageDraft.spouseId} onChange={e=>setMarriageDraft({...marriageDraft,spouseId:e.target.value})}>
                  <option value="">Pilih pasangan</option>
                  {others.filter(p=>p.id!==person?.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input type="date" value={marriageDraft.marriageDate} onChange={e=>setMarriageDraft({...marriageDraft,marriageDate:e.target.value})}/>
                <input value={marriageDraft.marriagePlace} onChange={e=>setMarriageDraft({...marriageDraft,marriagePlace:e.target.value})}/>
                <button type="button" className="btn" onClick={addMarriage}>Tambah</button>
              </div>
            </div>
          )}
        </div>
        <footer className="form-footer">
          <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting?'Menyimpan...':'Simpan'}</button>
          <button type="button" className="btn btn-secondary" onClick={close}>Batal</button>
        </footer>
      </form>
    </div>
  );
}
