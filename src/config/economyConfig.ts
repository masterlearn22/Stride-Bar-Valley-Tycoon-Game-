// Target Path: src/config/economyConfig.ts
// Konfigurasi terpusat untuk seluruh konstanta matematika ekonomi, kurva upgrade,
// elastisitas segmen pengunjung, dan batasan offline progress (100% bebas logika UI).

export type EconomyVisitorSegmentId =
  | 'BEGINNER'
  | 'DISTANCE_RUNNER'
  | 'CALISTHENICS_ATHLETE';

export type EconomyZoneTag =
  | 'CARDIO'
  | 'STRENGTH'
  | 'AGRICULTURE'
  | 'NUTRITION'
  | 'RECOVERY'
  | 'DECORATION';

export interface VisitorSegmentConfig {
  id: EconomyVisitorSegmentId;
  displayName: string;
  /** Elastisitas harga (e) pada rumus ArrivalRate = BaseDemand * ((Rating / Price) ^ e) */
  priceElasticity: number;
  /** Permintaan dasar per siklus evaluasi kedatangan saat rasio Rating / Price = 1 */
  baseDemand: number;
  /** Stamina awal (0 - 100); Beginner lebih cepat mengalami fatigue */
  initialStamina: number;
  /** Laju peningkatan haus/lapar per sesi latihan */
  hydrationHungerMultiplier: number;
  /** Bobot preferensi terhadap menu berprotein tinggi (misal Paket Nasi & Telur) */
  proteinPreferenceWeight: number;
  /** Anggaran rata-rata yang dibawa dalam satu kali kunjungan */
  defaultBudget: number;
  /** Zona olahraga utama yang dicari saat pertama masuk ke lembah */
  primaryWorkoutZone: 'CARDIO' | 'STRENGTH';
}

export interface EconomyConfig {
  time: {
    /** 1 tick = 1 detik waktu simulasi */
    tickDurationSec: number;
    /** Jumlah detik dalam 1 menit waktu game */
    secondsPerGameMinute: number;
    /** 1 hari game = 3 menit real-time (180 detik/tick) */
    gameDayDurationMinutes: number;
    /** Total tick dalam 1 siklus hari penuh (3 * 60 = 180 tick) */
    ticksPerGameDay: number;
  };
  congestion: {
    /** Penalti kepuasan per pengunjung berlebih saat Demand > K (-5% = 0.05) */
    satisfactionPenaltyPerExcessVisitor: number;
    /** Perlambatan durasi penggunaan fasilitas saat terjadi antrean (+10% = 0.10) */
    durationSlowdownPct: number;
    /** Batas bawah pengali kepuasan agar pendapatan tidak bernilai negatif */
    minSatisfactionMultiplier: number;
    /** Batas atas pengali kepuasan (termasuk bonus estetika/pelayanan prima) */
    maxSatisfactionMultiplier: number;
  };
  upgrade: {
    /** Basis eksponensial biaya upgrade: Cost(n) = BaseCost * (1.18 ^ n) */
    costGrowthBase: number;
    /** Koefisien pertumbuhan linear kapasitas/output: Output(n) = BaseOutput * (1 + 0.15 * n) */
    outputLinearGrowthRate: number;
    /** Kenaikan biaya perawatan harian per level upgrade (0 = tetap sesuai BaseUpkeep) */
    upkeepGrowthRatePerLevel: number;
  };
  pricing: {
    /** Pengaman harga minimum pada rumus elastisitas agar tidak terjadi pembagian dengan nol */
    minTicketPriceFloor: number;
  };
  offline: {
    /** Batas maksimum akumulasi waktu saat aplikasi ditutup (8 jam) */
    maxOfflineHours: number;
    /** Batas maksimum akumulasi waktu dalam detik (8 * 3600 = 28.800 detik) */
    maxOfflineSeconds: number;
    /** Efisiensi operasional selama mode offline (60% = 0.60) */
    efficiencyFactor: number;
  };
  visitorSegments: Record<EconomyVisitorSegmentId, VisitorSegmentConfig>;
}

export const ECONOMY_CONFIG: Readonly<EconomyConfig> = {
  time: {
    tickDurationSec: 1,
    secondsPerGameMinute: 60,
    gameDayDurationMinutes: 3,
    ticksPerGameDay: 180,
  },
  congestion: {
    satisfactionPenaltyPerExcessVisitor: 0.05,
    durationSlowdownPct: 0.10,
    minSatisfactionMultiplier: 0.0,
    maxSatisfactionMultiplier: 1.5,
  },
  upgrade: {
    costGrowthBase: 1.18,
    outputLinearGrowthRate: 0.15,
    upkeepGrowthRatePerLevel: 0.0,
  },
  pricing: {
    minTicketPriceFloor: 0.5,
  },
  offline: {
    maxOfflineHours: 8,
    maxOfflineSeconds: 8 * 60 * 60, // 28.800 detik
    efficiencyFactor: 0.60,
  },
  visitorSegments: {
    BEGINNER: {
      id: 'BEGINNER',
      displayName: 'Beginner',
      priceElasticity: 1.6,
      baseDemand: 12,
      initialStamina: 45,
      hydrationHungerMultiplier: 1.0,
      proteinPreferenceWeight: 0.8,
      defaultBudget: 35,
      primaryWorkoutZone: 'CARDIO',
    },
    DISTANCE_RUNNER: {
      id: 'DISTANCE_RUNNER',
      displayName: 'Distance Runner',
      priceElasticity: 0.9,
      baseDemand: 7,
      initialStamina: 85,
      hydrationHungerMultiplier: 1.45,
      proteinPreferenceWeight: 1.0,
      defaultBudget: 65,
      primaryWorkoutZone: 'CARDIO',
    },
    CALISTHENICS_ATHLETE: {
      id: 'CALISTHENICS_ATHLETE',
      displayName: 'Calisthenics Athlete',
      priceElasticity: 0.8,
      baseDemand: 6,
      initialStamina: 80,
      hydrationHungerMultiplier: 1.15,
      proteinPreferenceWeight: 1.6,
      defaultBudget: 75,
      primaryWorkoutZone: 'STRENGTH',
    },
  },
} as const;
