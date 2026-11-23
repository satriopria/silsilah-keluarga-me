# Test Cases - Silsilah Keluarga

## Konvensi
- **TC-XXX**: Test Case ID
- **Prioritas**: P0 (Critical), P1 (High), P2 (Medium), P3 (Low)
- **Platform**: Web (PWA), Android (APK), Both
- **Precondition**: Condition yang harus terpenuhi sebelum test
- **Steps**: Langkah-langkah test
- **Expected**: Hasil yang diharapkan

---

## 1. Visualisasi Pohon Keluarga (Family Chart)

### TC-001: Render Tree View (P0, Both)
**Precondition**: Minimal 1 person di DB (root, generation=0)
**Steps**:
1. Buka app → default viewMode = 'tree'
2. Tunggu chart render
**Expected**: Chart tampil vertikal, root di tengah atas, anak di bawah, pan/zoom jalan

### TC-002: Render Fan View (P0, Both)
**Precondition**: Minimal 3 generasi data
**Steps**:
1. Klik tombol 🌻 (Fan) di header
2. Tunggu re-render
**Expected**: Chart tampil radial, root di center, generasi membesar ke luar

### TC-003: Render List View (P0, Both)
**Precondition**: Ada data person
**Steps**:
1. Klik tombol 📋 (List) di header
**Expected**: Tampil kartu person per baris, generation badge, relasi tags, scroll lancar

### TC-004: Pan & Zoom Chart (P1, Both)
**Precondition**: Chart mode tree/fan dengan >5 node
**Steps**:
1. Drag chart → geser
2. Scroll wheel / pinch → zoom in/out
3. Klik tombol 🎯 (Center) → chart center ke main person
4. Klik tombol 🔍 (Reset Zoom) → zoom reset 100%
**Expected**: Semua interaksi smooth, tidak lag, bounds terbatas (min 0.1x, max 3x)

### TC-005: Klik Node → Buka Detail (P0, Both)
**Precondition**: Chart rendered, ada person
**Steps**:
1. Klik node person di chart
2. Atau: buka dropdown search di chart (jika enable) → pilih person
**Expected**: Modal PersonDetail terbuka dengan data person yang benar

### TC-006: Switch View Mode Keep State (P1, Both)
**Precondition**: Chart tree mode, user sudah pan/zoom
**Steps**:
1. Switch ke Fan → balik ke Tree
**Expected**: Posisi pan/zoom reset (library behavior), main person tetap sama

### TC-007: Empty Chart State (P1, Both)
**Precondition**: DB kosong (0 person)
**Steps**:
1. Buka app / switch ke Tree/Fan
**Expected**: Tampil empty state ilustrasi 🌳 + pesan "Belum ada data" + CTA "Tambah Anggota Pertama"

### TC-008: Large Family Performance (P2, Both)
**Precondition**: >500 person di DB (generate via script)
**Steps**:
1. Buka Tree view → pan/zoom
2. Buka Fan view → pan/zoom
3. Switch List view → scroll
**Expected**: Tree/Fan < 2s render, 60fps pan/zoom, List scroll lancar (virtualisasi belum implement, tapi <1000 OK)

---

## 2. Manajemen Anggota (CRUD Person)

### TC-101: Tambah Anggota Pertama (Root) (P0, Both)
**Precondition**: DB kosong
**Steps**:
1. Klik ➕ Tambah di header / empty state
2. Isi: Nama "Ahmad", Gender Laki-laki, Lahir 1950-01-01
3. Kosongkan Ayah/Ibu/Pasangan/Anak
4. Submit
**Expected**: 
- Person tersimpan, generation = 0
- List/Chart update otomatis (root muncul)
- Modal tutup, toast sukses (opsional)

### TC-102: Tambah Anak dengan Orang Tua (P0, Both)
**Precondition**: Ada root (Ahmad, gen 0)
**Steps**:
1. Tambah person: Nama "Budi", Gender Laki-laki, Lahir 1975
2. Pilih Ayah: Ahmad
3. Submit
**Expected**:
- Budi generation = 1 (auto)
- Ahmad.childIds berisi Budi.id
- Budi.fatherId = Ahmad.id
- Chart: Budi tampil di bawah Ahmad

### TC-103: Tambah Pasangan (Spouse) (P0, Both)
**Precondition**: Ada Ahmad (male) & Siti (female)
**Steps**:
1. Edit Ahmad → Pilih Pasangan: Siti (multi-select Ctrl+click)
2. Atau: Tambah Siti → Pasangan: Ahmad
**Expected**:
- Ahmad.spouseIds berisi Siti.id
- Siti.spouseIds berisi Ahmad.id
- Chart: tampil side-by-side dengan link spouse

### TC-104: Tambah Multiple Pasangan (P1, Both)
**Precondition**: Ada pria dengan 2 istri
**Steps**:
1. Edit pria → Pilih 2 pasangan (multi-select)
2. Submit
**Expected**: spouseIds array length = 2, chart tampil 2 spouse links

### TC-105: Validasi Wafat < Lahir (P1, Both)
**Steps**:
1. Tambah/Edit person
2. Lahir: 2000-01-01, Wafat: 1999-12-31
3. Submit
**Expected**: Error inline "Tanggal wafat harus setelah tanggal lahir", submit disabled

### TC-106: Validasi Nama Kosong (P0, Both)
**Steps**:
1. Tambah person, nama kosong
2. Submit
**Expected**: Error "Nama wajib diisi", focus ke input nama

### TC-107: Edit Person - Update Nama & Foto (P0, Both)
**Precondition**: Person ada, punya foto
**Steps**:
1. Buka Detail → Edit
2. Ganti nama, ganti foto baru
3. Submit
**Expected**: Nama update, foto baru tampil, foto lama dihapus dari storage

### TC-108: Edit Person - Hapus Foto (P1, Both)
**Steps**:
1. Edit person yang punya foto
2. Klik "Hapus" di preview foto
3. Submit
**Expected**: photoPath = '', preview hilang, file terhapus dari storage

### TC-109: Edit Person - Update Hubungan (P1, Both)
**Precondition**: A (ayah), B (anak), C (ayah baru)
**Steps**:
1. Edit B → Ganti Ayah dari A ke C
2. Submit
**Expected**:
- B.fatherId = C.id
- A.childIds HAPUS B.id
- C.childIds TAMBAH B.id
- Generation B & keturunannya recalculate (jika implemented)

### TC-110: Hapus Person - Cascade (P0, Both)
**Precondition**: A (ayah), B (anak), C (pasangan A)
**Steps**:
1. Hapus A → Konfirmasi
**Expected**:
- A terhapus dari persons
- B.fatherId = null
- C.spouseIds HAPUS A.id
- Marriage records A-C terhapus
- Media files A terhapus
- Chart/List update

### TC-111: Hapus Person - Batalkan (P1, Both)
**Steps**:
1. Klik Hapus → Dialog konfirmasi
2. Klik "Batal" / ESC / Click overlay
**Expected**: Person TIDAK terhapus, modal detail tetap terbuka

### TC-112: Generasi Auto-Calc (P1, Both)
**Steps**:
1. Tambah root (gen 0)
2. Tambah anak (gen 1)
3. Tambah cucu (gen 2)
4. Edit cucu → ganti ayah ke root (skip gen)
**Expected**: Generasi cucu jadi 1 (max dari orang tua + 1)

### TC-113: Form Validation - Future Dates (P1, Both)
**Steps**:
1. Tambah person, Lahir: tanggal besok
**Expected**: Date picker max = hari ini, tidak bisa pilih future

---

## 3. Pencarian & Navigasi

### TC-201: Search by Nama (P0, Both)
**Precondition**: Ada "Ahmad", "Budi", "Siti"
**Steps**:
1. Ketik "Ahm" di search bar
2. Tunggu debounce 300ms
**Expected**: Dropdown tampil "Ahmad" dengan avatar, meta info

### TC-202: Search No Result (P1, Both)
**Steps**:
1. Ketik "XYZ123" (tidak ada)
**Expected**: "Tidak ditemukan: XYZ123"

### TC-203: Keyboard Navigation (P1, Web)
**Precondition**: Search results > 1
**Steps**:
1. Ketik query → hasil muncul
2. ↓ (ArrowDown) → highlight item 2
3. ↓ → highlight item 3
4. ↑ (ArrowUp) → highlight item 2
5. Enter → buka detail item 2
6. Escape → tutup dropdown
**Expected**: Navigasi lancar, highlight visual jelas, Enter buka detail, Escape tutup

### TC-204: Click Outside Close Dropdown (P1, Both)
**Steps**:
1. Buka search dropdown
2. Klik area header / chart / list
**Expected**: Dropdown tertutup

### TC-205: Clear Search (P1, Both)
**Steps**:
1. Ketik query → hasil ada
2. Klik ✕ di input
**Expected**: Input kosong, dropdown tutup, searchResults kosong

### TC-206: Search Select → Chart Center (P1, Both)
**Precondition**: Chart mode Tree/Fan
**Steps**:
1. Search "Budi" → klik hasil
**Expected**: Modal Detail Budi terbuka, Chart update main person ke Budi (center)

---

## 4. Database & Repository

### TC-301: Init Database Web (P0, Web)
**Steps**:
1. Buka app di browser (incognito/clear storage)
2. Tunggu load
**Expected**: initWebStore() jalan, SQLite WASM load, DB ready, tidak error console

### TC-302: Init Database Android (P0, Android)
**Steps**:
1. Install APK → buka pertama kali
**Expected**: Native SQLite connection, schema created, ready < 2s

### TC-303: Persist Data Reload (P0, Both)
**Steps**:
1. Tambah 3 person
2. Refresh browser / reopen app
**Expected**: Data tetap ada (SQLite persist)

### TC-304: getAllPersons Order (P1, Both)
**Precondition**: Person gen 0, 1, 2 dengan nama random
**Steps**:
1. Load all
**Expected**: Urut generation ASC, lalu nama ASC

### TC-305: searchPersons LIKE Query (P1, Both)
**Precondition**: "Ahmad", "Ahmad Budi", "Budi Ahmad"
**Steps**:
1. searchPersons("Ahmad")
**Expected**: Return 3 person (case-insensitive LIKE)

### TC-306: getGenerationStats (P1, Both)
**Precondition**: 2 gen 0, 3 gen 1, 5 gen 2
**Steps**:
1. loadStats()
**Expected**: [{generation:0,count:2}, {generation:1,count:3}, {generation:2,count:5}]

### TC-307: updateFamilyLinks Bidirectional (P0, Both)
**Steps**:
1. createPerson({fatherId: A, motherId: B, spouseIds: [C], childIds: [D]})
**Expected**:
- A.childIds += newId
- B.childIds += newId
- C.spouseIds += newId
- D.fatherId/motherId = newId (jika gender match)

### TC-308: deletePerson Cascade Cleanup (P0, Both)
**Steps**:
1. deletePerson(A) where A punya spouse, children, media
**Expected**: Semua relasi & media terhapus, tidak ada orphan FK

### TC-309: Transaction Rollback on Import Error (P1, Both)
**Steps**:
1. Import JSON corrupt di tengah
**Expected**: ROLLBACK, DB state unchanged, error message jelas

---

## 5. Foto Profil & File Storage

### TC-401: Pick & Save Foto (P0, Both)
**Steps**:
1. Tambah person → Pilih foto (gallery)
2. Submit
**Expected**: 
- Foto tersimpan di `family_photos/{id}_{ts}.jpg`
- DB photo_path = `file://family_photos/...`
- Preview tampil di form & detail

### TC-402: Foto Max 10MB (P1, Both)
**Steps**:
1. Pilih file 15MB
**Expected**: Error "Ukuran file terlalu besar. Maksimal 10 MB."

### TC-403: Foto Invalid Type (P1, Both)
**Steps**:
1. Pilih file .pdf / .txt
**Expected**: Error "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau HEIC."

### TC-404: Hapus Foto → File Terhapus (P1, Both)
**Steps**:
1. Edit person → Hapus foto → Submit
2. Cek storage
**Expected**: File fisik terhapus, photo_path = ''

### TC-405: Foto Display Web (P0, Web)
**Steps**:
1. Person punya foto → buka Detail
**Expected**: Foto tampil via blob URL, tidak broken image

### TC-406: Foto Display Android (P0, Android)
**Steps**:
1. Person punya foto → buka Detail
**Expected**: Foto tampil via base64 data URL dari Filesystem.readFile

### TC-407: HEIC/HEIF Support (P2, Android)
**Steps**:
1. Upload foto .heic dari iPhone
**Expected**: Tampil di Android (plugin support), Web mungkin fallback

---

## 6. Export/Import Backup

### TC-501: Export Backup Web (P0, Web)
**Precondition**: Ada data person, marriage, media
**Steps**:
1. Menu ⚙️ → Export Backup
2. Konfirmasi
**Expected**: File `silsilah-backup-YYYY-MM-DD.json` ter-download, isi JSON valid

### TC-502: Export Backup Android (P0, Android)
**Steps**:
1. Menu ⚙️ → Export Backup
2. Konfirmasi
**Expected**: File tersimpan di Documents/, Share sheet muncul, bisa kirim WA/Email

### TC-503: Export JSON Structure (P1, Both)
**Steps**:
1. Buka file backup di editor
**Expected**: 
```json
{
  "version": 1,
  "exportedAt": "ISO_STRING",
  "persons": [...],
  "marriages": [...],
  "mediaFiles": [...]
}
```

### TC-504: Import Backup Web (P0, Web)
**Precondition**: File backup valid, DB punya data lama
**Steps**:
1. Menu ⚙️ → Import Backup
2. Pilih file JSON
3. Konfirmasi "Menghapus semua data"
**Expected**: Data lama terhapus, data backup ter-restore, stats toast tampil

### TC-505: Import Backup Android (P0, Android)
**Steps**:
1. Menu ⚙️ → Import Backup
2. Auto-pick latest JSON di Documents
3. Konfirmasi
**Expected**: Restore berhasil, toast stats

### TC-506: Import Invalid JSON (P1, Both)
**Steps**:
1. Import file .txt / JSON tidak valid structure
**Expected**: Error "Format backup tidak valid", data TIDAK berubah

### TC-507: Import Empty Persons Array (P1, Both)
**Steps**:
1. Import JSON dengan `"persons": []`
**Expected**: Error "data persons tidak ditemukan", DB unchanged

### TC-508: Import Large Dataset (P2, Both)
**Precondition**: Backup 5000+ person
**Steps**:
1. Import
**Expected**: Transaksi berhasil, tidak timeout, UI tidak freeze (async)

### TC-509: Round-trip Export→Import (P0, Both)
**Steps**:
1. Export → Import file yang sama
**Expected**: Data identik (person count, relasi, generation sama)

---

## 7. State Management (Zustand)

### TC-601: loadAll Populates Store (P0, Both)
**Steps**:
1. App mount → init → loadAll
**Expected**: `store.persons` terisi, `isLoading` false

### TC-602: addPerson Updates Store Optimistic (P1, Both)
**Steps**:
1. Tambah person via form
**Expected**: `store.persons` update sebelum server response (optimistic), lalu confirm

### TC-603: editPerson Updates Single Item (P1, Both)
**Steps**:
1. Edit person
**Expected**: `store.persons` map update item by id, lain unchanged

### TC-604: removePerson Filters Store (P1, Both)
**Steps**:
1. Hapus person
**Expected**: `store.persons` filter tanpa id tsb, `currentPersonId` null jika sama

### TC-605: search Updates searchResults (P0, Both)
**Steps**:
1. search("query")
**Expected**: `searchQuery` & `searchResults` update, debounced

### TC-606: Persist currentPersonId & viewMode (P1, Both)
**Steps**:
1. Pilih person → switch viewMode → refresh browser
**Expected**: `currentPersonId` & `viewMode` restore, `persons` reload dari DB

### TC-607: clearError Removes Toast (P1, Both)
**Steps**:
1. Trigger error → toast muncul
2. Klik toast / panggil clearError()
**Expected**: Toast hilang, `error` = null

---

## 8. UI/UX & Responsive

### TC-701: Mobile Layout < 640px (P0, Web Mobile)
**Steps**:
1. Resize browser 375px / buka di HP
**Expected**: 
- Header stack (search full width)
- Button text hide (icon only)
- Modal fullscreen
- Stats bar wrap 3 baris

### TC-702: Dark Mode Auto (P0, Both)
**Steps**:
1. OS dark mode ON → buka app
**Expected**: Semua warna invert, CSS variables switch, chart SVG adapt

### TC-703: Modal Focus Trap (Basic) (P2, Both)
**Steps**:
1. Buka modal → Tab navigasi
**Expected**: Focus bleiben di modal, tidak escape ke background

### TC-704: Error Toast Auto-dismiss on Click (P1, Both)
**Steps**:
1. Trigger error DB → toast muncul
2. Klik toast
**Expected**: Toast hilang

### TC-705: Empty States CTA Works (P1, Both)
**Steps**:
1. DB kosong → klik "Tambah Anggota Pertama" di empty state chart/list
**Expected**: Buka PersonForm (person=null)

### TC-706: Generation Badge Colors (P2, Both)
**Steps**:
1. Lihat list/chart dengan multiple generation
**Expected**: Badge gen 0-10 warna berbeda (via CSS), readable

### TC-707: Platform Indicator (P2, Both)
**Steps**:
1. Lihat stats bar kanan bawah
**Expected**: "📱 PWA" di web, "📱 APK" di Android

---

## 9. PWA & Offline

### TC-801: Service Worker Register (P0, Web)
**Steps**:
1. Buka app → DevTools Application → Service Workers
**Expected**: SW registered, status "activated", scope benar

### TC-802: Offline Mode Works (P0, Web)
**Steps**:
1. Load app → DevTools Network → Offline
2. Refresh / navigasi
**Expected**: App tetap jalan, data dari IndexedDB, chart render

### TC-803: Install Prompt (P1, Web Mobile)
**Steps**:
1. Buka di Chrome Android → menu ⋮
**Expected**: "Install app" / "Add to Home Screen" muncul

### TC-804: Installed PWA Launch (P1, Web Mobile)
**Steps**:
1. Install → buka dari home screen
**Expected**: Fullscreen (standalone), no browser UI, splash screen

### TC-805: Auto Update SW (P2, Web)
**Steps**:
1. Deploy versi baru → buka app lama
**Expected**: `registerType: 'autoUpdate'` → reload prompt / auto refresh

### TC-806: Cache First Assets (P1, Web)
**Steps**:
1. Offline → refresh
**Expected**: HTML, JS, CSS, icons load dari cache (Workbox precache)

---

## 10. Android APK Specific

### TC-901: APK Install & Launch (P0, Android)
**Steps**:
1. Install app-debug.apk → buka
**Expected**: Splash → main screen, no crash

### TC-902: SQLite Native Works (P0, Android)
**Steps**:
1. Tambah 100 person → scroll list
**Expected**: Cepat, tidak lag (native SQLite vs WASM web)

### TC-903: Filesystem Access (P0, Android)
**Steps**:
1. Upload foto → cek file manager Android/data/com.familytree.app/files/family_photos/
**Expected**: File ada, nama sesuai pattern

### TC-904: Share Export (P1, Android)
**Steps**:
1. Export backup → Share sheet
**Expected**: Bisa pilih WhatsApp, Gmail, Drive, dll

### TC-905: Permissions (P1, Android)
**Steps**:
1. Install → buka → upload foto pertama kali
**Expected**: Minta izin Storage/Media → grant → jalan

### TC-906: Back Button Handling (P1, Android)
**Steps**:
1. Buka modal → tekan hardware back / gesture back
**Expected**: Modal tutup, tidak exit app (Capacitor default)

### TC-907: Landscape Orientation (P2, Android)
**Steps**:
1. Rotate HP → chart view
**Expected**: `orientation: 'portrait-primary'` di manifest → stay portrait (atau handle resize)

---

## 11. Edge Cases & Stress

### TC-1001: Circular Reference Prevention (P1, Both)
**Steps**:
1. A ayah B → coba set B ayah A via form
**Expected**: UI tidak allow (filter dropdown exclude self & descendants) ATAU validasi reject

### TC-1002: Very Long Name (P2, Both)
**Steps**:
1. Nama 200 karakter
**Expected**: Truncate dengan ellipsis di list/chart, full di detail

### TC-1003: Special Characters in Name (P2, Both)
**Steps**:
1. Nama: "Ahmad <script>alert(1)</script> & \"quotes\""
**Expected**: Render aman (XSS safe), tersimpan raw, tampil escaped

### TC-1004: Concurrent Edits (P3, Both)
**Steps**:
1. Buka 2 tab → edit person yg sama beda field → save keduanya
**Expected**: Last write wins (no locking), tidak crash

### TC-1005: Maximum Generations (P2, Both)
**Steps**:
1. Buat 20 generasi bertingkat
2. Buka chart Fan
**Expected**: Render (depth limit 10 default), tidak stack overflow

### TC-1006: Database Corruption Recovery (P3, Both)
**Steps**:
1. Manual corrupt SQLite file (web: IndexedDB delete) → reload
**Expected**: Re-init schema, start fresh, tidak crash

---

## 12. Regression Checklist (Post-Build)

| Area | Test Case IDs | Frequency |
|------|---------------|-----------|
| **Core CRUD** | TC-101, 102, 103, 110 | Every commit |
| **Chart Render** | TC-001, 002, 003, 007 | Every commit |
| **Search** | TC-201, 203, 206 | Every commit |
| **Export/Import** | TC-501, 504, 509 | Weekly / pre-release |
| **PWA Offline** | TC-802, 804 | Weekly |
| **Android APK** | TC-901, 902, 903 | Pre-release |
| **Dark Mode** | TC-702 | Visual regression |
| **Mobile Layout** | TC-701 | Device lab / BrowserStack |

---

## 13. Automation Candidates (Future)

```typescript
// Vitest + Testing Library (Unit/Integration)
- repository.ts: getAllPersons, searchPersons, updateFamilyLinks
- store: loadAll, addPerson, search, persist
- helpers: debounce, formatRelativeTime, generateId
- export.ts: exportToJson, importFromJson validation

// Playwright (E2E)
- TC-001, TC-101, TC-102, TC-201, TC-501, TC-504
- Mobile viewport, offline mode, install PWA

// Visual Regression (Chromatic/Percy)
- Chart Tree/Fan/List modes
- Dark/Light theme
- Modal/forms responsive
```

---

## 14. Test Data Generator (Script)

```bash
# scripts/generate-test-data.js
# Usage: node scripts/generate-test-data.js [count=100]
# Creates: root + random tree dengan nama Indonesia, foto placeholder
```

---

## 15. Bug Report Template

```markdown
**Bug ID**: BUG-XXX
**Title**: [Ringkas]
**Platform**: Web / Android / Both
**Steps to Reproduce**:
1. ...
2. ...
**Expected**: ...
**Actual**: ...
**Screenshots/Video**: ...
**Console Errors**: ...
**Device/Browser**: ...
**Severity**: Critical / High / Medium / Low
```