// Target Path: src/config/nutritionConfig.ts
// Konfigurasi terpusat untuk rantai produksi agrikultur, resep dapur nutrisi,
// kapasitas gudang (StorageCap), dan parameter fisiologis/FSM pengunjung (Fase 3).

import { ItemCategory, ItemId, VisitorSegmentId } from '../types/gameTypes';

export type RawCropItemId = 'BANANA' | 'COCONUT' | 'COFFEE_BEAN' | 'EGG';

export type PreparedNutritionItemId =
  | 'FRESH_COCONUT_WATER'
  | 'LOCAL_BLACK_COFFEE'
  | 'BANANA_OAT_SMOOTHIE'
  | 'RICE_EGG_PACK';

export interface ItemCatalogEntry {
  itemId: ItemId;
  displayName: string;
  category: ItemCategory;
  unitBaseCost: number;
  unitSellPrice: number;
  /** Persentase/poin energi yang dipulihkan saat dikonsumsi pengunjung (0 - 100) */
  energyRestoreAmount: number;
  /** Pengurangan rasa lapar/haus saat dikonsumsi (0 - 100) */
  hungerThirstReduction: number;
  /** Pengali kecepatan jalan/lari pengunjung setelah konsumsi (1.25 = +25% speed) */
  moveSpeedMultiplierBuff: number;
  /** Segmen pengunjung yang memprioritaskan produk ini */
  preferredBySegments: readonly VisitorSegmentId[];
}

export interface AgricultureCropTimerConfig {
  cropItemId: RawCropItemId;
  facilityLabel: string;
  /** Waktu panen dalam detik simulasi */
  harvestDurationSec: number;
  /** Jumlah bahan mentah yang dihasilkan setiap siklus panen */
  harvestYieldQty: number;
}

export interface KitchenRecipeConfig {
  outputItemId: PreparedNutritionItemId;
  displayName: string;
  inputItemId: RawCropItemId;
  inputQuantity: number;
  outputQuantity: number;
  /** Durasi pengolahan di Smoothie & Protein Kitchen (detik) */
  craftDurationSec: number;
}

export interface NutritionAndVisitorAIConfig {
  warehouse: {
    baseStorageCap: number;
    storageGainPerUpgradeLevel: number;
    baseUpgradeCost: number;
  };
  items: Record<ItemId, ItemCatalogEntry>;
  agricultureTimers: Record<RawCropItemId, AgricultureCropTimerConfig>;
  kitchenRecipes: Record<PreparedNutritionItemId, KitchenRecipeConfig>;
  visitorFSM: {
    /** Jika Hunger/Thirst > 60%, pengunjung mencari fasilitas nutrisi terdekat */
    hungerThirstServiceThreshold: number;
    /** Jika Fatigue > 75%, pengunjung mencari fasilitas recovery terdekat */
    fatigueRecoveryThreshold: number;
    defaultBaseMoveSpeedTilesPerSec: number;
    defaultWorkoutDurationSec: number;
    defaultConsumeDurationSec: number;
    defaultRecoveryDurationSec: number;
    maxQueuePatienceSec: number;
    /** Laju perubahan kondisi tubuh per detik selama state WORKOUT */
    workoutFatigueGainPerSec: number;
    workoutHungerThirstGainPerSec: number;
    workoutEnergyDrainPerSec: number;
    /** Pemulihan dasar fatigue di fasilitas RECOVERY sebelum dikali bonus spasial +15% */
    baseRecoveryFatigueReduction: number;
    baseRecoveryEnergyRestore: number;
  };
}

export const NUTRITION_CONFIG: Readonly<NutritionAndVisitorAIConfig> = {
  warehouse: {
    baseStorageCap: 40,
    storageGainPerUpgradeLevel: 25,
    baseUpgradeCost: 160,
  },
  items: {
    // --- Bahan Mentah Agrikultur ---
    BANANA: {
      itemId: 'BANANA',
      displayName: 'Pisang Segar',
      category: 'RAW_MATERIAL',
      unitBaseCost: 3,
      unitSellPrice: 3,
      energyRestoreAmount: 0,
      hungerThirstReduction: 0,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: [],
    },
    COCONUT: {
      itemId: 'COCONUT',
      displayName: 'Kelapa Muda',
      category: 'RAW_MATERIAL',
      unitBaseCost: 4,
      unitSellPrice: 4,
      energyRestoreAmount: 0,
      hungerThirstReduction: 0,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: [],
    },
    COFFEE_BEAN: {
      itemId: 'COFFEE_BEAN',
      displayName: 'Biji Kopi Lembah',
      category: 'RAW_MATERIAL',
      unitBaseCost: 5,
      unitSellPrice: 5,
      energyRestoreAmount: 0,
      hungerThirstReduction: 0,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: [],
    },
    EGG: {
      itemId: 'EGG',
      displayName: 'Telur Ayam Kampung',
      category: 'RAW_MATERIAL',
      unitBaseCost: 4,
      unitSellPrice: 4,
      energyRestoreAmount: 0,
      hungerThirstReduction: 0,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: [],
    },

    // --- Produk Olahan Dapur Nutrisi ---
    FRESH_COCONUT_WATER: {
      itemId: 'FRESH_COCONUT_WATER',
      displayName: 'Air Kelapa Segar',
      category: 'PREPARED_NUTRITION',
      unitBaseCost: 4,
      unitSellPrice: 12, // Tepat 3x harga bahan mentah (1 Kelapa = 4 -> jual 12)
      energyRestoreAmount: 20,
      hungerThirstReduction: 55,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: ['DISTANCE_RUNNER', 'BEGINNER'],
    },
    LOCAL_BLACK_COFFEE: {
      itemId: 'LOCAL_BLACK_COFFEE',
      displayName: 'Kopi Hitam Lokal',
      category: 'PREPARED_NUTRITION',
      unitBaseCost: 10, // 2 Biji Kopi
      unitSellPrice: 22,
      energyRestoreAmount: 25,
      hungerThirstReduction: 35,
      moveSpeedMultiplierBuff: 1.25, // +25% kecepatan jalan/lari pengunjung
      preferredBySegments: ['DISTANCE_RUNNER', 'CALISTHENICS_ATHLETE'],
    },
    BANANA_OAT_SMOOTHIE: {
      itemId: 'BANANA_OAT_SMOOTHIE',
      displayName: 'Banana Oat Smoothie',
      category: 'PREPARED_NUTRITION',
      unitBaseCost: 6, // 2 Pisang
      unitSellPrice: 18,
      energyRestoreAmount: 40, // Memulihkan 40% energi
      hungerThirstReduction: 50,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: ['BEGINNER', 'DISTANCE_RUNNER'],
    },
    RICE_EGG_PACK: {
      itemId: 'RICE_EGG_PACK',
      displayName: 'Paket Nasi & Telur',
      category: 'PREPARED_NUTRITION',
      unitBaseCost: 8, // 2 Telur
      unitSellPrice: 26,
      energyRestoreAmount: 70, // Memulihkan 70% energi, favorit atlet kalistenik
      hungerThirstReduction: 65,
      moveSpeedMultiplierBuff: 1.0,
      preferredBySegments: ['CALISTHENICS_ATHLETE'],
    },
  },
  agricultureTimers: {
    BANANA: {
      cropItemId: 'BANANA',
      facilityLabel: 'Kebun Pisang',
      harvestDurationSec: 30,
      harvestYieldQty: 2,
    },
    COCONUT: {
      cropItemId: 'COCONUT',
      facilityLabel: 'Pohon Kelapa',
      harvestDurationSec: 45,
      harvestYieldQty: 2,
    },
    COFFEE_BEAN: {
      cropItemId: 'COFFEE_BEAN',
      facilityLabel: 'Kebun Kopi',
      harvestDurationSec: 60,
      harvestYieldQty: 2,
    },
    EGG: {
      cropItemId: 'EGG',
      facilityLabel: 'Kandang Ayam',
      harvestDurationSec: 50,
      harvestYieldQty: 3,
    },
  },
  kitchenRecipes: {
    FRESH_COCONUT_WATER: {
      outputItemId: 'FRESH_COCONUT_WATER',
      displayName: 'Air Kelapa Segar',
      inputItemId: 'COCONUT',
      inputQuantity: 1,
      outputQuantity: 1,
      craftDurationSec: 8,
    },
    LOCAL_BLACK_COFFEE: {
      outputItemId: 'LOCAL_BLACK_COFFEE',
      displayName: 'Kopi Hitam Lokal',
      inputItemId: 'COFFEE_BEAN',
      inputQuantity: 2,
      outputQuantity: 1,
      craftDurationSec: 10,
    },
    BANANA_OAT_SMOOTHIE: {
      outputItemId: 'BANANA_OAT_SMOOTHIE',
      displayName: 'Banana Oat Smoothie',
      inputItemId: 'BANANA',
      inputQuantity: 2,
      outputQuantity: 1,
      craftDurationSec: 10,
    },
    RICE_EGG_PACK: {
      outputItemId: 'RICE_EGG_PACK',
      displayName: 'Paket Nasi & Telur',
      inputItemId: 'EGG',
      inputQuantity: 2,
      outputQuantity: 1,
      craftDurationSec: 12,
    },
  },
  visitorFSM: {
    hungerThirstServiceThreshold: 60,
    fatigueRecoveryThreshold: 75,
    defaultBaseMoveSpeedTilesPerSec: 1.5,
    defaultWorkoutDurationSec: 20,
    defaultConsumeDurationSec: 6,
    defaultRecoveryDurationSec: 10,
    maxQueuePatienceSec: 12,
    workoutFatigueGainPerSec: 3.0,
    workoutHungerThirstGainPerSec: 2.6,
    workoutEnergyDrainPerSec: 2.2,
    baseRecoveryFatigueReduction: 50,
    baseRecoveryEnergyRestore: 25,
  },
} as const;
