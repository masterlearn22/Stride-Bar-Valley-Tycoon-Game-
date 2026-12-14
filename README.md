# Stride & Bar Valley (Offline Sports & Health Tycoon PWA)

Game simulasi manajemen 2D Isometric **100% offline** bertema olahraga lari, kalistenik, agrikultur nutrisi, dan pemulihan di lembah asri. Dibangun dengan arsitektur modular yang memisahkan data statis (`src/config/`), mesin matematika & AI murni (`src/engine/`), persistensi lokal IndexedDB/localStorage (`src/storage/`), renderer HTML5 Canvas (`src/renderer/`), dan antarmuka React + Tailwind CSS (`src/ui/`).

## Struktur Direktori

- `src/types/gameTypes.ts` — Kontrak TypeScript utama (`GameState`, `FacilityInstance`, `VisitorAgent`, `WarehouseState`).
- `src/config/` — Konstanta kurva ekonomi, katalog 13 fasilitas 4 zona, timer kebun & resep dapur nutrisi, serta parameter Weekend Event.
- `src/engine/` — Mesin simulasi murni (`economyEngine`, `gridSystem`, `productionSystem`, `pathfinding` A*, `visitorAI` FSM, `eventManager`, `simulationLoop`, `stateManager`).
- `src/storage/` — Penyimpanan offline IndexedDB + fallback `localStorage`, migrasi versi skema, dan kalkulasi *offline progress* (maks. 8 jam @ efisiensi 60%).
- `src/renderer/` — Proyeksi koordinat 2D Isometric, pengurutan kedalaman *Painter's Algorithm*, *highlight* hijau/merah, dan animasi pengunjung.
- `src/ui/` — Komponen React bergaya *clean matte bubble* (`TopHudBar`, `BottomBuildDrawer`, `FacilityInspectPanel`, `WarehouseModal`, `FinancialReportModal`, `WeekendEventModal`).
- `tests/engine/` — Rangkaian *unit test* deterministik Fase 1 hingga Fase 4.

## Menjalankan Secara Lokal (Windows PowerShell / CMD / Terminal)

> **Catatan Windows PowerShell:** Apabila Execution Policy memblokir `npm.ps1`, gunakan `npm.cmd` sebagai pengganti `npm`.

```powershell
npm.cmd install
npm.cmd run test
npm.cmd run dev
```

Buka URL lokal yang ditampilkan Vite (umumnya `http://localhost:5173`).

## Build & Deploy ke GitHub Pages

Proyek ini sudah dikonfigurasi untuk *subpath deployment* pada repositori **`stride-and-bar-valley`**:
- `vite.config.ts` otomatis menyetel `base: '/stride-and-bar-valley/'` saat menjalankan perintah `build`.
- `public/manifest.webmanifest` menyetel `start_url` dan `scope` ke `'/stride-and-bar-valley/'`, dan `public/sw.js` membaca `self.registration.scope` secara dinamis sehingga bebas *error* 404 layar putih.

*(Jika Anda menggunakan nama repositori GitHub yang berbeda, sesuaikan nilai `GITHUB_REPO_NAME` di `vite.config.ts` serta `start_url` dan `scope` di `public/manifest.webmanifest`).*

1. Bangun bundel produksi ke folder `dist/`:
   ```powershell
   npm.cmd run build
   ```
2. Masuk ke folder `dist/` dan *push* isi `dist/` ke branch GitHub Pages Anda:
   ```powershell
   cd dist
   git init
   git checkout -b main
   git add -A
   git commit -m "Deploy Stride & Bar Valley PWA"
   git remote add origin https://github.com/masterlearn22/stride-and-bar-valley.git
   git push -f origin main
   ```
"# Stride-Bar-Valley-Tycoon-Game-" 
