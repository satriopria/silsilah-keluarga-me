# Silsilah Keluarga - Family Tree App

Aplikasi pencatatan dan visualisasi silsilah keluarga offline-first, dibangun dengan React + Capacitor untuk menghasilkan APK Android.

## Fitur Utama

- 🌳 **Visualisasi Pohon Keluarga** - Menggunakan `family-chart` dengan layout Tree (vertikal) dan Fan (radial) yang rapi untuk keluarga besar
- 👥 **Manajemen Anggota** - Tambah, edit, hapus anggota dengan foto, bio, tanggal lahir/wafat, tempat
- 🔗 **Relasi Lengkap** - Ayah, ibu, pasangan (multiple), anak, saudara kandung
- 🔍 **Pencarian Cepat** - Cari nama dengan highlight dan navigasi keyboard
- 📱 **Offline-First & PWA** - Bisa dipakai di browser, install sebagai app, atau build APK
- 💾 **SQLite Local** - Menggunakan `@capacitor-community/sqlite` untuk performa ribuan data
- 📷 **Foto Profil** - Disimpan di folder aplikasi, path di database
- 📤 **Export/Import JSON** - Backup/restore lengkap ke file lokal
- 🎨 **UI Modern** - Responsive, dark mode support, aksesibel

## Stack Teknologi

| Layer | Teknologi |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| State | Zustand + persist middleware |
| Database | @capacitor-community/sqlite (SQLite native) |
| Chart | family-chart (WebGL/Canvas, performa tinggi) |
| File Storage | Capacitor Filesystem API |
| Native | Capacitor 6 (Android) |
| PWA | vite-plugin-pwa + Workbox |
| Build | Vite + esbuild |

## Quick Start

```bash
# Install dependencies
npm install

# Development (PWA di browser)
npm run dev

# Build production
npm run build

# Setup Android project (first time only)
npm run cap:add

# Build & sync ke Android
npm run cap:build

# Buka Android Studio untuk build APK
npm run cap:open
```

## Struktur Project

```
src/
├── main.tsx                 # Entry point
├── App.tsx                  # Root component + routing logic
├── index.css                # Global styles (CSS variables, dark mode)
├── db/
│   ├── database.ts          # SQLite connection & schema
│   ├── repository.ts        # CRUD operations (Person, Marriage, Media)
│   └── export.ts            # Backup/Restore JSON
├── store/
│   └── useFamilyStore.ts    # Zustand store (state + actions)
├── components/
│   ├── FamilyChart.tsx      # Wrapper family-chart (Tree/Fan)
│   ├── PersonForm.tsx       # Form add/edit anggota
│   ├── PersonDetail.tsx     # Modal detail + relasi
│   └── SearchBar.tsx        # Search dengan keyboard nav
└── utils/
    ├── fileStorage.ts       # Foto: save/delete/get URL
    └── helpers.ts           # debounce, format, etc.
```

## Database Schema

```sql
persons (
  id, name, gender, birth_date, death_date,
  birth_place, death_place, bio, photo_path,
  father_id, mother_id, spouse_ids[], child_ids[],
  generation, created_at, updated_at
)

marriages (id, husband_id, wife_id, marriage_date, marriage_place, divorce_date, created_at)

media_files (id, person_id, file_name, file_path, mime_type, size, created_at)
```

- `spouse_ids` & `child_ids` disimpan sebagai JSON array untuk fleksibilitas
- `generation` dihitung otomatis dari orang tua (root = 0)
- Index pada `father_id`, `mother_id`, `generation` untuk query cepat

## Visualisasi family-chart

`family-chart` dipilih karena:
- **Layout otomatis** (Reingold-Tilford) → garis tidak tumpang tindih bahkan ribuan node
- **Dua mode**: `direction: 'bottom'` (Tree) dan `direction: 'radial'` (Fan)
- **Performa**: WebGL renderer, pan/zoom smooth, lazy load subtree
- **Bundle size**: ~50KB gzipped

Konfigurasi di `FamilyChart.tsx`:
```ts
const config = {
  direction: viewMode === 'fan' ? 'radial' : 'bottom',
  nodeWidth: 200, nodeHeight: 80,
  levelSeparation: 100, siblingSeparation: 50,
  enablePan: true, enableZoom: true,
  zoomExtent: [0.1, 3]
};
```

## Build APK Android

### Prasyarat
- Node.js 24+
- Java 21 (JDK)
- Android Studio + SDK (API 34)
- `ANDROID_HOME` di-set ke SDK path

### Langkah
```bash
# 1. Build web assets
npm run build

# 2. Sync ke project Android (generate/update android/ folder)
npx cap sync android

# 3. Buka Android Studio
npx cap open android

# 4. Di Android Studio:
#    - Build > Build Bundle(s) / APK(s) > Build APK(s)
#    - Atau: ./gradlew assembleDebug (CLI)
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Konfigurasi Capacitor (`capacitor.config.ts`)
```ts
plugins: {
  CapacitorSQLite: {
    androidIsEncryption: false,  // non-encrypted untuk simplicities
    iosDatabaseLocation: 'Library/CapacitorDatabase'
  },
  Filesystem: { iosDocumentStorage: 'files' }
}
```

## Export/Import Data

- **Export**: Menu ⚙️ > Export Backup → file `silsilah-backup-YYYY-MM-DD.json` tersimpan di Documents (Android) atau download (Web)
- **Import**: Menu ⚙️ > Import Backup → pilih file JSON → **menimpa semua data saat ini**
- Format JSON berisi: `persons[]`, `marriages[]`, `mediaFiles[]`

## Foto Profil

- Disimpan di folder app private: `files/family_photos/{personId}_{timestamp}.jpg`
- Path relative disimpan di kolom `photo_path` di database
- Max 10MB, format: JPG, PNG, WebP, HEIC

## Dark Mode

Otomatis mengikuti `prefers-color-scheme` sistem. CSS variables di `index.css` mengontrol semua warna.

## Performa untuk Keluarga Besar

| Data Size | Strategi |
|-----------|----------|
| < 500 orang | Load all, render full tree |
| 500 - 5000 | Lazy load subtree on expand (family-chart native) |
| > 5000 | Virtualization + pagination di list view, fan chart recommended |

`family-chart` sudah handle layout ribuan node dengan WebGL. Untuk list view, gunakan `react-window` jika perlu (belum diimplementasikan).

## Troubleshooting

**SQLite error di web:**
```bash
# Pastikan initWebStore() dipanggil sebelum createConnection
# Di database.ts sudah ditangani via Capacitor.getPlatform() === 'web'
```

**Foto tidak muncul di Android:**
- Cek permission `READ_EXTERNAL_STORAGE` / `MEDIA_IMAGES` di `AndroidManifest.xml`
- `Filesystem` plugin sudah handle path `file://` ke base64

**Build APK gagal:**
- Pastikan `java --version` = 17+
- `./gradlew clean` di folder `android/`
- Cek `capacitor.config.ts` → `android: { allowMixedContent: true }`

## Lisensi

MIT - Personal use only.

---

**Dibuat untuk keperluan pribadi pencatatan silsilah keluarga besar.** 🌳