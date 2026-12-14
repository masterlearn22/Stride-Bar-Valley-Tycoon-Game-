// Target Path: src/engine/productionSystem.ts
// Sistem rantai pasok agrikultur (panen bahan mentah berbasis timer), pengolahan dapur nutrisi,
// manajemen kapasitas gudang (StorageCap & upgrade), serta transaksi pembelian produk oleh pengunjung.

import {
  NUTRITION_CONFIG,
  NutritionAndVisitorAIConfig,
  PreparedNutritionItemId,
  RawCropItemId,
} from '../config/nutritionConfig';
import { calculateUpgradeCost } from './economyEngine';
import {
  FacilityInstance,
  InventoryItem,
  ItemId,
  VisitorSegmentId,
  WarehouseState,
} from '../types/gameTypes';

const ALL_ITEM_IDS: readonly ItemId[] = [
  'BANANA',
  'COCONUT',
  'COFFEE_BEAN',
  'EGG',
  'FRESH_COCONUT_WATER',
  'LOCAL_BLACK_COFFEE',
  'BANANA_OAT_SMOOTHIE',
  'RICE_EGG_PACK',
];

const PREPARED_RECIPES_LIST: readonly PreparedNutritionItemId[] = [
  'RICE_EGG_PACK',
  'LOCAL_BLACK_COFFEE',
  'BANANA_OAT_SMOOTHIE',
  'FRESH_COCONUT_WATER',
];

export interface NutritionPurchaseResult {
  purchased: boolean;
  itemId: PreparedNutritionItemId | null;
  pricePaid: number;
  energyRestored: number;
  hungerThirstReduced: number;
  moveSpeedMultiplierBuff: number;
  warehouse: WarehouseState;
}

// ==========================================
// 1. INISIALISASI & UPGRADE GUDANG (StorageCap)
// ==========================================

function recalculateTotalStored(items: Record<ItemId, InventoryItem>): number {
  return ALL_ITEM_IDS.reduce((sum, id) => sum + items[id].quantity, 0);
}

function cloneWarehouse(warehouse: WarehouseState): WarehouseState {
  const clonedItems = {} as Record<ItemId, InventoryItem>;
  for (const id of ALL_ITEM_IDS) {
    clonedItems[id] = { ...warehouse.items[id] };
  }
  return {
    ...warehouse,
    items: clonedItems,
    totalStoredUnits: recalculateTotalStored(clonedItems),
  };
}

/**
 * Menginisialisasi gudang awal lengkap dengan seluruh slot item bahan mentah & nutrisi olahan.
 */
export function createInitialWarehouse(
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): WarehouseState {
  const items = {} as Record<ItemId, InventoryItem>;

  for (const id of ALL_ITEM_IDS) {
    const meta = config.items[id];
    items[id] = {
      itemId: id,
      category: meta.category,
      quantity: 0,
      reservedQuantity: 0,
      unitBaseCost: meta.unitBaseCost,
      unitSellPrice: meta.unitSellPrice,
      totalProducedToday: 0,
      stockoutMissedSalesToday: 0,
    };
  }

  return {
    level: 1,
    storageCap: config.warehouse.baseStorageCap,
    totalStoredUnits: 0,
    items,
  };
}

/**
 * Menghitung biaya upgrade gudang ke level berikutnya menggunakan rumus eksponensial Fase 1.
 */
export function getWarehouseUpgradeCost(
  currentWarehouseLevel: number,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): number {
  return calculateUpgradeCost(
    config.warehouse.baseUpgradeCost,
    currentWarehouseLevel
  );
}

/**
 * Meng-upgrade kapasitas maksimum gudang (StorageCap) apabila saldo kas mencukupi.
 */
export function upgradeWarehouseStorage(
  warehouse: WarehouseState,
  currentCash: number,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): {
  success: boolean;
  upgradeCost: number;
  remainingCash: number;
  warehouse: WarehouseState;
} {
  const upgradeCost = getWarehouseUpgradeCost(warehouse.level, config);
  if (currentCash < upgradeCost) {
    return {
      success: false,
      upgradeCost,
      remainingCash: currentCash,
      warehouse: cloneWarehouse(warehouse),
    };
  }

  const nextWarehouse = cloneWarehouse(warehouse);
  nextWarehouse.level += 1;
  nextWarehouse.storageCap =
    config.warehouse.baseStorageCap +
    (nextWarehouse.level - 1) * config.warehouse.storageGainPerUpgradeLevel;

  return {
    success: true,
    upgradeCost,
    remainingCash: currentCash - upgradeCost,
    warehouse: nextWarehouse,
  };
}

// ==========================================
// 2. PRODUKSI BAHAN MENTAH ZONA AGRIKULTUR
// ==========================================

function isRawCropId(itemId: ItemId | null): itemId is RawCropItemId {
  return (
    itemId === 'BANANA' ||
    itemId === 'COCONUT' ||
    itemId === 'COFFEE_BEAN' ||
    itemId === 'EGG'
  );
}

function isPreparedNutritionId(
  itemId: ItemId | null
): itemId is PreparedNutritionItemId {
  return (
    itemId === 'FRESH_COCONUT_WATER' ||
    itemId === 'LOCAL_BLACK_COFFEE' ||
    itemId === 'BANANA_OAT_SMOOTHIE' ||
    itemId === 'RICE_EGG_PACK'
  );
}

/**
 * Menjalankan timer panen untuk satu fasilitas AGRICULTURE selama dtSec detik:
 * - Kebun Pisang: 30s -> 2 Pisang
 * - Pohon Kelapa: 45s -> 2 Kelapa
 * - Kebun Kopi: 60s -> 2 Biji Kopi
 * - Kandang Ayam: 50s -> 3 Telur
 * Menghormati batas StorageCap gudang: jika gudang penuh, panen tertahan di 100% tanpa membuang hasil.
 */
export function tickAgricultureProduction(
  facility: FacilityInstance,
  warehouse: WarehouseState,
  dtSec: number,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): {
  facility: FacilityInstance;
  warehouse: WarehouseState;
  harvestedQty: number;
} {
  if (
    facility.zone !== 'AGRICULTURE' ||
    !isRawCropId(facility.activeRecipeOrCropId)
  ) {
    return {
      facility: { ...facility },
      warehouse: cloneWarehouse(warehouse),
      harvestedQty: 0,
    };
  }

  const cropConfig = config.agricultureTimers[facility.activeRecipeOrCropId];
  const levelSpeedMult = 1 + Math.min(0.6, 0.2 * Math.max(0, facility.level - 1));
  const bonusYield = Math.min(2, Math.max(0, facility.level - 1));
  const effectiveYieldQty = cropConfig.harvestYieldQty + bonusYield;

  const nextFacility: FacilityInstance = {
    ...facility,
    productionProgressSec:
      facility.productionProgressSec + Math.max(0, dtSec) * levelSpeedMult,
  };
  const nextWarehouse = cloneWarehouse(warehouse);
  let harvestedQty = 0;

  while (nextFacility.productionProgressSec >= cropConfig.harvestDurationSec) {
    const freeSpace = Math.max(
      0,
      nextWarehouse.storageCap - nextWarehouse.totalStoredUnits
    );

    if (freeSpace === 0) {
      nextFacility.productionProgressSec = cropConfig.harvestDurationSec;
      break;
    }

    const actualStored = Math.min(effectiveYieldQty, freeSpace);
    const targetItem = nextWarehouse.items[cropConfig.cropItemId];
    targetItem.quantity += actualStored;
    targetItem.totalProducedToday += actualStored;
    nextWarehouse.totalStoredUnits += actualStored;
    harvestedQty += actualStored;

    nextFacility.productionProgressSec -= cropConfig.harvestDurationSec;
  }

  return {
    facility: nextFacility,
    warehouse: nextWarehouse,
    harvestedQty,
  };
}

// ==========================================
// 3. PENGOLAHAN DAPUR NUTRISI (KITCHEN)
// ==========================================

function selectRunnableKitchenRecipe(
  preferredId: ItemId | null,
  warehouse: WarehouseState,
  config: Readonly<NutritionAndVisitorAIConfig>
): PreparedNutritionItemId | null {
  if (isPreparedNutritionId(preferredId)) {
    const recipe = config.kitchenRecipes[preferredId];
    const availableRaw = warehouse.items[recipe.inputItemId].quantity;
    const netDelta = recipe.outputQuantity - recipe.inputQuantity;
    if (
      availableRaw >= recipe.inputQuantity &&
      warehouse.totalStoredUnits + netDelta <= warehouse.storageCap
    ) {
      return preferredId;
    }
  }

  // Auto-craft fallback: olah produk dengan stok siap saji terendah yang bahan mentahnya tersedia
  const candidates = PREPARED_RECIPES_LIST.filter((recipeId) => {
    const recipe = config.kitchenRecipes[recipeId];
    const availableRaw = warehouse.items[recipe.inputItemId].quantity;
    const netDelta = recipe.outputQuantity - recipe.inputQuantity;
    return (
      availableRaw >= recipe.inputQuantity &&
      warehouse.totalStoredUnits + netDelta <= warehouse.storageCap
    );
  });

  if (candidates.length === 0) return null;

  candidates.sort(
    (a, b) => warehouse.items[a].quantity - warehouse.items[b].quantity
  );
  return candidates[0];
}

/**
 * Menjalankan siklus pengolahan bahan mentah menjadi menu nutrisi bernilai jual tinggi
 * pada fasilitas zona NUTRITION (Smoothie & Protein Kitchen).
 */
export function tickKitchenProduction(
  facility: FacilityInstance,
  warehouse: WarehouseState,
  dtSec: number,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): {
  facility: FacilityInstance;
  warehouse: WarehouseState;
  craftedItemId: PreparedNutritionItemId | null;
  craftedQty: number;
} {
  if (facility.zone !== 'NUTRITION') {
    return {
      facility: { ...facility },
      warehouse: cloneWarehouse(warehouse),
      craftedItemId: null,
      craftedQty: 0,
    };
  }

  const nextWarehouse = cloneWarehouse(warehouse);
  const nextFacility: FacilityInstance = { ...facility };

  const runnableRecipeId = selectRunnableKitchenRecipe(
    nextFacility.activeRecipeOrCropId,
    nextWarehouse,
    config
  );

  if (!runnableRecipeId) {
    return {
      facility: nextFacility,
      warehouse: nextWarehouse,
      craftedItemId: null,
      craftedQty: 0,
    };
  }

  if (nextFacility.activeRecipeOrCropId !== runnableRecipeId) {
    nextFacility.activeRecipeOrCropId = runnableRecipeId;
    nextFacility.productionProgressSec = 0;
  }

  const recipe = config.kitchenRecipes[runnableRecipeId];
  const kitchenSpeedMult =
    1 + Math.min(0.6, 0.2 * Math.max(0, facility.level - 1));
  nextFacility.productionProgressSec += Math.max(0, dtSec) * kitchenSpeedMult;

  let craftedQty = 0;
  while (nextFacility.productionProgressSec >= recipe.craftDurationSec) {
    const rawSlot = nextWarehouse.items[recipe.inputItemId];
    const outSlot = nextWarehouse.items[recipe.outputItemId];
    const netStorageChange = recipe.outputQuantity - recipe.inputQuantity;

    if (
      rawSlot.quantity < recipe.inputQuantity ||
      nextWarehouse.totalStoredUnits + netStorageChange >
        nextWarehouse.storageCap
    ) {
      nextFacility.productionProgressSec = 0;
      break;
    }

    rawSlot.quantity -= recipe.inputQuantity;
    outSlot.quantity += recipe.outputQuantity;
    outSlot.totalProducedToday += recipe.outputQuantity;
    nextWarehouse.totalStoredUnits += netStorageChange;

    craftedQty += recipe.outputQuantity;
    nextFacility.productionProgressSec -= recipe.craftDurationSec;
  }

  return {
    facility: nextFacility,
    warehouse: nextWarehouse,
    craftedItemId: craftedQty > 0 ? runnableRecipeId : null,
    craftedQty,
  };
}

/**
 * Menjalankan satu tick penuh untuk seluruh fasilitas AGRICULTURE dan NUTRITION di peta.
 */
export function tickAllProductionFacilities(
  facilities: Record<string, FacilityInstance>,
  warehouse: WarehouseState,
  dtSec: number,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): {
  facilities: Record<string, FacilityInstance>;
  warehouse: WarehouseState;
} {
  let currentWarehouse = cloneWarehouse(warehouse);
  const nextFacilities: Record<string, FacilityInstance> = {};

  for (const [id, fac] of Object.entries(facilities)) {
    if (fac.zone === 'AGRICULTURE') {
      const res = tickAgricultureProduction(
        fac,
        currentWarehouse,
        dtSec,
        config
      );
      nextFacilities[id] = res.facility;
      currentWarehouse = res.warehouse;
    } else {
      nextFacilities[id] = { ...fac };
    }
  }

  for (const [id, fac] of Object.entries(nextFacilities)) {
    if (fac.zone === 'NUTRITION') {
      const res = tickKitchenProduction(fac, currentWarehouse, dtSec, config);
      nextFacilities[id] = res.facility;
      currentWarehouse = res.warehouse;
    }
  }

  return {
    facilities: nextFacilities,
    warehouse: currentWarehouse,
  };
}

// ==========================================
// 4. PEMBELIAN & KONSUMSI MENU OLEH PENGUNJUNG
// ==========================================

/**
 * Memproses pembelian 1 porsi produk olahan nutrisi oleh pengunjung berdasarkan preferensi segmen
 * (misal Paket Nasi & Telur untuk CalisthenicsAthlete) dan anggaran. Mencatat missed sales bila stok habis.
 */
export function purchaseNutritionForVisitor(
  warehouse: WarehouseState,
  segment: VisitorSegmentId,
  visitorBudget: number,
  preferredOverrideId?: PreparedNutritionItemId,
  config: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): NutritionPurchaseResult {
  const nextWarehouse = cloneWarehouse(warehouse);

  const orderedMenu = [...PREPARED_RECIPES_LIST].sort((a, b) => {
    if (preferredOverrideId) {
      if (a === preferredOverrideId) return -1;
      if (b === preferredOverrideId) return 1;
    }
    const aPref = config.items[a].preferredBySegments.includes(segment) ? 1 : 0;
    const bPref = config.items[b].preferredBySegments.includes(segment) ? 1 : 0;
    if (bPref !== aPref) return bPref - aPref;
    return (
      config.items[b].energyRestoreAmount - config.items[a].energyRestoreAmount
    );
  });

  for (const itemId of orderedMenu) {
    const meta = config.items[itemId];
    const slot = nextWarehouse.items[itemId];
    if (visitorBudget >= meta.unitSellPrice && slot.quantity >= 1) {
      slot.quantity -= 1;
      nextWarehouse.totalStoredUnits -= 1;

      return {
        purchased: true,
        itemId,
        pricePaid: meta.unitSellPrice,
        energyRestored: meta.energyRestoreAmount,
        hungerThirstReduced: meta.hungerThirstReduction,
        moveSpeedMultiplierBuff: meta.moveSpeedMultiplierBuff,
        warehouse: nextWarehouse,
      };
    }
  }

  const favoriteAffordable = orderedMenu.find(
    (id) => visitorBudget >= config.items[id].unitSellPrice
  );
  if (
    favoriteAffordable &&
    nextWarehouse.items[favoriteAffordable].quantity === 0
  ) {
    nextWarehouse.items[favoriteAffordable].stockoutMissedSalesToday += 1;
  }

  return {
    purchased: false,
    itemId: null,
    pricePaid: 0,
    energyRestored: 0,
    hungerThirstReduced: 0,
    moveSpeedMultiplierBuff: 1.0,
    warehouse: nextWarehouse,
  };
}
