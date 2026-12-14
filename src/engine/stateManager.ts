// Target Path: src/engine/stateManager.ts
// Inisialisasi dunia awal Stride & Bar Valley beserta fungsi aksi pemain murni
// (membangun fasilitas, menambah jalan setapak, upgrade level, ubah harga tiket, dan bongkar bangunan).

import { FacilityFootprintPreset, GRID_CONFIG } from '../config/gridConfig';
import {
  calculateDiscreteSlotCapacity,
  calculateUpgradeCost,
} from './economyEngine';
import {
  createInitialValleyGrid,
  getFootprintTiles,
  isWithinGridBounds,
  placeFacilityOnGrid,
  placePathTile,
  recalculateAllSpatialSynergies,
} from './gridSystem';
import { findPathOnWalkway } from './pathfinding';
import { createInitialWarehouse } from './productionSystem';
import { createEmptyDailyLedger } from './simulationLoop';
import { spawnVisitorAgent } from './visitorAI';
import {
  FacilityInstance,
  GameState,
  GridCoord,
  ItemId,
} from '../types/gameTypes';

let facilitySeq = 100;

export function computeGlobalAestheticScore(
  facilities: Record<string, FacilityInstance>
): number {
  let decorCount = 0;
  let penaltyCount = 0;

  for (const fac of Object.values(facilities)) {
    if (fac.zone === 'DECORATION') decorCount += 1;
    if (
      fac.spatialSynergy.aestheticPenaltyPct < 0 &&
      (fac.zone === 'NUTRITION' || fac.zone === 'RECOVERY')
    ) {
      penaltyCount += 1;
    }
  }

  return Math.min(100, Math.max(15, 64 + decorCount * 4 - penaltyCount * 10));
}

/**
 * Membuat GameState awal yang langsung hidup (dilengkapi lintasan lari, pull-up bar,
 * kebun pisang & kelapa, dapur smoothie bersinergi +30%, dan bangku tepi sungai +15%).
 */
export function createInitialGameState(): GameState {
  let grid = createInitialValleyGrid(GRID_CONFIG);
  // Tambahkan 1 tile sambungan jalan ke tepi sungai utara agar Recovery Bench tepi sungai terhubung A*
  grid = placePathTile(grid, { col: 11, row: 2 }, GRID_CONFIG).grid;

  let facilities: Record<string, FacilityInstance> = {};

  const placeStarter = (
    id: string,
    presetKey: string,
    origin: GridCoord
  ): void => {
    const preset = GRID_CONFIG.sampleFacilities[presetKey];
    if (!preset) return;
    const res = placeFacilityOnGrid(
      grid,
      facilities,
      {
        id,
        definitionId: preset.definitionId,
        zone: preset.zone,
        origin,
        footprint: preset.footprint,
        maxCapacity: preset.baseCapacity,
        ticketPrice: preset.baseTicketPrice,
        dailyUpkeep: preset.dailyUpkeep,
        rating: preset.baseRating,
      },
      GRID_CONFIG
    );
    if (res.validation.isValid && res.placedFacility) {
      grid = res.grid;
      facilities = res.facilities;
      if (preset.defaultCropId) {
        facilities[id] = {
          ...facilities[id],
          activeRecipeOrCropId: preset.defaultCropId,
        };
      }
    }
  };

  placeStarter('starter-track', 'DIRT_TRACK', { col: 6, row: 10 });
  placeStarter('starter-pullup', 'PULL_UP_BAR', { col: 10, row: 15 });
  placeStarter('starter-kitchen', 'SMOOTHIE_KITCHEN', { col: 12, row: 14 });
  placeStarter('starter-banana', 'BANANA_COMPOST_FARM', { col: 4, row: 13 });
  placeStarter('starter-coconut', 'COCONUT_GROVE', { col: 17, row: 13 });
  placeStarter('starter-bench', 'RECOVERY_BENCH', { col: 10, row: 2 });
  placeStarter('starter-tree-1', 'SHADE_TREE_PARK', { col: 12, row: 3 });

  const warehouse = createInitialWarehouse();
  warehouse.items.BANANA.quantity = 4;
  warehouse.items.COCONUT.quantity = 3;
  warehouse.items.FRESH_COCONUT_WATER.quantity = 3;
  warehouse.items.BANANA_OAT_SMOOTHIE.quantity = 2;
  warehouse.totalStoredUnits = 12;

  const entryGate = GRID_CONFIG.initialLayout.entryGate;
  const exitGate = GRID_CONFIG.initialLayout.exitGate;

  const initialVisitors: GameState['visitors'] = {};
  for (const [idx, seg] of (
    ['BEGINNER', 'DISTANCE_RUNNER', 'CALISTHENICS_ATHLETE'] as const
  ).entries()) {
    const spawned = spawnVisitorAgent({
      id: `starter-vis-${idx + 1}`,
      segment: seg,
      entryGateTile: entryGate,
      grid,
      facilities,
    });
    if (spawned) {
      initialVisitors[spawned.id] = spawned;
    }
  }

  return {
    schemaVersion: 1,
    lastSavedAt: Date.now(),
    tickCount: 0,
    dayNumber: 1,
    dayTickElapsed: 20,
    simSpeed: 1,
    cash: 850,
    rollingNetCashPerMin: 16.5,
    reputationScore: 65,
    globalAestheticScore: computeGlobalAestheticScore(facilities),
    gridWidth: GRID_CONFIG.dimensions.width,
    gridHeight: GRID_CONFIG.dimensions.height,
    entryGateTile: { ...entryGate },
    exitGateTile: { ...exitGate },
    grid,
    facilities,
    visitors: initialVisitors,
    warehouse,
    weekendEventReady: false,
    activeEvent: null,
    currentDayLedger: createEmptyDailyLedger(1),
    ledgerHistory: [],
  };
}

export function buildNewFacilityAction(
  state: GameState,
  preset: FacilityFootprintPreset,
  origin: GridCoord
): { success: boolean; message: string; state: GameState; newFacilityId: string | null } {
  if (state.cash < preset.baseCost) {
    return {
      success: false,
      message: `Kas tidak cukup (butuh ${preset.baseCost} koin).`,
      state,
      newFacilityId: null,
    };
  }

  facilitySeq += 1;
  const newId = `fac-${Date.now()}-${facilitySeq}`;

  const res = placeFacilityOnGrid(
    state.grid,
    state.facilities,
    {
      id: newId,
      definitionId: preset.definitionId,
      zone: preset.zone,
      origin,
      footprint: preset.footprint,
      maxCapacity: preset.baseCapacity,
      ticketPrice: preset.baseTicketPrice,
      dailyUpkeep: preset.dailyUpkeep,
      rating: preset.baseRating,
    },
    GRID_CONFIG
  );

  if (!res.validation.isValid || !res.placedFacility) {
    return {
      success: false,
      message: `Lokasi tidak valid (${res.validation.rejectionReason ?? 'cek akses jalan'}).`,
      state,
      newFacilityId: null,
    };
  }

  const updatedFacilities = { ...res.facilities };
  if (preset.defaultCropId) {
    updatedFacilities[newId] = {
      ...updatedFacilities[newId],
      activeRecipeOrCropId: preset.defaultCropId,
    };
  }

  return {
    success: true,
    message: `${preset.displayName} berhasil dibangun!`,
    newFacilityId: newId,
    state: {
      ...state,
      cash: state.cash - preset.baseCost,
      grid: res.grid,
      facilities: updatedFacilities,
      globalAestheticScore: computeGlobalAestheticScore(updatedFacilities),
    },
  };
}

export function buildWalkwayPathAction(
  state: GameState,
  coord: GridCoord
): { success: boolean; message: string; state: GameState } {
  const cost = GRID_CONFIG.pathBuildCost;
  if (state.cash < cost) {
    return {
      success: false,
      message: `Kas tidak cukup untuk membangun jalan (${cost} koin).`,
      state,
    };
  }

  const res = placePathTile(state.grid, coord, GRID_CONFIG);
  if (!res.success) {
    return {
      success: false,
      message: 'Petak jalan hanya dapat dibangun di atas rumput kosong.',
      state,
    };
  }

  return {
    success: true,
    message: 'Jalan setapak ditambahkan.',
    state: {
      ...state,
      cash: state.cash - cost,
      grid: res.grid,
    },
  };
}

export function upgradeFacilityAction(
  state: GameState,
  facilityId: string
): { success: boolean; state: GameState } {
  const fac = state.facilities[facilityId];
  if (!fac) return { success: false, state };

  const preset = GRID_CONFIG.sampleFacilities[fac.definitionId];
  if (!preset) return { success: false, state };

  const nextLevel = fac.level + 1;
  const cost = Math.round(calculateUpgradeCost(preset.baseCost, nextLevel));
  if (state.cash < cost) {
    return { success: false, state };
  }

  const nextCapacity =
    preset.baseCapacity > 0
      ? calculateDiscreteSlotCapacity(preset.baseCapacity, nextLevel)
      : 0;

  const updatedFacility: FacilityInstance = {
    ...fac,
    level: nextLevel,
    maxCapacity: nextCapacity,
  };

  return {
    success: true,
    state: {
      ...state,
      cash: state.cash - cost,
      facilities: {
        ...state.facilities,
        [facilityId]: updatedFacility,
      },
    },
  };
}

export function setFacilityPriceAction(
  state: GameState,
  facilityId: string,
  newPrice: number
): GameState {
  const fac = state.facilities[facilityId];
  if (!fac) return state;

  return {
    ...state,
    facilities: {
      ...state.facilities,
      [facilityId]: {
        ...fac,
        ticketPrice: Math.max(1, Math.round(newPrice)),
      },
    },
  };
}

export function setFacilityRecipeAction(
  state: GameState,
  facilityId: string,
  recipeId: ItemId | null
): GameState {
  const fac = state.facilities[facilityId];
  if (!fac) return state;

  return {
    ...state,
    facilities: {
      ...state.facilities,
      [facilityId]: {
        ...fac,
        activeRecipeOrCropId: recipeId,
        productionProgressSec: 0,
      },
    },
  };
}

export function demolishFacilityAction(
  state: GameState,
  facilityId: string
): { success: boolean; refund: number; state: GameState } {
  const fac = state.facilities[facilityId];
  if (!fac) return { success: false, refund: 0, state };

  const preset = GRID_CONFIG.sampleFacilities[fac.definitionId];
  const refund = Math.round((preset?.baseCost ?? 100) * 0.5);

  const clearedTiles = new Set(
    getFootprintTiles(fac.origin, fac.footprint)
      .filter((c) => isWithinGridBounds(c, state.grid))
      .map((c) => `${c.col},${c.row}`)
  );

  const nextGrid = state.grid.map((row) =>
    row.map((tile) =>
      clearedTiles.has(`${tile.coord.col},${tile.coord.row}`)
        ? { ...tile, occupiedByFacilityId: null }
        : { ...tile }
    )
  );

  const remainingFacilities = { ...state.facilities };
  delete remainingFacilities[facilityId];

  const recalculated = recalculateAllSpatialSynergies(
    nextGrid,
    remainingFacilities,
    GRID_CONFIG
  );

  const nextVisitors = { ...state.visitors };
  for (const [vid, agent] of Object.entries(nextVisitors)) {
    if (agent.targetFacilityId === facilityId) {
      nextVisitors[vid] = {
        ...agent,
        targetFacilityId: null,
        state: 'LEAVING',
        pathQueue:
          findPathOnWalkway(nextGrid, agent.currentTile, state.exitGateTile) ??
          [],
      };
    }
  }

  return {
    success: true,
    refund,
    state: {
      ...state,
      cash: state.cash + refund,
      grid: nextGrid,
      facilities: recalculated,
      visitors: nextVisitors,
      globalAestheticScore: computeGlobalAestheticScore(recalculated),
    },
  };
}
