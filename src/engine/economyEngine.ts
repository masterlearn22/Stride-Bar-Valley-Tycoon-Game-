// Target Path: src/engine/economyEngine.ts
// Mesin matematika ekonomi murni (pure functions) untuk Stride & Bar Valley.
// Seluruh konstanta dibaca dari config/economyConfig.ts tanpa efek samping UI/DOM.

import {
  ECONOMY_CONFIG,
  EconomyConfig,
  EconomyVisitorSegmentId,
} from '../config/economyConfig';

// ==========================================
// TIPE INPUT & OUTPUT MODUL EKONOMI
// ==========================================

export interface ThroughputCalculationInput {
  /** Jumlah pengunjung yang ingin memakai fasilitas pada siklus saat ini */
  demand: number;
  /** Kapasitas maksimum slot fasilitas (K) */
  capacityK: number;
  /** Harga tiket atau layanan per pengunjung */
  ticketPrice: number;
  /** Durasi standar pemakaian fasilitas dalam detik (sebelum penalti kepadatan) */
  baseDurationSec: number;
  /** Pengali kepuasan dasar sebelum penalti antrean (default = 1.0) */
  baseSatisfactionMultiplier?: number;
}

export interface ThroughputCalculationResult {
  /** Jumlah pengunjung yang terlayani dalam siklus: min(Demand, K) */
  servedVisitors: number;
  /** Kelebihan pengunjung yang memicu antrean: max(0, Demand - K) */
  excessVisitors: number;
  /** Bernilai true apabila Demand > K */
  isCongested: boolean;
  /** Persentase penalti kepuasan (0.05 per kelebihan pengunjung) */
  satisfactionPenaltyPct: number;
  /** Pengali kepuasan efektif setelah dipotong penalti kepadatan */
  effectiveSatisfactionMultiplier: number;
  /** Durasi efektif sesi pemakaian (melambat 10% apabila Demand > K) */
  effectiveDurationSec: number;
  /** Pendapatan kotor siklus: min(Demand, K) * TicketPrice * SatisfactionMultiplier */
  cycleIncome: number;
}

export interface FacilityROIInput {
  /** Biaya dasar pembangunan fasilitas baru (BaseCost pada level 0/awal) */
  baseCost: number;
  /** Kapasitas/output dasar fasilitas (BaseOutput) */
  baseOutput: number;
  /** Level fasilitas saat ini (n >= 0; upgrade akan menaikkan ke level n + 1) */
  currentLevel: number;
  /** Harga tiket atau margin bersih per unit output */
  ticketPrice: number;
  /** Durasi satu siklus layanan fasilitas dalam detik */
  cycleDurationSec: number;
  /** Biaya perawatan fasilitas per hari game (opsional, default = 0 untuk perbandingan murni) */
  dailyUpkeep?: number;
  /** Pengali kepuasan rata-rata di fasilitas tersebut (default = 1.0) */
  satisfactionMultiplier?: number;
}

export interface FacilityROIResult {
  /** Level target setelah upgrade (currentLevel + 1) */
  targetLevel: number;
  /** Biaya upgrade untuk naik ke targetLevel: BaseCost * (1.18 ^ targetLevel) */
  upgradeCost: number;
  /** Output sebelum upgrade pada currentLevel */
  currentOutput: number;
  /** Output sesudah upgrade pada targetLevel */
  nextOutput: number;
  /** Tambahan kapasitas/output bersih dari upgrade */
  marginalOutputGain: number;
  /** Tambahan pendapatan bersih per menit waktu game dari upgrade */
  marginalNetIncomePerMinute: number;
  /** Estimasi waktu balik modal upgrade dalam menit waktu game */
  upgradePaybackMinutes: number;
  /** Estimasi waktu balik modal jika membangun fasilitas baru (BaseCost) dalam menit game */
  newBuildPaybackMinutes: number;
  /** Rekomendasi ekonomis berdasarkan waktu balik modal tercepat */
  recommendedAction: 'UPGRADE' | 'BUILD_NEW' | 'UNPROFITABLE';
}

export interface ArrivalRateInput {
  segmentId: EconomyVisitorSegmentId;
  facilityRating: number;
  ticketPrice: number;
  /** Pengali tambahan dari event akhir pekan atau reputasi (default = 1.0) */
  demandMultiplier?: number;
}

export interface DailyCashFlowInput {
  /** Total pemasukan kotor dari seluruh fasilitas & penjualan nutrisi dalam 1 hari game */
  grossRevenue: number;
  /** Daftar biaya perawatan harian dari masing-masing fasilitas aktif */
  facilityUpkeeps: readonly number[];
}

export interface DailyCashFlowResult {
  grossRevenue: number;
  totalFacilityUpkeep: number;
  /** GrossRevenue - TotalFacilityUpkeep */
  netCashFlow: number;
  /** Rata-rata arus kas bersih per menit real-time/game untuk indikator Top HUD */
  netCashFlowPerMinute: number;
  isDeficit: boolean;
}

export interface OfflineItemStreamInput {
  itemId: string;
  initialStock: number;
  /** Laju produksi kotor per detik (pada kecepatan normal 100%) */
  productionPerSec: number;
  /** Laju permintaan/konsumsi pengunjung per detik (pada kecepatan normal 100%) */
  consumptionDemandPerSec: number;
  /** Harga jual per unit jika item ini dijual langsung ke pengunjung (0 untuk bahan mentah) */
  unitSellPrice: number;
  /** Batas maksimum penyimpanan untuk item ini (opsional) */
  maxItemStorageCap?: number;
}

export interface OfflineItemStreamSummary {
  itemId: string;
  producedUnits: number;
  consumedUnits: number;
  missedDemandUnits: number;
  endingStock: number;
  salesRevenue: number;
}

export interface OfflineProgressInput {
  /** Timestamp terakhir game disimpan (ms) */
  lastSavedAtMs: number;
  /** Timestamp saat pemain membuka kembali aplikasi (ms) */
  nowMs: number;
  /** Pendapatan kotor tiket fasilitas olahraga per hari game saat terakhir disimpan */
  dailyServiceGrossRevenue: number;
  /** Total biaya upkeep seluruh fasilitas per hari game */
  dailyTotalUpkeep: number;
  /** Aliran produksi & konsumsi stok gudang selama offline (opsional) */
  itemStreams?: readonly OfflineItemStreamInput[];
}

export interface OfflineProgressResult {
  /** Selisih waktu nyata sejak penyimpanan terakhir (detik) */
  rawElapsedSec: number;
  /** Waktu offline setelah dibatasi maksimal 8 jam (28.800 detik) */
  cappedElapsedSec: number;
  /** Bernilai true jika pemain offline melebihi batas 8 jam */
  wasCappedAtMaxHours: boolean;
  /** Waktu simulasi efektif setelah dikalikan efisiensi 60% */
  effectiveSimulatedSec: number;
  /** Jumlah siklus hari game yang disimulasikan (effectiveSimulatedSec / 180) */
  simulatedGameDays: number;
  /** Pendapatan kotor dari tiket fasilitas olahraga */
  serviceGrossRevenue: number;
  /** Pendapatan kotor dari penjualan stok nutrisi selama offline */
  nutritionSalesRevenue: number;
  /** Total biaya perawatan fasilitas selama hari yang disimulasikan */
  totalUpkeepDeducted: number;
  /** Pendapatan bersih akhir yang ditambahkan ke kas pemain */
  netCashEarned: number;
  /** Ringkasan perubahan stok per item */
  itemSummaries: Record<string, OfflineItemStreamSummary>;
}

// ==========================================
// HELPER INTERNAL MURNI
// ==========================================

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

// ==========================================
// 1. KAPASITAS & PENALTI KEPADATAN
// ==========================================

/**
 * Menghitung pendapatan fasilitas per siklus, penalti kepuasan (-5% per kelebihan pengunjung),
 * dan perlambatan durasi pemakaian (+10% saat Demand > K).
 */
export function calculateCycleThroughput(
  input: ThroughputCalculationInput,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): ThroughputCalculationResult {
  const safeDemand = Math.max(0, input.demand);
  const safeCapacityK = Math.max(0, input.capacityK);
  const safeTicketPrice = Math.max(0, input.ticketPrice);
  const safeBaseDuration = Math.max(0.1, input.baseDurationSec);
  const baseSatisfaction = input.baseSatisfactionMultiplier ?? 1.0;

  const servedVisitors = Math.min(safeDemand, safeCapacityK);
  const excessVisitors = Math.max(0, safeDemand - safeCapacityK);
  const isCongested = excessVisitors > 0;

  const satisfactionPenaltyPct =
    excessVisitors * config.congestion.satisfactionPenaltyPerExcessVisitor;

  // Penalti -5% per kelebihan pengunjung mengurangi faktor kepuasan dasar secara proporsional
  const rawSatisfactionMultiplier =
    baseSatisfaction * (1 - satisfactionPenaltyPct);
  const effectiveSatisfactionMultiplier = clamp(
    rawSatisfactionMultiplier,
    config.congestion.minSatisfactionMultiplier,
    config.congestion.maxSatisfactionMultiplier
  );

  const effectiveDurationSec = isCongested
    ? safeBaseDuration * (1 + config.congestion.durationSlowdownPct)
    : safeBaseDuration;

  const cycleIncome =
    servedVisitors * safeTicketPrice * effectiveSatisfactionMultiplier;

  return {
    servedVisitors,
    excessVisitors,
    isCongested,
    satisfactionPenaltyPct,
    effectiveSatisfactionMultiplier,
    effectiveDurationSec,
    cycleIncome,
  };
}

// ==========================================
// 2. HUKUM DIMINISHING RETURNS, UPGRADE & ROI
// ==========================================

/**
 * Menghitung biaya upgrade level n: Cost(n) = BaseCost * (1.18 ^ n)
 */
export function calculateUpgradeCost(
  baseCost: number,
  levelN: number,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): number {
  const safeBaseCost = Math.max(0, baseCost);
  const safeLevel = Math.max(0, levelN);
  return safeBaseCost * Math.pow(config.upgrade.costGrowthBase, safeLevel);
}

/**
 * Menghitung kapasitas/output fasilitas pada level n: Output(n) = BaseOutput * (1 + 0.15 * n)
 */
export function calculateLevelOutput(
  baseOutput: number,
  levelN: number,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): number {
  const safeBaseOutput = Math.max(0, baseOutput);
  const safeLevel = Math.max(0, levelN);
  return (
    safeBaseOutput * (1 + config.upgrade.outputLinearGrowthRate * safeLevel)
  );
}

/**
 * Mengonversi nilai output kontinyu menjadi jumlah slot kapasitas bulat (integer K) untuk grid/antrean.
 */
export function calculateDiscreteSlotCapacity(
  baseOutput: number,
  levelN: number,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): number {
  return Math.max(1, Math.floor(calculateLevelOutput(baseOutput, levelN, config)));
}

/**
 * Menghitung estimasi waktu balik modal (ROI dalam menit waktu game) untuk naik 1 level
 * sekaligus membandingkannya dengan efisiensi membangun fasilitas baru dari nol.
 */
export function calculateROI(
  input: FacilityROIInput,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): FacilityROIResult {
  const targetLevel = Math.max(0, input.currentLevel) + 1;
  const upgradeCost = calculateUpgradeCost(input.baseCost, targetLevel, config);

  const currentOutput = calculateLevelOutput(
    input.baseOutput,
    input.currentLevel,
    config
  );
  const nextOutput = calculateLevelOutput(input.baseOutput, targetLevel, config);
  const marginalOutputGain = Math.max(0, nextOutput - currentOutput);

  const safeCycleSec = Math.max(1, input.cycleDurationSec);
  const cyclesPerGameMinute = config.time.secondsPerGameMinute / safeCycleSec;
  const satisfaction = input.satisfactionMultiplier ?? 1.0;
  const safePrice = Math.max(0, input.ticketPrice);

  // Tambahan biaya upkeep per menit jika ada kenaikan upkeep per level
  const baseUpkeep = Math.max(0, input.dailyUpkeep ?? 0);
  const marginalDailyUpkeep =
    baseUpkeep * config.upgrade.upkeepGrowthRatePerLevel;
  const marginalUpkeepPerMinute =
    marginalDailyUpkeep / config.time.gameDayDurationMinutes;

  const marginalGrossPerMinute =
    marginalOutputGain * cyclesPerGameMinute * safePrice * satisfaction;
  const marginalNetIncomePerMinute =
    marginalGrossPerMinute - marginalUpkeepPerMinute;

  const upgradePaybackMinutes =
    marginalNetIncomePerMinute > 0
      ? upgradeCost / marginalNetIncomePerMinute
      : Number.POSITIVE_INFINITY;

  // Perbandingan terhadap membangun fasilitas baru (level 0 / BaseOutput dengan BaseCost & penuh upkeep baru)
  const newBuildGrossPerMinute =
    Math.max(0, input.baseOutput) *
    cyclesPerGameMinute *
    safePrice *
    satisfaction;
  const newBuildUpkeepPerMinute =
    baseUpkeep / config.time.gameDayDurationMinutes;
  const newBuildNetPerMinute = newBuildGrossPerMinute - newBuildUpkeepPerMinute;

  const newBuildPaybackMinutes =
    newBuildNetPerMinute > 0
      ? Math.max(0, input.baseCost) / newBuildNetPerMinute
      : Number.POSITIVE_INFINITY;

  let recommendedAction: FacilityROIResult['recommendedAction'] = 'UNPROFITABLE';
  if (
    Number.isFinite(upgradePaybackMinutes) ||
    Number.isFinite(newBuildPaybackMinutes)
  ) {
    recommendedAction =
      upgradePaybackMinutes <= newBuildPaybackMinutes ? 'UPGRADE' : 'BUILD_NEW';
  }

  return {
    targetLevel,
    upgradeCost,
    currentOutput,
    nextOutput,
    marginalOutputGain,
    marginalNetIncomePerMinute,
    upgradePaybackMinutes,
    newBuildPaybackMinutes,
    recommendedAction,
  };
}

// ==========================================
// 3. ELASTISITAS HARGA & SEGMENTASI PENGUNJUNG
// ==========================================

/**
 * Menghitung laju minat kedatangan untuk satu segmen pengunjung:
 * ArrivalRate = BaseDemand * ((FacilityRating / TicketPrice) ^ e)
 */
export function calculateSegmentArrivalRate(
  input: ArrivalRateInput,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): number {
  if (input.facilityRating <= 0) {
    return 0;
  }

  const segment = config.visitorSegments[input.segmentId];
  const effectivePrice = Math.max(
    config.pricing.minTicketPriceFloor,
    input.ticketPrice
  );
  const multiplier = Math.max(0, input.demandMultiplier ?? 1.0);

  const valueToPriceRatio = input.facilityRating / effectivePrice;
  return (
    segment.baseDemand *
    Math.pow(valueToPriceRatio, segment.priceElasticity) *
    multiplier
  );
}

/**
 * Menghitung rincian minat kedatangan seluruh segmen sekaligus beserta total permintaannya.
 */
export function calculateAllSegmentsArrival(
  facilityRating: number,
  ticketPrice: number,
  demandMultiplier = 1.0,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): {
  bySegment: Record<EconomyVisitorSegmentId, number>;
  totalArrivalRate: number;
} {
  const beginner = calculateSegmentArrivalRate(
    {
      segmentId: 'BEGINNER',
      facilityRating,
      ticketPrice,
      demandMultiplier,
    },
    config
  );
  const distanceRunner = calculateSegmentArrivalRate(
    {
      segmentId: 'DISTANCE_RUNNER',
      facilityRating,
      ticketPrice,
      demandMultiplier,
    },
    config
  );
  const calisthenicsAthlete = calculateSegmentArrivalRate(
    {
      segmentId: 'CALISTHENICS_ATHLETE',
      facilityRating,
      ticketPrice,
      demandMultiplier,
    },
    config
  );

  return {
    bySegment: {
      BEGINNER: beginner,
      DISTANCE_RUNNER: distanceRunner,
      CALISTHENICS_ATHLETE: calisthenicsAthlete,
    },
    totalArrivalRate: beginner + distanceRunner + calisthenicsAthlete,
  };
}

// ==========================================
// 4. ARUS KAS BERSIH HARIAN (NET CASH FLOW)
// ==========================================

/**
 * Menghitung NetCashFlow = GrossRevenue - TotalFacilityUpkeep setiap siklus hari
 * (1 hari game = 3 menit real-time).
 */
export function calculateDailyNetCashFlow(
  input: DailyCashFlowInput,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): DailyCashFlowResult {
  const safeGross = Math.max(0, input.grossRevenue);
  const totalFacilityUpkeep = input.facilityUpkeeps.reduce(
    (acc, upkeep) => acc + Math.max(0, upkeep),
    0
  );
  const netCashFlow = safeGross - totalFacilityUpkeep;
  const netCashFlowPerMinute =
    netCashFlow / config.time.gameDayDurationMinutes;

  return {
    grossRevenue: safeGross,
    totalFacilityUpkeep,
    netCashFlow,
    netCashFlowPerMinute,
    isDeficit: netCashFlow < 0,
  };
}

// ==========================================
// 5. OFFLINE PROGRESS CALCULATOR
// ==========================================

/**
 * Menghitung pendapatan bersih dan mutasi stok selama aplikasi ditutup berdasarkan
 * selisih nowMs - lastSavedAtMs, dibatasi maksimal 8 jam offline dengan efisiensi 60%.
 */
export function calculateOfflineProgress(
  input: OfflineProgressInput,
  config: Readonly<EconomyConfig> = ECONOMY_CONFIG
): OfflineProgressResult {
  const rawElapsedMs = Math.max(0, input.nowMs - input.lastSavedAtMs);
  const rawElapsedSec = rawElapsedMs / 1000;

  const cappedElapsedSec = Math.min(
    rawElapsedSec,
    config.offline.maxOfflineSeconds
  );
  const wasCappedAtMaxHours = rawElapsedSec > config.offline.maxOfflineSeconds;

  // Efisiensi operasional offline 60% direpresentasikan pada waktu simulasi efektif
  const effectiveSimulatedSec =
    cappedElapsedSec * config.offline.efficiencyFactor;
  const simulatedGameDays =
    effectiveSimulatedSec / config.time.ticksPerGameDay;

  const serviceGrossRevenue =
    Math.max(0, input.dailyServiceGrossRevenue) * simulatedGameDays;
  const totalUpkeepDeducted =
    Math.max(0, input.dailyTotalUpkeep) * simulatedGameDays;

  let nutritionSalesRevenue = 0;
  const itemSummaries: Record<string, OfflineItemStreamSummary> = {};

  for (const stream of input.itemStreams ?? []) {
    const initialStock = Math.max(0, stream.initialStock);
    const rawProducedUnits =
      Math.max(0, stream.productionPerSec) * effectiveSimulatedSec;
    const totalAvailableSupply = initialStock + rawProducedUnits;

    const demandedUnits =
      Math.max(0, stream.consumptionDemandPerSec) * effectiveSimulatedSec;
    const consumedUnits = Math.min(totalAvailableSupply, demandedUnits);
    const missedDemandUnits = Math.max(0, demandedUnits - totalAvailableSupply);

    const uncappedEndingStock = totalAvailableSupply - consumedUnits;
    const endingStock =
      stream.maxItemStorageCap !== undefined
        ? Math.min(uncappedEndingStock, Math.max(0, stream.maxItemStorageCap))
        : uncappedEndingStock;

    // Jika gudang penuh, produksi efektif yang benar-benar tersimpan disesuaikan
    const effectiveProducedUnits =
      endingStock + consumedUnits - initialStock;
    const salesRevenue = consumedUnits * Math.max(0, stream.unitSellPrice);

    nutritionSalesRevenue += salesRevenue;
    itemSummaries[stream.itemId] = {
      itemId: stream.itemId,
      producedUnits: Math.max(0, effectiveProducedUnits),
      consumedUnits,
      missedDemandUnits,
      endingStock,
      salesRevenue,
    };
  }

  const netCashEarned =
    serviceGrossRevenue + nutritionSalesRevenue - totalUpkeepDeducted;

  return {
    rawElapsedSec,
    cappedElapsedSec,
    wasCappedAtMaxHours,
    effectiveSimulatedSec,
    simulatedGameDays,
    serviceGrossRevenue,
    nutritionSalesRevenue,
    totalUpkeepDeducted,
    netCashEarned,
    itemSummaries,
  };
}
