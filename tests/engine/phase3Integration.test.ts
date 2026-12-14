// Target Path: tests/engine/phase3Integration.test.ts
// Unit test integrasi Fase 3: memverifikasi Rantai Produksi Agrikultur & Dapur Nutrisi,
// Batas Gudang (StorageCap), A* Pathfinding di atas tile PATH, dan siklus penuh FSM Pengunjung.

import { GRID_CONFIG } from '../../src/config/gridConfig';
import { NUTRITION_CONFIG } from '../../src/config/nutritionConfig';
import {
  createInitialValleyGrid,
  placeFacilityOnGrid,
  placePathTile,
} from '../../src/engine/gridSystem';
import { findPathOnWalkway } from '../../src/engine/pathfinding';
import {
  createInitialWarehouse,
  purchaseNutritionForVisitor,
  tickAgricultureProduction,
  tickKitchenProduction,
  upgradeWarehouseStorage,
} from '../../src/engine/productionSystem';
import {
  spawnVisitorAgent,
  tickVisitorAgents,
} from '../../src/engine/visitorAI';
import { FacilityInstance, VisitorAgent } from '../../src/types/gameTypes';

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

export function runPhase3IntegrationTests(): void {
  const passedSuites: string[] = [];

  // ------------------------------------------------------------------
  // TEST 1: Timer Panen Agrikultur (Pisang, Kelapa, Kopi, Telur) & StorageCap
  // ------------------------------------------------------------------
  {
    let warehouse = createInitialWarehouse();

    const makeAgriFacility = (
      id: string,
      crop: 'BANANA' | 'COCONUT' | 'COFFEE_BEAN' | 'EGG'
    ): FacilityInstance => ({
      id,
      definitionId: id,
      zone: 'AGRICULTURE',
      origin: { col: 3, row: 14 },
      footprint: { width: 2, height: 2 },
      entryTile: { col: 3, row: 12 },
      exitTile: { col: 3, row: 12 },
      level: 1,
      maxCapacity: 2,
      ticketPrice: 0,
      dailyUpkeep: 10,
      rating: 8,
      occupantAgentIds: [],
      queueAgentIds: [],
      currentDemand: 0,
      congestionPenaltyPct: 0,
      activeRecipeOrCropId: crop,
      productionProgressSec: 0,
      spatialSynergy: {
        conversionBonusPct: 0,
        recoveryBonusPct: 0,
        aestheticPenaltyPct: 0,
        activeNotes: [],
      },
      lifetimeRevenue: 0,
      todayRevenue: 0,
      todayVisitorsServed: 0,
    });

    // Kebun Pisang: 30 detik -> 2 Pisang
    const bananaRes = tickAgricultureProduction(
      makeAgriFacility('banana-farm', 'BANANA'),
      warehouse,
      30
    );
    warehouse = bananaRes.warehouse;
    assertCondition(
      warehouse.items.BANANA.quantity === 2,
      'Kebun Pisang 30 detik wajib menghasilkan 2 Pisang'
    );

    // Pohon Kelapa: 45 detik -> 2 Kelapa
    const coconutRes = tickAgricultureProduction(
      makeAgriFacility('coconut-tree', 'COCONUT'),
      warehouse,
      45
    );
    warehouse = coconutRes.warehouse;
    assertCondition(
      warehouse.items.COCONUT.quantity === 2,
      'Pohon Kelapa 45 detik wajib menghasilkan 2 Kelapa'
    );

    // Kebun Kopi: 60 detik -> 2 Biji Kopi
    const coffeeRes = tickAgricultureProduction(
      makeAgriFacility('coffee-farm', 'COFFEE_BEAN'),
      warehouse,
      60
    );
    warehouse = coffeeRes.warehouse;
    assertCondition(
      warehouse.items.COFFEE_BEAN.quantity === 2,
      'Kebun Kopi 60 detik wajib menghasilkan 2 Biji Kopi'
    );

    // Kandang Ayam: 50 detik -> 3 Telur
    const eggRes = tickAgricultureProduction(
      makeAgriFacility('chicken-coop', 'EGG'),
      warehouse,
      50
    );
    warehouse = eggRes.warehouse;
    assertCondition(
      warehouse.items.EGG.quantity === 3,
      'Kandang Ayam 50 detik wajib menghasilkan 3 Telur'
    );
    assertCondition(
      warehouse.totalStoredUnits === 9,
      'Total unit di gudang wajib 9 (2+2+2+3)'
    );

    // Uji batas StorageCap: paksa cap kecil (10 unit), lalu panen 2 Pisang -> hanya 1 yang masuk gudang!
    warehouse.storageCap = 10;
    const cappedRes = tickAgricultureProduction(
      makeAgriFacility('banana-farm-2', 'BANANA'),
      warehouse,
      60
    );
    assertCondition(
      cappedRes.warehouse.totalStoredUnits === 10 &&
        cappedRes.harvestedQty === 1,
      'Panen tidak boleh menembus batas StorageCap gudang'
    );

    // Uji upgrade kapasitas gudang
    const upgraded = upgradeWarehouseStorage(cappedRes.warehouse, 500);
    assertCondition(
      upgraded.success && upgraded.warehouse.storageCap > 40,
      'Upgrade gudang wajib menaikkan StorageCap'
    );

    passedSuites.push('1. Timer Panen Agrikultur (Pisang, Kelapa, Kopi, Telur) & StorageCap');
  }

  // ------------------------------------------------------------------
  // TEST 2: Pengolahan Dapur Nutrisi & Efek Produk Bernilai Tambah
  // ------------------------------------------------------------------
  {
    let warehouse = createInitialWarehouse();
    warehouse.items.COCONUT.quantity = 1;
    warehouse.items.COFFEE_BEAN.quantity = 2;
    warehouse.items.BANANA.quantity = 2;
    warehouse.items.EGG.quantity = 2;
    warehouse.totalStoredUnits = 7;

    let kitchen: FacilityInstance = {
      id: 'kitchen-test',
      definitionId: 'SMOOTHIE_KITCHEN',
      zone: 'NUTRITION',
      origin: { col: 12, row: 15 },
      footprint: { width: 2, height: 2 },
      entryTile: { col: 11, row: 15 },
      exitTile: { col: 11, row: 16 },
      level: 1,
      maxCapacity: 5,
      ticketPrice: 12,
      dailyUpkeep: 25,
      rating: 13,
      occupantAgentIds: [],
      queueAgentIds: [],
      currentDemand: 0,
      congestionPenaltyPct: 0,
      activeRecipeOrCropId: null,
      productionProgressSec: 0,
      spatialSynergy: {
        conversionBonusPct: 0.3,
        recoveryBonusPct: 0,
        aestheticPenaltyPct: 0,
        activeNotes: [],
      },
      lifetimeRevenue: 0,
      todayRevenue: 0,
      todayVisitorsServed: 0,
    };

    // Verifikasi harga jual Air Kelapa Segar = 3x bahan mentah Kelapa
    assertAlmostEqual(
      NUTRITION_CONFIG.items.FRESH_COCONUT_WATER.unitSellPrice,
      NUTRITION_CONFIG.items.COCONUT.unitBaseCost * 3,
      1e-9,
      'Air Kelapa Segar wajib bernilai jual 3x bahan mentah'
    );

    // Olah keempat menu secara berurutan di dapur
    const recipesToCraft = [
      { id: 'FRESH_COCONUT_WATER' as const, sec: 8 },
      { id: 'LOCAL_BLACK_COFFEE' as const, sec: 10 },
      { id: 'BANANA_OAT_SMOOTHIE' as const, sec: 10 },
      { id: 'RICE_EGG_PACK' as const, sec: 12 },
    ];

    for (const r of recipesToCraft) {
      kitchen.activeRecipeOrCropId = r.id;
      kitchen.productionProgressSec = 0;
      const crafted = tickKitchenProduction(kitchen, warehouse, r.sec);
      kitchen = crafted.facility;
      warehouse = crafted.warehouse;
      assertCondition(
        crafted.craftedQty === 1 && warehouse.items[r.id].quantity === 1,
        `Dapur wajib menghasilkan 1 ${r.id}`
      );
    }

    // Verifikasi Atlet Kalistenik otomatis memprioritaskan Paket Nasi & Telur (+70% energi)
    const athleteBuy = purchaseNutritionForVisitor(
      warehouse,
      'CALISTHENICS_ATHLETE',
      75
    );
    assertCondition(
      athleteBuy.purchased &&
        athleteBuy.itemId === 'RICE_EGG_PACK' &&
        athleteBuy.energyRestored === 70,
      'CalisthenicsAthlete wajib memilih Paket Nasi & Telur (+70% energi)'
    );

    // Verifikasi Kopi Hitam Lokal memberikan buff +25% kecepatan (1.25x)
    const coffeeBuy = purchaseNutritionForVisitor(
      athleteBuy.warehouse,
      'DISTANCE_RUNNER',
      65,
      'LOCAL_BLACK_COFFEE'
    );
    assertAlmostEqual(
      coffeeBuy.moveSpeedMultiplierBuff,
      1.25,
      1e-9,
      'Kopi Hitam Lokal wajib memberikan +25% kecepatan lari/jalan'
    );

    // Verifikasi Banana Oat Smoothie memulihkan 40% energi
    const smoothieBuy = purchaseNutritionForVisitor(
      coffeeBuy.warehouse,
      'BEGINNER',
      35,
      'BANANA_OAT_SMOOTHIE'
    );
    assertAlmostEqual(
      smoothieBuy.energyRestored,
      40,
      1e-9,
      'Banana Oat Smoothie wajib memulihkan 40% energi'
    );

    passedSuites.push('2. Pengolahan 4 Resep Dapur Nutrisi & Buff Spesifik Segmen');
  }

  // ------------------------------------------------------------------
  // TEST 3: A* Pathfinding di atas Tile Jalan Setapak (PATH)
  // ------------------------------------------------------------------
  {
    const grid = createInitialValleyGrid();
    // Cari rute dari Gerbang Masuk (62, 124) berbelok ke (50, 112) pada jalan melintang
    const route = findPathOnWalkway(
      grid,
      { col: 62, row: 124 },
      { col: 50, row: 112 }
    );
    assertCondition(
      route !== null && route.length === 12 + 12,
      'Rute A* dari (62,124) ke (50,112) wajib sepanjang tepat 24 langkah Manhattan di atas PATH'
    );

    for (const step of route!) {
      assertCondition(
        grid[step.row][step.col].terrain === 'PATH',
        'Setiap langkah rute A* wajib berada di atas tile PATH'
      );
    }

    // Tujuan di atas rumput/sungai wajib ditolak (null)
    const invalidGrassRoute = findPathOnWalkway(
      grid,
      { col: 62, row: 124 },
      { col: 2, row: 2 }
    );
    assertCondition(
      invalidGrassRoute === null,
      'A* wajib mengembalikan null jika tujuan bukan tile PATH'
    );

    passedSuites.push('3. Navigasi A* Pathfinding Murni di Atas Tile PATH');
  }

  // ------------------------------------------------------------------
  // TEST 4: Simulasi Siklus Hidup Penuh Pengunjung (FSM End-to-End)
  // ------------------------------------------------------------------
  {
    let grid = createInitialValleyGrid();
    let facilities: Record<string, FacilityInstance> = {};

    // 1. Bangun Pull-Up Bar (STRENGTH) di (61, 116) menempel pada jalan utama col=62
    const pullUp = placeFacilityOnGrid(grid, facilities, {
      id: 'pullup-main',
      definitionId: 'PULL_UP_BAR',
      zone: 'STRENGTH',
      origin: { col: 61, row: 116 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 2,
      ticketPrice: 10,
      dailyUpkeep: 12,
      rating: 12,
    });
    grid = pullUp.grid;
    facilities = pullUp.facilities;

    // 2. Bangun Smoothie & Protein Kitchen (NUTRITION) tepat di seberang pintu keluar (63, 116) -> Sinergi +30%!
    const kitchen = placeFacilityOnGrid(grid, facilities, {
      id: 'kitchen-main',
      definitionId: 'SMOOTHIE_KITCHEN',
      zone: 'NUTRITION',
      origin: { col: 63, row: 116 },
      footprint: { width: 2, height: 2 },
      maxCapacity: 4,
      ticketPrice: 12,
      dailyUpkeep: 25,
      rating: 14,
    });
    grid = kitchen.grid;
    facilities = kitchen.facilities;

    // 3. Bangun Taman Pohon & Recovery Bench di (65, 111) dan (66, 111) menempel PATH row 112 -> Sinergi +15%!
    const park = placeFacilityOnGrid(grid, facilities, {
      id: 'tree-main',
      definitionId: 'SHADE_TREE_PARK',
      zone: 'DECORATION',
      origin: { col: 65, row: 111 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 0,
      ticketPrice: 0,
      dailyUpkeep: 2,
      rating: 5,
    });
    grid = park.grid;
    facilities = park.facilities;

    const recovery = placeFacilityOnGrid(grid, facilities, {
      id: 'recovery-river',
      definitionId: 'RECOVERY_BENCH',
      zone: 'RECOVERY',
      origin: { col: 66, row: 111 },
      footprint: { width: 1, height: 1 },
      maxCapacity: 2,
      ticketPrice: 6,
      dailyUpkeep: 8,
      rating: 10,
    });
    grid = recovery.grid;
    facilities = recovery.facilities;

    // Siapkan stok Kopi Hitam Lokal di gudang agar saat pengunjung haus (>60%), ia mendapat +25% speed buff!
    let warehouse = createInitialWarehouse();
    warehouse.items.LOCAL_BLACK_COFFEE.quantity = 3;
    warehouse.totalStoredUnits = 3;

    const entryExitGate = GRID_CONFIG.initialLayout.entryGate;
    const spawned = spawnVisitorAgent({
      id: 'visitor-athlete-1',
      segment: 'CALISTHENICS_ATHLETE',
      entryGateTile: entryExitGate,
      grid,
      facilities,
    });
    assertCondition(
      spawned !== null && spawned.state === 'ENTERING',
      'Pengunjung wajib berhasil spawn dengan state ENTERING'
    );

    let visitors: Record<string, VisitorAgent> = {
      [spawned!.id]: spawned!,
    };

    const observedStates = new Set<string>([spawned!.state]);
    let totalRevenue = 0;
    let finalReviewCount = 0;
    let observedSpeedBuff = 1.0;

    // Jalankan simulasi detak per detik (1 tick = 1 detik) hingga pengunjung selesai dan keluar dari gerbang
    for (let tick = 1; tick <= 120; tick++) {
      const step = tickVisitorAgents({
        grid,
        visitors,
        facilities,
        warehouse,
        exitGateTile: entryExitGate,
        dtSec: 1,
      });

      visitors = step.visitors;
      facilities = step.facilities;
      warehouse = step.warehouse;
      totalRevenue += step.totalRevenueEarned;
      finalReviewCount += step.departedReviews.length;

      const activeAgent = visitors['visitor-athlete-1'];
      if (activeAgent) {
        observedStates.add(activeAgent.state);
        if (activeAgent.moveSpeedMultiplier > observedSpeedBuff) {
          observedSpeedBuff = activeAgent.moveSpeedMultiplier;
        }
      } else if (finalReviewCount > 0) {
        break;
      }
    }

    assertCondition(
      observedStates.has('ENTERING') &&
        observedStates.has('WORKOUT') &&
        observedStates.has('SEEKING_SERVICE') &&
        observedStates.has('CONSUMING') &&
        observedStates.has('LEAVING'),
      `FSM wajib melewati seluruh siklus state utama, tercatat: ${Array.from(
        observedStates
      ).join(' -> ')}`
    );
    assertAlmostEqual(
      observedSpeedBuff,
      1.25,
      1e-9,
      'Pengunjung yang mengonsumsi Kopi Hitam Lokal wajib memperoleh moveSpeedMultiplier 1.25x'
    );
    assertCondition(
      warehouse.items.LOCAL_BLACK_COFFEE.quantity === 2,
      'Stok Kopi Hitam Lokal di gudang wajib berkurang 1 setelah dibeli pengunjung'
    );
    assertCondition(
      totalRevenue > 10 && finalReviewCount === 1,
      'Pengunjung wajib menghasilkan pendapatan multi-zona dan meninggalkan ulasan kepuasan saat keluar gerbang'
    );

    passedSuites.push(
      '4. Siklus Penuh FSM Pengunjung (ENTERING -> WORKOUT -> SEEKING_SERVICE -> CONSUMING -> LEAVING)'
    );
  }

  console.log('=== HASIL VERIFIKASI UNIT TEST INTEGRASI FASE 3 ===');
  for (const suite of passedSuites) {
    console.log(`[LULUS] ${suite}`);
  }
  console.log(`Total: ${passedSuites.length}/4 kelompok pengujian integrasi Fase 3 lulus 100%.`);
}

runPhase3IntegrationTests();
