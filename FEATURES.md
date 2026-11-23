# Fitur Aplikasi Silsilah Keluarga

## 1. Visualisasi Pohon Keluarga (Family Chart)

### 1.1 Mode Tampilan
- **Tree View (Pohon Vertikal)**: Layout Reingold-Tilford, arah ke bawah
- **Fan View (Kipas Radial)**: Layout radial, cocok untuk keluarga besar
- **List View (Daftar)**: Tampilan kartu linear dengan filter/generation badge

### 1.2 Interaksi Chart
- Pan (geser) dengan drag mouse/sentuh
- Zoom in/out dengan scroll/pinch
- Reset zoom & pusatkan (tombol kontrol)
- Klik node → buka detail anggota
- Dropdown pencarian orang di chart (search & pilih jadi main person)

### 1.3 Performa
- WebGL renderer untuk ribuan node
- Lazy load subtree on expand
- Depth control: ancestry/progeny (default 10 generasi)

---

## 2. Manajemen Anggota Keluarga (CRUD Person)

### 2.1 Tambah Anggota
Form lengkap:
- **Nama** (wajib)
- **Jenis Kelamin**: Laki-laki (♂) / Perempuan (♀) / Lainnya (⚧)
- **Tanggal Lahir** (date picker, max hari ini)
- **Tanggal Wafat** (opsional, validasi > lahir)
- **Tempat Lahir / Wafat**
- **Biografi/Catatan** (textarea)
- **Foto Profil** (pilih dari galeri/kamera, max 10MB, JPG/PNG/WebP/HEIC)
- **Hubungan Keluarga**:
  - Ayah (dropdown filter laki-laki)
  - Ibu (dropdown filter perempuan)
  - Pasangan (multi-select)
  - Anak (multi-select)
- **Generasi** (otomatis dihitung dari orang tua, root = 0)

### 2.2 Edit Anggota
- Semua field editable
- Foto: ganti/hapus
- Hubungan: update (sinkron dua arah otomatis)
- Validasi: nama wajib, wafat > lahir

### 2.3 Hapus Anggota
- Konfirmasi dialog
- Hapus cascading: relasi (marriages, child_ids, spouse_ids), media files
- Update orang tua/pasangan/anak (hapus referensi ke orang yg dihapus)

### 2.4 Detail Anggota (Modal)
- Foto besar + gender badge
- Info: lahir/wafat, tempat, usia (auto hitung jika masih hidup)
- Biografi
- **Relasi Cards**:
  - Orang Tua (Ayah/Ibu) → klik buka detail
  - Pasangan (jumlah) → klik buka detail
  - Anak (jumlah) → klik buka detail
  - Saudara Kandung (jumlah, dari ayah yang sama) → klik buka detail
- Tombol Edit & Hapus

---

## 3. Pencarian & Navigasi

### 3.1 Search Bar (Header)
- Debounce 300ms
- Cari by nama (LIKE %query%)
- **Keyboard Navigation**:
  - ↑/↓ pilih hasil
  - Enter buka detail
  - Escape tutup
- Highlight hasil terpilih
- Klik luar → tutup dropdown
- Clear button (✕) di input

### 3.2 Hasil Pencarian
- Avatar gender
- Nama
- Meta: lahir, wafat, tempat lahir
- Klik → buka PersonDetail, set sebagai current person di chart

---

## 4. Database & Persistensi (SQLite)

### 4.1 Schema
```sql
persons (id, name, gender, birth_date, death_date, birth_place, death_place, 
         bio, photo_path, father_id, mother_id, spouse_ids[], child_ids[], 
         generation, created_at, updated_at)

marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)

media_files (id, person_id, file_name, file_path, mime_type, size, created_at)
```

### 4.2 Indexes
- `idx_persons_father`, `idx_persons_mother`, `idx_persons_generation`
- `idx_marriages_husband`, `idx_marriages_wife`
- `idx_media_person`

### 4.3 Platform Support
- **Android**: Native SQLite (@capacitor-community/sqlite)
- **Web (PWA)**: SQLite via IndexedDB (initWebStore)

### 4.4 Operasi Repository
- `getAllPersons()` - urut generation, nama
- `getPerson(id)`
- `createPerson(data)` + updateFamilyLinks (sinkron 2 arah)
- `updatePerson(id, data)` + updateFamilyLinks
- `deletePerson(id)` + cascade
- `searchPersons(query)`
- `getGenerationStats()` - GROUP BY generation
- `getSpouses/Children/Parents/Siblings(id)`
- `createMarriage/getMarriagesByPerson`
- `addMediaFile/getMediaFiles/deleteMediaFile`

---

## 5. Foto Profil & File Storage

### 5.1 Simpan Foto
- Folder privat app: `files/family_photos/{personId}_{timestamp}.ext`
- Database simpan relative path: `file://family_photos/xxx.jpg`
- Convert ke base64 (Android) / blob URL (Web)

### 5.2 Ambil Foto
- Android: `Filesystem.readFile` → base64 data URL
- Web: blob URL / object URL

### 5.3 Hapus Foto
- Hapus file fisik + clear photo_path di DB

### 5.4 Validasi
- Max 10MB
- Type: image/jpeg, png, webp, heic, heif

---

## 6. Export/Import Backup (JSON)

### 6.1 Export
- File: `silsilah-backup-YYYY-MM-DD.json`
- Isi: `persons[]`, `marriages[]`, `mediaFiles[]` (metadata only, bukan file fisik)
- **Web**: Download otomatis via blob
- **Android**: Simpan ke `Documents/` + Share sheet

### 6.2 Import
- Pilih file JSON (Web: file picker / Android: auto-pick latest di Documents)
- **⚠️ DESTRUCTIVE**: Hapus SEMUA data → replace dengan backup
- Transaksi DB: BEGIN → DELETE all → INSERT all → COMMIT/ROLLBACK
- Validasi format JSON
- Stats hasil: jumlah persons, marriages, mediaFiles

---

## 7. State Management (Zustand)

### 7.1 Store: `useFamilyStore`
**State:**
- `persons: Person[]`
- `currentPersonId: string|null`
- `searchQuery, searchResults: Person[]`
- `viewMode: 'tree'|'list'|'fan'`
- `generationStats: {generation, count}[]`
- `isLoading, error`

**Actions:**
- `loadAll()`, `loadPerson(id)`, `loadStats()`
- `addPerson(data)`, `editPerson(id, data)`, `removePerson(id)`
- `search(query)`
- `setCurrentPerson(id)`, `setViewMode(mode)`
- `getSpouses/Children/Parents/Siblings(id)`
- `clearError()`

### 7.2 Persist (localStorage)
- Hanya `currentPersonId` & `viewMode` (biar gak heavy)

---

## 8. UI/UX & Aksesibilitas

### 8.1 Responsive
- Mobile-first (< 640px: header stack, modal fullscreen, stats bar wrap)
- Touch-friendly: target 44px min, gestures pan/zoom chart

### 8.2 Dark Mode
- Otomatis via `prefers-color-scheme`
- CSS Variables untuk semua warna
- Chart: library handle theme (SVG)

### 8.3 Components
- **Modal**: overlay click close, ESC close, trap focus (basic), animation
- **Form**: validasi inline, error banner, disabled saat submit
- **Dropdown**: click outside close, keyboard nav
- **Toast Error**: auto-dismiss on click, slide animation
- **Stats Bar**: fixed bottom, total + generation badges + platform indicator

### 8.4 Empty States
- Chart: "Belum ada data" + CTA tambah
- List: ilustrasi + CTA tambah anggota pertama
- Search: "Tidak ditemukan: {query}"

---

## 9. PWA & Offline-First

### 9.1 Service Worker (Workbox)
- `registerType: 'autoUpdate'`
- Precache: all static assets (JS, CSS, HTML, icons)
- Runtime cache: Google Fonts (CacheFirst, 1 tahun)

### 9.2 Manifest
- Name: "Silsilah Keluarga"
- Short name: "Silsilah"
- Display: standalone
- Orientation: portrait-primary
- Icons: 192x192, 512x512 (maskable)
- Theme color: #2563eb

### 9.3 Offline Capability
- SQLite Web = IndexedDB (persisten offline)
- Foto = IndexedDB/FileSystem API
- Semua CRUD jalan tanpa internet
- Sync otomatis saat online (native SQLite)

---

## 10. Build & Distribusi

### 10.1 Web (PWA)
```bash
npm run build  # → dist/
# Deploy dist/ ke Netlify/Vercel/GitHub Pages
```

### 10.2 Android APK
```bash
npm run cap:add     # 1x saja
npm run cap:build   # build web + sync android
npm run cap:open    # buka Android Studio → Build APK
```
- Capacitor config: `allowMixedContent: true`, `webContentsDebuggingEnabled: true`
- Plugins: SQLite, Filesystem, Share, Preferences, Haptics, App

### 10.3 CI/CD Ready
- GitHub Actions workflow untuk build APK otomatis
- Artifact: `app-debug.apk`

---

## 11. Teknologi Stack

| Layer | Teknologi |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| State | Zustand + persist middleware |
| Database | @capacitor-community/sqlite (native) / IndexedDB (web) |
| Chart | family-chart (WebGL, Reingold-Tilford layout) |
| File Storage | Capacitor Filesystem API |
| Native Bridge | Capacitor 6 |
| PWA | vite-plugin-pwa + Workbox |
| Build | Vite + esbuild |
| Icons | Unicode emoji (♂ ♀ ⚧ 🌳 dll) — zero dependency |

---

## 12. Batasan & Known Issues

1. **Chart Click Handler**: `family-chart` tidak expose event click native → workaround via dropdown `setPersonDropdown`
2. **Foto Import**: Backup JSON hanya metadata, file foto fisik **tidak** ikut backup (perlu manual copy folder `family_photos/`)
3. **Generasi**: Auto-calc dari orang tua; jika cycle (A ayah B, B ayah A) → infinite loop potential (validasi UI mencegah)
4. **Web SQLite**: Initial load lambat pertama kali (initWebStore + download WASM)
5. **Multi-spouse**: Support tapi chart layout mungkin overlap di fan mode
6. **HEIC/HEIF**: Browser support bervariasi; Android OK via plugin