// Target Path: tests/engine/gridSystem.test.ts
// Unit test deterministik untuk Fase 2: Peta Grid 24x24, Validasi Penempatan Multi-Tile,
// Sinergi Tata Letak Spasial (Location Economics), dan Proyeksi Koordinat Canvas Isometric.

import { GRID_CONFIG } from '../../src/config/gridConfig';
import {
  createInitialValleyGrid,
  placeFacilityOnGrid,
  placePathTile,
  validateFacilityPlacement,
} from '../../src/engine/gridSystem';
import {
  gridToIsoScreen,
  IsoCamera,
  isoScreenToGrid,
} from '../../src/renderer/canvasRenderer';
import { FacilityInstance } from '../../src/types/gameTypes';

function assertCondition(condition: boolean, label: string): void {
  if (!condition) {
    throw new Error(`[GAGAL] ${label}`);
  }
}

function assertAlmostEqual(
  actual: number,
  expected: number,
  epsilon = 1e-6,
  label = ''
): void {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(
      `[GAGAL] ${label} -> Diharapkan ${expected}, tetapi didapat ${actual}`
    );
  }
}

export function runGridSystemUnitTests(): void {
  const passedSuites: string[] = [];

  // ------------------------------------------------------------------
  // TEST 1: Inisialisasi Peta 24x24 (Sungai Tepi Peta, Rumput, & Jalan Setapak)
  // ------------------------------------------------------------------
  {
    const grid = createInitialValleyGrid();
    assertCondition(grid.length === 24, 'Tinggi peta wajib 24 baris');
    assertCondition(grid[0].length === 24, 'Lebar peta wajib 24 kolom');
    assertCondition(
      grid[0][5].terrain === 'RIVER' && grid[1][5].terrain === 'RIVER',
      'Tepi utara peta (baris 0..1) wajib berupa aliran sungai (RIVER)'
    );
    assertCondition(
      grid[23][11].terrain === 'PATH',
      'Gerbang masuk utama (11, 23) wajib berupa jalan setapak (PATH)'
    );
    assertCondition(
      grid[12][6].terrain === 'PATH',
      'Jalur melintang tengah lembah wajib berupa PATH'
    );

    passedSuites.push('1. Inisialisasi Peta Lembah 24x24 (Grass, River, Path)');
  }

  // ------------------------------------------------------------------
  // TEST 2: Validasi Penempatan Bangunan Multi-Tile (1x1, 2x2, 4x2)
  // ------------------------------------------------------------------
  {
    let grid = createInitialValleyGrid();
    let facilities: Record<string, FacilityInstance> = {};

    // A. Gagal: Keluar batas peta 24x24 (Lintasan Lari 4x2 di col 22)
    const outOfBounds = validateFacilityPlacement(
      grid,
      { col: 22, row: 10 },
      { width: 4, height: 2 }
    );
    assertCondition(
      !outOfBounds.isValid && outOfBounds.rejectionReason === 'OUT_OF_BOUNDS',
      'Bangunan 4x2 yang melewati kolom 23 wajib ditolak (OUT_OF_BOUNDS)'
    );

    // B. Gagal: Di atas aliran sungai
    const onRiver = validateFacilityPlacement(
      grid,
      { col: 10, row: 1 },
      { width: 1, height: 1 }
    );
    assertCondition(
      !onRiver.isValid && onRiver.rejectionReason === 'INVALID_TERRAIN',
      'Bangunan di atas sungai wajib ditolak (INVALID_TERRAIN)'
    );

    // C. Gagal: Di tengah rumput terisolasi tanpa akses jalan setapak (PATH)
    const noPath = validateFacilityPlacement(
      grid,
      { col: 4, row: 6 },
      { width: 2, height: 2 }
    );
    assertCondition(
      !noPath.isValid && noPath.rejectionReason === 'NO_ADJACENT_PATH',
      'Bangunan tanpa akses minimal 1 tile PATH wajib ditolak (NO_ADJACENT_PATH)'
    );

    // D. Sukses: Lintasan Lari 4x2 di (6, 10) -> sisi bawah (baris 11) menempel tepat ke PATH baris 12!
    const trackPlacement = placeFacilityOnGrid(grid, facilities, {
      id: 'track-1',
      definitionId: 'RUNNING_TRACK',
      zone: 'CARDIO',
      origin: { col: 6, row: 10 },
      footprint: { width: 4, height: 2 },
      maxCapacity: 8,
      ticketPrice: 14,
      dailyUpkeep: 38,
      rating: 16,
    });
    assertCondition(
      trackPlacement.validation.isValid && trackPlacement.placedFacility !== null,
      'Lintasan Lari 4x2 yang menempel pada PATH baris 12 wajib valid'
    );
    grid = trackPlacement.grid;
    facilities = trackPlacement.facilities;

    // E. Gagal: Menumpuk sebagian di atas Lintasan Lari 4x2 yang sudah berdiri
    const overlapCheck = validateFacilityPlacement(
      grid,
      { col: 9, row: 10 },
      { width: 2, height: 2 }
    );
    assertCondition(
      !overlapCheck.isValid &&
        overlapCheck.rejectionReason === 'OVERLAPS_EXISTING_FACILITY',
      'Bangunan yang menumpuk di atas fasilitas lain wajib ditolak'
    );

    passedSuites.push('2. Validasi Penempatan Multi-Tile (1x1, 2x2, 4x2) & Akses PATH');
  }

  // ------------------------------------------------------------------
  // TEST 3: Sinergi Tata Letak Spasial (+30% Nutrition, +15% Recovery, -20% Agriculture)
  // ------------------------------------------------------------------
  {
    let grid = createInitialValleyGrid();
    let facilities: Record<string, FacilityInstance> = {};

    // 1) Bangun Pull-Up Bar (1x1, STRENGTH) di (10, 15) -> tepat di kiri PATH utama col=11,
    //    sehingga exitTile-nya otomatis berada di (11, 15).
    const pullUpRes = placeFacilityOnGrid(grid, facilities, {
      id: 'pullup-1',
      definitionId: 'PULL_UP_BAR',
      zone: 'STRENGTH',
      origin: { col: 10, row: 15 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 2,
      ticketPrice: 8,
      dailyUpkeep: 12,
      rating: 10,
    });
    assertCondition(pullUpRes.validation.isValid, 'Pull-Up Bar valid');
    grid = pullUpRes.grid;
    facilities = pullUpRes.facilities;

    // 2) Bangun Smoothie Kitchen (2x2, NUTRITION) di seberang jalan (12, 15).
    //    Jarak Manhattan terdekat dari footprint (12,15) ke exitTile Pull-Up Bar (11,15) = 1 (<= 3) -> Bonus +30%!
    const kitchenRes = placeFacilityOnGrid(grid, facilities, {
      id: 'kitchen-1',
      definitionId: 'SMOOTHIE_KITCHEN',
      zone: 'NUTRITION',
      origin: { col: 12, row: 15 },
      footprint: { width: 2, height: 2 },
      maxCapacity: 5,
      ticketPrice: 12,
      dailyUpkeep: 25,
      rating: 13,
    });
    assertCondition(kitchenRes.validation.isValid, 'Smoothie Kitchen valid');
    grid = kitchenRes.grid;
    facilities = kitchenRes.facilities;

    assertAlmostEqual(
      facilities['kitchen-1'].spatialSynergy.conversionBonusPct,
      0.30,
      1e-9,
      'Smoothie Kitchen di dekat pintu keluar Strength wajib mendapat +30% peluang transaksi'
    );

    // 3) Sambungkan 1 tile PATH ke tepi sungai di (11, 2) tidak perlu karena mainSpinePath mulai dari row=3,
    //    jadi (10, 2) bersebelahan langsung dengan RIVER di (10, 1) namun butuh PATH di sebelahnya:
    //    Mari tambahkan PATH di (11, 2), lalu tempatkan Recovery Bench (1x1) di (10, 2) yang menyentuh RIVER (10, 1)!
    const pathNearRiver = placePathTile(grid, { col: 11, row: 2 });
    assertCondition(pathNearRiver.success, 'Penambahan tile PATH di (11,2) berhasil');
    grid = pathNearRiver.grid;

    const benchRes = placeFacilityOnGrid(grid, facilities, {
      id: 'bench-river',
      definitionId: 'RECOVERY_BENCH',
      zone: 'RECOVERY',
      origin: { col: 10, row: 2 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 2,
      ticketPrice: 6,
      dailyUpkeep: 8,
      rating: 9,
    });
    assertCondition(benchRes.validation.isValid, 'Recovery Bench tepi sungai valid');
    grid = benchRes.grid;
    facilities = benchRes.facilities;

    assertAlmostEqual(
      facilities['bench-river'].spatialSynergy.recoveryBonusPct,
      0.15,
      1e-9,
      'Recovery Bench yang bersebelahan dengan sungai wajib mendapat +15% pemulihan fatigue'
    );

    // 4) Uji Penalti Lingkungan (-20%): Tempatkan Kebun/Kompos (2x2, AGRICULTURE) di (12, 18),
    //    menempel pada PATH col=11. Jarak Manhattan dari (12,18) ke Smoothie Kitchen (12..13, 15..16)
    //    adalah |18 - 16| = 2 tile (< 3 tile) -> wajib memicu penalti -20% estetika pada Smoothie Kitchen!
    const farmTooClose = placeFacilityOnGrid(grid, facilities, {
      id: 'farm-close',
      definitionId: 'BANANA_COMPOST_FARM',
      zone: 'AGRICULTURE',
      origin: { col: 12, row: 18 },
      footprint: { width: 2, height: 2 },
      maxCapacity: 3,
      ticketPrice: 0,
      dailyUpkeep: 14,
      rating: 8,
    });
    assertCondition(farmTooClose.validation.isValid, 'Kebun Pisang & Kompos valid');
    grid = farmTooClose.grid;
    facilities = farmTooClose.facilities;

    assertAlmostEqual(
      facilities['kitchen-1'].spatialSynergy.aestheticPenaltyPct,
      -0.20,
      1e-9,
      'Cafe/Kitchen yang berjarak 2 tile (< 3) dari Agriculture wajib terkena penalti -20% estetika'
    );
    // Pastikan bonus positif +30% sebelumnya tetap aktif bersamaan dengan catatan penalti
    assertAlmostEqual(
      facilities['kitchen-1'].spatialSynergy.conversionBonusPct,
      0.30,
      1e-9,
      'Bonus konversi +30% tetap terjaga saat penalti estetika aktif'
    );

    passedSuites.push('3. Ekonomi Spasial (+30% Nutrition, +15% Recovery, -20% Agriculture)');
  }

  // ------------------------------------------------------------------
  // TEST 4: Akurasi Proyeksi & Picking Kursor Isometric (Grid <-> Screen)
  // ------------------------------------------------------------------
  {
    const camera: IsoCamera = {
      originX: 600,
      originY: 64,
      zoom: 1.0,
    };

    const halfH = GRID_CONFIG.isometricTile.tileHeightPx / 2;

    // Verifikasi seluruh 24x24 tile: klik tepat di titik tengah belah ketupat tile wajib kembali ke (col, row) yang sama
    for (let row = 0; row < 24; row++) {
      for (let col = 0; col < 24; col++) {
        const topVertex = gridToIsoScreen({ col, row }, camera);
        const tileCenter = { x: topVertex.x, y: topVertex.y + halfH };
        const picked = isoScreenToGrid(tileCenter, camera);

        if (picked.col !== col || picked.row !== row) {
          throw new Error(
            `[GAGAL] Picking meleset pada (${col}, ${row}) -> terbaca (${picked.col}, ${picked.row})`
          );
        }
      }
    }

    passedSuites.push('4. Akurasi Picking Kursor 2D Isometric pada Seluruh 576 Tile (24x24)');
  }

  console.log('=== HASIL VERIFIKASI UNIT TEST FASE 2 ===');
  for (const suite of passedSuites) {
    console.log(`[LULUS] ${suite}`);
  }
  console.log(`Total: ${passedSuites.length}/4 kelompok pengujian spasial & isometrik lulus 100%.`);
}

runGridSystemUnitTests();
