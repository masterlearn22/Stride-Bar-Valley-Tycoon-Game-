// Target Path: tests/engine/economyEngine.test.ts
// Unit test deterministik untuk memverifikasi akurasi seluruh rumus ekonomi Fase 1.
// Dapat dijalankan langsung menggunakan Node.js / tsx / Vitest tanpa library tambahan.

import {
  calculateAllSegmentsArrival,
  calculateCycleThroughput,
  calculateDailyNetCashFlow,
  calculateLevelOutput,
  calculateOfflineProgress,
  calculateROI,
  calculateSegmentArrivalRate,
  calculateUpgradeCost,
} from '../../src/engine/economyEngine';
import { ECONOMY_CONFIG } from '../../src/config/economyConfig';

function assertAlmostEqual(
  actual: number,
  expected: number,
  epsilon = 1e-6,
  label = ''
): void {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(
      `[GAGAL] ${label} -> Diharapkan ${expected}, tetapi didapat ${actual} (selisih ${Math.abs(
        actual - expected
      )})`
    );
  }
}

function assertCondition(condition: boolean, label: string): void {
  if (!condition) {
    throw new Error(`[GAGAL] ${label}`);
  }
}

export function runEconomyEngineUnitTests(): void {
  const passedSuites: string[] = [];

  // ------------------------------------------------------------------
  // TEST 1: Kapasitas & Penalti Kepadatan (Throughput & Congestion)
  // ------------------------------------------------------------------
  {
    // Skenario A: Demand <= K (Tidak ada antrean)
    const normal = calculateCycleThroughput({
      demand: 6,
      capacityK: 8,
      ticketPrice: 15,
      baseDurationSec: 30,
      baseSatisfactionMultiplier: 1.0,
    });

    assertAlmostEqual(normal.servedVisitors, 6, 1e-9, 'Normal servedVisitors');
    assertAlmostEqual(normal.excessVisitors, 0, 1e-9, 'Normal excessVisitors');
    assertCondition(!normal.isCongested, 'Normal tidak boleh berstatus congested');
    assertAlmostEqual(
      normal.effectiveSatisfactionMultiplier,
      1.0,
      1e-9,
      'Normal satisfaction multiplier'
    );
    assertAlmostEqual(
      normal.effectiveDurationSec,
      30,
      1e-9,
      'Normal durasi tetap 30 detik'
    );
    // Income = min(6, 8) * 15 * 1.0 = 90
    assertAlmostEqual(normal.cycleIncome, 90, 1e-9, 'Normal cycleIncome');

    // Skenario B: Demand > K (Kelebihan 3 pengunjung -> penalti -15% kepuasan & +10% durasi)
    const congested = calculateCycleThroughput({
      demand: 11,
      capacityK: 8,
      ticketPrice: 15,
      baseDurationSec: 30,
      baseSatisfactionMultiplier: 1.0,
    });

    assertAlmostEqual(congested.servedVisitors, 8, 1e-9, 'Congested served = K');
    assertAlmostEqual(congested.excessVisitors, 3, 1e-9, 'Congested excess = 3');
    assertCondition(congested.isCongested, 'Congested harus bernilai true');
    assertAlmostEqual(
      congested.satisfactionPenaltyPct,
      0.15,
      1e-9,
      'Penalti kepuasan 3 * 5% = 15%'
    );
    assertAlmostEqual(
      congested.effectiveSatisfactionMultiplier,
      0.85,
      1e-9,
      'Multiplier kepuasan efektif = 0.85'
    );
    assertAlmostEqual(
      congested.effectiveDurationSec,
      33,
      1e-9,
      'Durasi melambat 10% dari 30s menjadi 33s'
    );
    // Income = 8 * 15 * 0.85 = 102
    assertAlmostEqual(congested.cycleIncome, 102, 1e-9, 'Congested cycleIncome');

    passedSuites.push('1. Throughput & Congestion Penalty');
  }

  // ------------------------------------------------------------------
  // TEST 2: Hukum Diminishing Returns, Upgrade & Kalkulator ROI
  // ------------------------------------------------------------------
  {
    const baseCost = 200;
    const baseOutput = 4;

    // Level 3: Cost(3) = 200 * (1.18 ^ 3) = 328.6064
    const costLv3 = calculateUpgradeCost(baseCost, 3);
    assertAlmostEqual(costLv3, 200 * Math.pow(1.18, 3), 1e-6, 'Upgrade Cost Lv3');

    // Level 3: Output(3) = 4 * (1 + 0.15 * 3) = 4 * 1.45 = 5.8
    const outputLv3 = calculateLevelOutput(baseOutput, 3);
    assertAlmostEqual(outputLv3, 5.8, 1e-6, 'Upgrade Output Lv3');

    // Verifikasi Diminishing Returns: ROI level rendah lebih cepat balik modal dibanding level tinggi
    const roiEarly = calculateROI({
      baseCost: 200,
      baseOutput: 4,
      currentLevel: 1, // Upgrade ke level 2
      ticketPrice: 10,
      cycleDurationSec: 30, // 2 siklus per menit
      dailyUpkeep: 30, // 10 koin/menit untuk bangunan baru
    });

    const roiLate = calculateROI({
      baseCost: 200,
      baseOutput: 4,
      currentLevel: 10, // Upgrade ke level 11 (biaya eksponensial jauh lebih mahal)
      ticketPrice: 10,
      cycleDurationSec: 30,
      dailyUpkeep: 30,
    });

    // Marginal output gain per 1 level selalu konstan: 4 * 0.15 = 0.60 slot
    // Tambahan pendapatan per menit = 0.60 * (60/30) * 10 = 12 koin/menit
    assertAlmostEqual(
      roiEarly.marginalOutputGain,
      0.6,
      1e-6,
      'Marginal output gain Lv1->2'
    );
    assertAlmostEqual(
      roiEarly.marginalNetIncomePerMinute,
      12,
      1e-6,
      'Marginal income/menit = 12'
    );
    assertAlmostEqual(
      roiEarly.upgradePaybackMinutes,
      (200 * Math.pow(1.18, 2)) / 12,
      1e-6,
      'Estimasi waktu balik modal Lv2 dalam menit'
    );

    assertCondition(
      roiLate.upgradePaybackMinutes > roiEarly.upgradePaybackMinutes,
      'Waktu balik modal level tinggi harus lebih lama akibat diminishing returns'
    );
    assertCondition(
      roiLate.recommendedAction === 'BUILD_NEW',
      'Pada level tinggi (Lv10->11), membangun fasilitas baru harus lebih efisien daripada upgrade'
    );

    passedSuites.push('2. Diminishing Returns, Upgrade & ROI');
  }

  // ------------------------------------------------------------------
  // TEST 3: Elastisitas Harga & Segmentasi Pengunjung
  // ------------------------------------------------------------------
  {
    // Saat harga tiket naik 2x lipat dari rating (Rating = 10, Price = 20 -> rasio 0.5):
    // Beginner (e = 1.6) harus turun jauh lebih tajam secara persentase dibanding CalisthenicsAthlete (e = 0.8)
    const fairPriceArrivals = calculateAllSegmentsArrival(10, 10);
    const expensiveArrivals = calculateAllSegmentsArrival(10, 20);

    // Saat Rating == Price (rasio 1.0), ArrivalRate == BaseDemand masing-masing segmen
    assertAlmostEqual(
      fairPriceArrivals.bySegment.BEGINNER,
      ECONOMY_CONFIG.visitorSegments.BEGINNER.baseDemand,
      1e-6,
      'Beginner base arrival saat rasio 1.0'
    );

    const beginnerRetentionRatio =
      expensiveArrivals.bySegment.BEGINNER /
      fairPriceArrivals.bySegment.BEGINNER; // 0.5 ^ 1.6 = ~0.329877
    const athleteRetentionRatio =
      expensiveArrivals.bySegment.CALISTHENICS_ATHLETE /
      fairPriceArrivals.bySegment.CALISTHENICS_ATHLETE; // 0.5 ^ 0.8 = ~0.574349

    assertAlmostEqual(
      beginnerRetentionRatio,
      Math.pow(0.5, 1.6),
      1e-6,
      'Retensi Beginner pada kenaikan harga 2x'
    );
    assertAlmostEqual(
      athleteRetentionRatio,
      Math.pow(0.5, 0.8),
      1e-6,
      'Retensi CalisthenicsAthlete pada kenaikan harga 2x'
    );
    assertCondition(
      beginnerRetentionRatio < athleteRetentionRatio,
      'Beginner (e=1.6) wajib lebih sensitif terhadap kenaikan harga dibanding CalisthenicsAthlete (e=0.8)'
    );

    // Uji pengali Weekend Event (2.5x)
    const eventRunnerArrival = calculateSegmentArrivalRate({
      segmentId: 'DISTANCE_RUNNER',
      facilityRating: 15,
      ticketPrice: 10,
      demandMultiplier: 2.5,
    });
    assertAlmostEqual(
      eventRunnerArrival,
      7 * Math.pow(1.5, 0.9) * 2.5,
      1e-6,
      'ArrivalRate DistanceRunner saat Weekend Event 2.5x'
    );

    passedSuites.push('3. Price Elasticity & Visitor Segments');
  }

  // ------------------------------------------------------------------
  // TEST 4: Arus Kas Bersih Harian (Net Cash Flow)
  // ------------------------------------------------------------------
  {
    const dailyReport = calculateDailyNetCashFlow({
      grossRevenue: 540,
      facilityUpkeeps: [45, 60, 75], // Total upkeep = 180
    });

    assertAlmostEqual(
      dailyReport.totalFacilityUpkeep,
      180,
      1e-9,
      'Total upkeep fasilitas'
    );
    assertAlmostEqual(
      dailyReport.netCashFlow,
      360,
      1e-9,
      'NetCashFlow = 540 - 180 = 360'
    );
    // 1 hari game = 3 menit -> 360 / 3 = +120 koin/menit
    assertAlmostEqual(
      dailyReport.netCashFlowPerMinute,
      120,
      1e-9,
      'NetCashFlow per menit = +120'
    );
    assertCondition(!dailyReport.isDeficit, 'Tidak boleh defisit');

    passedSuites.push('4. Daily Net Cash Flow');
  }

  // ------------------------------------------------------------------
  // TEST 5: Offline Progress Calculator (Cap 8 Jam & Efisiensi 60%)
  // ------------------------------------------------------------------
  {
    const t0 = 1_700_000_000_000;
    // Pemain menutup aplikasi selama 12 jam (43.200 detik) -> harus dipotong di batas 8 jam (28.800 detik)
    const twelveHoursMs = 12 * 3600 * 1000;

    const offline = calculateOfflineProgress({
      lastSavedAtMs: t0,
      nowMs: t0 + twelveHoursMs,
      dailyServiceGrossRevenue: 300, // 300 koin per hari game
      dailyTotalUpkeep: 100,         // 100 koin per hari game
      itemStreams: [
        {
          itemId: 'FRESH_COCONUT_WATER',
          initialStock: 20,
          productionPerSec: 0.02,        // 0.02 * 17.280s = 345.6 unit diproduksi
          consumptionDemandPerSec: 0.05, // 0.05 * 17.280s = 864 unit diminta (terbatas suplai 365.6!)
          unitSellPrice: 12,
          maxItemStorageCap: 100,
        },
      ],
    });

    assertCondition(
      offline.wasCappedAtMaxHours,
      'Durasi offline 12 jam wajib terkena batas 8 jam'
    );
    assertAlmostEqual(
      offline.cappedElapsedSec,
      28_800,
      1e-9,
      'Capped elapsed = 28.800 detik (8 jam)'
    );
    // Efisiensi 60%: 28.800 * 0.60 = 17.280 detik simulasi efektif
    assertAlmostEqual(
      offline.effectiveSimulatedSec,
      17_280,
      1e-9,
      'Effective simulated sec = 17.280 detik'
    );
    // Hari game tersimulasi: 17.280 / 180 = 96 hari game
    assertAlmostEqual(
      offline.simulatedGameDays,
      96,
      1e-9,
      'Simulated game days = 96 hari'
    );

    const coconutSummary = offline.itemSummaries.FRESH_COCONUT_WATER;
    // Suplai total = 20 + 345.6 = 365.6 unit, seluruhnya habis terjual karena demand 864 unit
    assertAlmostEqual(
      coconutSummary.consumedUnits,
      365.6,
      1e-6,
      'Konsumsi Air Kelapa dibatasi oleh ketersediaan stok + produksi'
    );
    assertAlmostEqual(
      coconutSummary.endingStock,
      0,
      1e-6,
      'Stok akhir habis = 0'
    );
    assertAlmostEqual(
      coconutSummary.missedDemandUnits,
      864 - 365.6,
      1e-6,
      'Pencatatan potensi permintaan yang meleset saat stok habis'
    );

    // Total kas bersih offline = (300 * 96) + (365.6 * 12) - (100 * 96) = 28.800 + 4.387,2 - 9.600 = 23.587,2
    assertAlmostEqual(
      offline.netCashEarned,
      23_587.2,
      1e-6,
      'Total netCashEarned selama offline'
    );

    passedSuites.push('5. Offline Progress Calculator (8h Cap & 60% Efficiency)');
  }

  console.log('=== HASIL VERIFIKASI UNIT TEST FASE 1 ===');
  for (const suite of passedSuites) {
    console.log(`[LULUS] ${suite}`);
  }
  console.log(`Total: ${passedSuites.length}/5 kelompok pengujian ekonomi lulus 100%.`);
}

// Jalankan otomatis saat dieksekusi langsung sebagai script pengujian
runEconomyEngineUnitTests();
