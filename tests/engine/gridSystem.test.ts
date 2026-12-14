// Target Path: tests/engine/gridSystem.test.ts
// Unit test deterministik untuk Fase 2: Peta Grid 125x125, Validasi Penempatan Multi-Tile (termasuk Gym 6x6 & Park 8x8),
// Sinergi Tata Letak Spasial (Location Economics), dan Proyeksi Koordinat Canvas Isometric.

import { getFacilitySpritePath } from '../../src/config/assetsConfig';
import { GRID_CONFIG } from '../../src/config/gridConfig';
import {
  createInitialValleyGrid,
  placeFacilityOnGrid,
  placePathTile,
  validateFacilityPlacement,
} from '../../src/engine/gridSystem';
import { upgradeFacilityAction } from '../../src/engine/stateManager';
import {
  gridToIsoScreen,
  IsoCamera,
  isoScreenToGrid,
} from '../../src/renderer/canvasRenderer';
import { FacilityInstance, GameState } from '../../src/types/gameTypes';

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
  // TEST 1: Inisialisasi Peta 125x125 (Sungai Tepi Peta, Rumput, & Jalan Setapak)
  // ------------------------------------------------------------------
  {
    const grid = createInitialValleyGrid();
    assertCondition(grid.length === 125, 'Tinggi peta wajib 125 baris');
    assertCondition(grid[0].length === 125, 'Lebar peta wajib 125 kolom');
    assertCondition(
      grid[0][5].terrain === 'RIVER' && grid[1][5].terrain === 'RIVER',
      'Tepi utara peta wajib berupa aliran sungai (RIVER)'
    );
    assertCondition(
      grid[60][124].terrain === 'RIVER',
      'Tepi timur peta wajib berupa aliran sungai (RIVER)'
    );
    assertCondition(
      grid[124][62].terrain === 'PATH',
      'Gerbang masuk utama (62, 124) wajib berupa jalan setapak (PATH)'
    );
    assertCondition(
      grid[112][40].terrain === 'PATH',
      'Jalur melintang lembah (row 112) wajib berupa PATH'
    );

    passedSuites.push('1. Inisialisasi Peta Lembah 125x125 (Grass, River, Path)');
  }

  // ------------------------------------------------------------------
  // TEST 2: Validasi Penempatan Bangunan Multi-Tile (1x1, 4x2, Gym 6x6, Park 8x8)
  // ------------------------------------------------------------------
  {
    let grid = createInitialValleyGrid();
    let facilities: Record<string, FacilityInstance> = {};

    // A. Gagal: Keluar batas peta 125x125 (Lintasan Lari 4x2 di col 123)
    const outOfBounds = validateFacilityPlacement(
      grid,
      { col: 123, row: 110 },
      { width: 4, height: 2 }
    );
    assertCondition(
      !outOfBounds.isValid && outOfBounds.rejectionReason === 'OUT_OF_BOUNDS',
      'Bangunan 4x2 yang melewati kolom 124 wajib ditolak (OUT_OF_BOUNDS)'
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
      { col: 20, row: 40 },
      { width: 2, height: 2 }
    );
    assertCondition(
      !noPath.isValid && noPath.rejectionReason === 'NO_ADJACENT_PATH',
      'Bangunan tanpa akses minimal 1 tile PATH wajib ditolak (NO_ADJACENT_PATH)'
    );

    // D. Sukses: Gym & Fitness Center 6x6 di (55, 106) -> sisi bawah (baris 111) menempel ke PATH baris 112
    const gymPreset = GRID_CONFIG.sampleFacilities.GYM_CENTER;
    const gymPlacement = placeFacilityOnGrid(grid, facilities, {
      id: 'gym-1',
      definitionId: gymPreset.definitionId,
      zone: gymPreset.zone,
      origin: { col: 55, row: 106 },
      footprint: gymPreset.footprint,
      maxCapacity: gymPreset.baseCapacity,
      ticketPrice: gymPreset.baseTicketPrice,
      dailyUpkeep: gymPreset.dailyUpkeep,
      rating: gymPreset.baseRating,
    });
    assertCondition(
      gymPlacement.validation.isValid &&
        gymPreset.footprint.width === 6 &&
        gymPreset.footprint.height === 6,
      'Gym & Fitness Center 6x6 yang menempel pada PATH baris 112 wajib valid'
    );
    grid = gymPlacement.grid;
    facilities = gymPlacement.facilities;

    // E. Sukses: Taman Olahraga Calisthenics 8x8 di (64, 113) -> menempel ke PATH baris 112
    const parkPreset = GRID_CONFIG.sampleFacilities.CALISTHENICS_PARK;
    const parkPlacement = placeFacilityOnGrid(grid, facilities, {
      id: 'park-1',
      definitionId: parkPreset.definitionId,
      zone: parkPreset.zone,
      origin: { col: 64, row: 113 },
      footprint: parkPreset.footprint,
      maxCapacity: parkPreset.baseCapacity,
      ticketPrice: parkPreset.baseTicketPrice,
      dailyUpkeep: parkPreset.dailyUpkeep,
      rating: parkPreset.baseRating,
    });
    assertCondition(
      parkPlacement.validation.isValid &&
        parkPreset.footprint.width === 8 &&
        parkPreset.footprint.height === 8,
      'Taman Olahraga Calisthenics 8x8 yang menempel pada PATH baris 112 wajib valid'
    );
    grid = parkPlacement.grid;
    facilities = parkPlacement.facilities;

    // F. Gagal: Menumpuk sebagian di atas Gym 6x6 yang sudah berdiri
    const overlapCheck = validateFacilityPlacement(
      grid,
      { col: 58, row: 110 },
      { width: 2, height: 2 }
    );
    assertCondition(
      !overlapCheck.isValid &&
        overlapCheck.rejectionReason === 'OVERLAPS_EXISTING_FACILITY',
      'Bangunan yang menumpuk di atas fasilitas lain wajib ditolak'
    );

    // G. Verifikasi Upgrade Level 1 -> 2 -> 3 mengubah fitur kapasitas/rating & path sprite bangunan
    const dummyState = {
      cash: 5000,
      facilities,
    } as unknown as GameState;
    const upg2 = upgradeFacilityAction(dummyState, 'gym-1');
    const upg3 = upgradeFacilityAction(upg2.state, 'gym-1');
    assertCondition(
      upg2.success &&
        upg3.success &&
        upg3.state.facilities['gym-1'].level === 3 &&
        upg3.state.facilities['gym-1'].maxCapacity >
          facilities['gym-1'].maxCapacity &&
        upg3.state.facilities['gym-1'].rating > facilities['gym-1'].rating &&
        getFacilitySpritePath('GYM_CENTER', 1) !==
          getFacilitySpritePath('GYM_CENTER', 2) &&
        getFacilitySpritePath('GYM_CENTER', 2) !==
          getFacilitySpritePath('GYM_CENTER', 3),
      'Upgrade Level 1->2->3 wajib meningkatkan kapasitas/rating dan menggunakan sprite berbeda per level'
    );

    passedSuites.push('2. Validasi Penempatan Multi-Tile (6x6 Gym, 8x8 Calisthenics Park) & Upgrade Level');
  }

  // ------------------------------------------------------------------
  // TEST 3: Sinergi Tata Letak Spasial (+30% Nutrition, +15% Recovery, -20% Agriculture)
  // ------------------------------------------------------------------
  {
    let grid = createInitialValleyGrid();
    let facilities: Record<string, FacilityInstance> = {};

    // 1) Bangun Pull-Up Bar (1x1, STRENGTH) di (61, 115) -> menempel kiri PATH utama col=62, exitTile (62, 115)
    const pullUpRes = placeFacilityOnGrid(grid, facilities, {
      id: 'pullup-1',
      definitionId: 'PULL_UP_BAR',
      zone: 'STRENGTH',
      origin: { col: 61, row: 115 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 2,
      ticketPrice: 8,
      dailyUpkeep: 12,
      rating: 10,
    });
    assertCondition(pullUpRes.validation.isValid, 'Pull-Up Bar valid');
    grid = pullUpRes.grid;
    facilities = pullUpRes.facilities;

    // 2) Bangun Smoothie Kitchen (2x2, NUTRITION) di seberang jalan (63, 115) -> jarak <= 3 -> Bonus +30%!
    const kitchenRes = placeFacilityOnGrid(grid, facilities, {
      id: 'kitchen-1',
      definitionId: 'SMOOTHIE_KITCHEN',
      zone: 'NUTRITION',
      origin: { col: 63, row: 115 },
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

    // 3) Sambungkan jalan ke tepi sungai utara di col=62, lalu tempatkan Recovery Bench di col=61 menyentuh RIVER!
    let riverBankRow = 4;
    for (let r = 1; r <= 6; r++) {
      if (grid[r - 1][61].terrain === 'RIVER' && grid[r][61].terrain === 'GRASS') {
        riverBankRow = r;
        break;
      }
    }
    for (let r = riverBankRow; r <= 6; r++) {
      grid = placePathTile(grid, { col: 62, row: r }).grid;
    }

    const benchRes = placeFacilityOnGrid(grid, facilities, {
      id: 'bench-river',
      definitionId: 'RECOVERY_BENCH',
      zone: 'RECOVERY',
      origin: { col: 61, row: riverBankRow },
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

    // 4) Uji Penalti Lingkungan (-20%): Tempatkan Kebun (2x2, AGRICULTURE) di (63, 118) (< 3 tile dari kitchen)
    const farmTooClose = placeFacilityOnGrid(grid, facilities, {
      id: 'farm-close',
      definitionId: 'BANANA_COMPOST_FARM',
      zone: 'AGRICULTURE',
      origin: { col: 63, row: 118 },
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
      'Cafe/Kitchen yang berjarak < 3 tile dari Agriculture wajib terkena penalti -20% estetika'
    );
    assertAlmostEqual(
      facilities['kitchen-1'].spatialSynergy.conversionBonusPct,
      0.30,
      1e-9,
      'Bonus konversi +30% tetap terjaga saat penalti estetika aktif'
    );

    passedSuites.push('3. Ekonomi Spasial (+30% Nutrition, +15% Recovery, -20% Agriculture)');
  }

  // ------------------------------------------------------------------
  // TEST 4: Akurasi Proyeksi & Picking Kursor Isometric (Grid <-> Screen) pada 125x125
  // ------------------------------------------------------------------
  {
    const camera: IsoCamera = {
      originX: 600,
      originY: 64,
      zoom: 1.0,
    };

    const halfH = GRID_CONFIG.isometricTile.tileHeightPx / 2;

    for (let row = 0; row < 125; row++) {
      for (let col = 0; col < 125; col++) {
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

    passedSuites.push('4. Akurasi Picking Kursor 2D Isometric pada Seluruh 15.625 Tile (125x125)');
  }

  console.log('=== HASIL VERIFIKASI UNIT TEST FASE 2 ===');
  for (const suite of passedSuites) {
    console.log(`[LULUS] ${suite}`);
  }
  console.log(`Total: ${passedSuites.length}/4 kelompok pengujian spasial & isometrik lulus 100%.`);
}

runGridSystemUnitTests();
