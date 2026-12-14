// Target Path: src/storage/offlineCalculator.ts
// Menghubungkan GameState yang baru dimuat dari penyimpanan lokal ke fungsi murni
// calculateOfflineProgress (maksimum 8 jam offline dengan efisiensi 60%).

import { NUTRITION_CONFIG } from '../config/nutritionConfig';
import {
  calculateOfflineProgress,
  OfflineItemStreamInput,
  OfflineProgressResult,
} from '../engine/economyEngine';
import { GameState, ItemId } from '../types/gameTypes';

export function applyOfflineProgressToLoadedState(
  loadedState: GameState,
  nowMs: number = Date.now()
): {
  state: GameState;
  offlineReport: OfflineProgressResult | null;
} {
  const elapsedSec = (nowMs - loadedState.lastSavedAt) / 1000;
  if (elapsedSec < 15) {
    return { state: loadedState, offlineReport: null };
  }

  let estimatedDailyServiceGross = 0;
  let dailyTotalUpkeep = 0;
  const rawProdPerSec: Record<string, number> = {
    BANANA: 0,
    COCONUT: 0,
    COFFEE_BEAN: 0,
    EGG: 0,
  };

  for (const fac of Object.values(loadedState.facilities)) {
    dailyTotalUpkeep += fac.dailyUpkeep;
    if (
      fac.zone === 'CARDIO' ||
      fac.zone === 'STRENGTH' ||
      fac.zone === 'RECOVERY'
    ) {
      estimatedDailyServiceGross += fac.maxCapacity * fac.ticketPrice * 2.1;
    } else if (fac.zone === 'AGRICULTURE' && fac.activeRecipeOrCropId) {
      const cropId = fac.activeRecipeOrCropId;
      if (cropId in NUTRITION_CONFIG.agricultureTimers) {
        const cfg =
          NUTRITION_CONFIG.agricultureTimers[
            cropId as keyof typeof NUTRITION_CONFIG.agricultureTimers
          ];
        rawProdPerSec[cropId] =
          (rawProdPerSec[cropId] ?? 0) +
          cfg.harvestYieldQty / cfg.harvestDurationSec;
      }
    }
  }

  const kitchenCount = Object.values(loadedState.facilities).filter(
    (f) => f.zone === 'NUTRITION'
  ).length;

  const perItemCap = Math.max(
    10,
    Math.floor(loadedState.warehouse.storageCap / 4)
  );

  const streams: OfflineItemStreamInput[] = [
    {
      itemId: 'BANANA',
      initialStock: loadedState.warehouse.items.BANANA.quantity,
      productionPerSec: rawProdPerSec.BANANA,
      consumptionDemandPerSec: 0,
      unitSellPrice: 0,
      maxItemStorageCap: perItemCap,
    },
    {
      itemId: 'COCONUT',
      initialStock: loadedState.warehouse.items.COCONUT.quantity,
      productionPerSec: rawProdPerSec.COCONUT,
      consumptionDemandPerSec: 0,
      unitSellPrice: 0,
      maxItemStorageCap: perItemCap,
    },
    {
      itemId: 'FRESH_COCONUT_WATER',
      initialStock: loadedState.warehouse.items.FRESH_COCONUT_WATER.quantity,
      productionPerSec: kitchenCount > 0 ? rawProdPerSec.COCONUT * 0.5 : 0,
      consumptionDemandPerSec: kitchenCount > 0 ? 0.025 : 0,
      unitSellPrice: NUTRITION_CONFIG.items.FRESH_COCONUT_WATER.unitSellPrice,
      maxItemStorageCap: perItemCap,
    },
    {
      itemId: 'BANANA_OAT_SMOOTHIE',
      initialStock: loadedState.warehouse.items.BANANA_OAT_SMOOTHIE.quantity,
      productionPerSec: kitchenCount > 0 ? rawProdPerSec.BANANA * 0.35 : 0,
      consumptionDemandPerSec: kitchenCount > 0 ? 0.02 : 0,
      unitSellPrice: NUTRITION_CONFIG.items.BANANA_OAT_SMOOTHIE.unitSellPrice,
      maxItemStorageCap: perItemCap,
    },
  ];

  const report = calculateOfflineProgress({
    lastSavedAtMs: loadedState.lastSavedAt,
    nowMs,
    dailyServiceGrossRevenue: estimatedDailyServiceGross,
    dailyTotalUpkeep,
    itemStreams: streams,
  });

  const nextItems = { ...loadedState.warehouse.items };
  for (const [id, summary] of Object.entries(report.itemSummaries)) {
    const key = id as ItemId;
    if (nextItems[key]) {
      nextItems[key] = {
        ...nextItems[key],
        quantity: Math.max(0, Math.floor(summary.endingStock)),
      };
    }
  }

  const totalStoredUnits = Object.values(nextItems).reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  return {
    offlineReport: report,
    state: {
      ...loadedState,
      lastSavedAt: nowMs,
      cash: Math.max(0, loadedState.cash + Math.round(report.netCashEarned)),
      warehouse: {
        ...loadedState.warehouse,
        totalStoredUnits: Math.min(
          loadedState.warehouse.storageCap,
          totalStoredUnits
        ),
        items: nextItems,
      },
    },
  };
}
