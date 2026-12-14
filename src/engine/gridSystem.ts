// Target Path: src/engine/gridSystem.ts
// Sistem manajemen peta grid 125x125, validasi penempatan bangunan multi-tile,
// dan perhitungan bonus/penalti ekonomi spasial (Location Economics) berbasis jarak Manhattan.
// Murni TypeScript tanpa ketergantungan DOM/React agar deterministik dan mudah diuji.

import {
  GRID_CONFIG,
  GridSystemConfig,
} from '../config/gridConfig';
import {
  FacilityInstance,
  FacilityZone,
  GridCoord,
  GridTile,
  SpatialSynergyState,
} from '../types/gameTypes';

export type PlacementRejectionReason =
  | 'OUT_OF_BOUNDS'
  | 'INVALID_TERRAIN'
  | 'OVERLAPS_EXISTING_FACILITY'
  | 'NO_ADJACENT_PATH';

export interface FootprintSize {
  width: number;
  height: number;
}

export interface PlacementValidationResult {
  isValid: boolean;
  rejectionReason: PlacementRejectionReason | null;
  footprintTiles: GridCoord[];
  adjacentPathTiles: GridCoord[];
  /** Tile PATH yang direkomendasikan sebagai pintu masuk bangunan */
  suggestedEntryTile: GridCoord | null;
  /** Tile PATH yang direkomendasikan sebagai pintu keluar bangunan */
  suggestedExitTile: GridCoord | null;
}

export interface CreateFacilityParams {
  id: string;
  definitionId: string;
  zone: FacilityZone;
  origin: GridCoord;
  footprint: FootprintSize;
  maxCapacity: number;
  ticketPrice: number;
  dailyUpkeep: number;
  rating: number;
}

// ==========================================
// 1. HELPER GEOMETRI & JARAK MANHATTAN
// ==========================================

/**
 * Menghitung jarak Manhattan antara dua koordinat tile: |colA - colB| + |rowA - rowB|.
 */
export function manhattanDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

/**
 * Mengecek apakah koordinat berada di dalam batas peta (default 24x24).
 */
export function isWithinGridBounds(
  coord: GridCoord,
  grid: readonly (readonly GridTile[])[]
): boolean {
  const height = grid.length;
  if (height === 0) return false;
  const width = grid[0].length;
  return (
    coord.row >= 0 &&
    coord.row < height &&
    coord.col >= 0 &&
    coord.col < width
  );
}

/**
 * Menghasilkan daftar seluruh koordinat tile yang ditempati oleh sebuah footprint bangunan.
 */
export function getFootprintTiles(
  origin: GridCoord,
  footprint: FootprintSize
): GridCoord[] {
  const tiles: GridCoord[] = [];
  const w = Math.max(1, Math.floor(footprint.width));
  const h = Math.max(1, Math.floor(footprint.height));

  for (let dr = 0; dr < h; dr++) {
    for (let dc = 0; dc < w; dc++) {
      tiles.push({
        col: origin.col + dc,
        row: origin.row + dr,
      });
    }
  }
  return tiles;
}

/**
 * Menghasilkan daftar tile tepat di sekeliling tepi luar bangunan (jarak Manhattan = 1 dari sisi luar)
 * untuk memeriksa akses jalan setapak (PATH) maupun ketetanggaan langsung dengan sungai/dekorasi.
 */
export function getOrthogonalPerimeterTiles(
  origin: GridCoord,
  footprint: FootprintSize,
  grid: readonly (readonly GridTile[])[]
): GridCoord[] {
  const w = Math.max(1, Math.floor(footprint.width));
  const h = Math.max(1, Math.floor(footprint.height));
  const candidates: GridCoord[] = [];

  // Sisi atas dan sisi bawah sepanjang lebar bangunan
  for (let dc = 0; dc < w; dc++) {
    candidates.push({ col: origin.col + dc, row: origin.row - 1 });
    candidates.push({ col: origin.col + dc, row: origin.row + h });
  }

  // Sisi kiri dan sisi kanan sepanjang tinggi bangunan
  for (let dr = 0; dr < h; dr++) {
    candidates.push({ col: origin.col - 1, row: origin.row + dr });
    candidates.push({ col: origin.col + w, row: origin.row + dr });
  }

  return candidates.filter((coord) => isWithinGridBounds(coord, grid));
}

/**
 * Menghitung jarak Manhattan terpendek antara dua footprint bangunan multi-tile.
 */
export function minFootprintManhattanDistance(
  originA: GridCoord,
  footprintA: FootprintSize,
  originB: GridCoord,
  footprintB: FootprintSize
): number {
  const tilesA = getFootprintTiles(originA, footprintA);
  const tilesB = getFootprintTiles(originB, footprintB);

  let minDist = Number.POSITIVE_INFINITY;
  for (const ta of tilesA) {
    for (const tb of tilesB) {
      const dist = manhattanDistance(ta, tb);
      if (dist < minDist) {
        minDist = dist;
      }
    }
  }
  return minDist;
}

/**
 * Menghitung jarak Manhattan terpendek dari sebuah footprint bangunan ke satu titik tile spesifik
 * (misalnya exitTile dari fasilitas olahraga).
 */
export function minManhattanDistanceToTile(
  origin: GridCoord,
  footprint: FootprintSize,
  targetTile: GridCoord
): number {
  const tiles = getFootprintTiles(origin, footprint);
  let minDist = Number.POSITIVE_INFINITY;
  for (const tile of tiles) {
    const dist = manhattanDistance(tile, targetTile);
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
}

// ==========================================
// 2. INISIALISASI PETA LEMBAH 125x125
// ==========================================

/**
 * Membangun peta awal 125x125 dengan aliran sungai di tepi utara-timur, hamparan rumput asri,
 * dan jalan setapak awal yang siap ditempati bangunan maupun ekspansi besar.
 */
export function createInitialValleyGrid(
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): GridTile[][] {
  const { width, height } = config.dimensions;
  const {
    northRiverBandRows,
    eastRiverBandCols,
    mainSpinePathCol,
    crossAvenuePathRow,
  } = config.initialLayout;

  const grid: GridTile[][] = [];

  for (let row = 0; row < height; row++) {
    const rowTiles: GridTile[] = [];
    for (let col = 0; col < width; col++) {
      // Sabuk sungai mengalir alami di tepi utara & tepi timur lembah
      const riverMeanderOffset = Math.round(Math.sin(col * 0.12) * 0.8);
      const isNorthRiver = row < Math.max(1, northRiverBandRows + riverMeanderOffset);
      const isEastRiver = col >= width - eastRiverBandCols + Math.round(Math.sin(row * 0.14) * 0.7);
      const isRiver = isNorthRiver || isEastRiver;

      const isMainSpinePath =
        !isRiver &&
        col === mainSpinePathCol &&
        row >= northRiverBandRows + 2;
      const isCrossPath =
        !isRiver &&
        row === crossAvenuePathRow &&
        col >= 16 &&
        col <= width - eastRiverBandCols - 3;

      const terrain = isRiver
        ? 'RIVER'
        : isMainSpinePath || isCrossPath
          ? 'PATH'
          : 'GRASS';

      // Tile rumput yang berdekatan dengan sungai mendapat nilai keasrian dasar lebih tinggi
      const nearRiverBonus =
        !isRiver && (row <= northRiverBandRows + 2 || col >= width - eastRiverBandCols - 2)
          ? config.aestheticBaseScores.riverBankBonus
          : 0;

      const baseAesthetic =
        terrain === 'PATH'
          ? config.aestheticBaseScores.path
          : config.aestheticBaseScores.grass + nearRiverBonus;

      rowTiles.push({
        coord: { col, row },
        terrain,
        occupiedByFacilityId: null,
        localAestheticScore: baseAesthetic,
      });
    }
    grid.push(rowTiles);
  }

  return grid;
}

// ==========================================
// 3. VALIDASI PENEMPATAN BANGUNAN & JALAN
// ==========================================

/**
 * Memvalidasi apakah fasilitas berukuran width x height boleh dibangun di koordinat origin:
 * 1. Seluruh tile berada di dalam batas peta 24x24.
 * 2. Seluruh tile bertipe GRASS (bukan sungai atau menimpa jalan) dan belum terisi bangunan.
 * 3. Memiliki minimal 1 tile jalan setapak (PATH) di salah satu sisi luarnya.
 */
export function validateFacilityPlacement(
  grid: readonly (readonly GridTile[])[],
  origin: GridCoord,
  footprint: FootprintSize
): PlacementValidationResult {
  const footprintTiles = getFootprintTiles(origin, footprint);

  // 1. Cek batas peta 24x24
  for (const coord of footprintTiles) {
    if (!isWithinGridBounds(coord, grid)) {
      return {
        isValid: false,
        rejectionReason: 'OUT_OF_BOUNDS',
        footprintTiles,
        adjacentPathTiles: [],
        suggestedEntryTile: null,
        suggestedExitTile: null,
      };
    }
  }

  // 2. Cek tumpang-tindih bangunan dan jenis terrain
  for (const coord of footprintTiles) {
    const tile = grid[coord.row][coord.col];
    if (tile.occupiedByFacilityId !== null) {
      return {
        isValid: false,
        rejectionReason: 'OVERLAPS_EXISTING_FACILITY',
        footprintTiles,
        adjacentPathTiles: [],
        suggestedEntryTile: null,
        suggestedExitTile: null,
      };
    }
    if (tile.terrain !== 'GRASS') {
      return {
        isValid: false,
        rejectionReason: 'INVALID_TERRAIN',
        footprintTiles,
        adjacentPathTiles: [],
        suggestedEntryTile: null,
        suggestedExitTile: null,
      };
    }
  }

  // 3. Cek akses minimal 1 tile jalan setapak (PATH) di sisi luar bangunan
  const perimeterCoords = getOrthogonalPerimeterTiles(origin, footprint, grid);
  const adjacentPathTiles = perimeterCoords.filter(
    (coord) => grid[coord.row][coord.col].terrain === 'PATH'
  );

  if (adjacentPathTiles.length === 0) {
    return {
      isValid: false,
      rejectionReason: 'NO_ADJACENT_PATH',
      footprintTiles,
      adjacentPathTiles: [],
      suggestedEntryTile: null,
      suggestedExitTile: null,
    };
  }

  const suggestedEntryTile = adjacentPathTiles[0];
  // Jika memiliki lebih dari 1 akses jalan, gunakan tile akses terakhir sebagai pintu keluar
  const suggestedExitTile = adjacentPathTiles[adjacentPathTiles.length - 1];

  return {
    isValid: true,
    rejectionReason: null,
    footprintTiles,
    adjacentPathTiles,
    suggestedEntryTile,
    suggestedExitTile,
  };
}

// ==========================================
// 4. EKONOMI SPASIAL (LOCATION ECONOMICS)
// ==========================================

/**
 * Menghitung sinergi positif dan penalti lingkungan pada targetFacility terhadap kondisi peta
 * serta fasilitas lain dalam radius Manhattan <= 3 tile:
 * - Bonus Positif (+30% konversi transaksi): Nutrition berada <= 3 tile dari exitTile Cardio/Strength.
 * - Bonus Estetika (+15% pemulihan fatigue): Recovery bersebelahan (jarak 1) dengan Decoration atau River.
 * - Penalti Lingkungan (-20% estetika): Agriculture/Compost berjarak < 3 tile dari Recovery atau Nutrition (Cafe).
 */
export function calculateSpatialBonus(
  grid: readonly (readonly GridTile[])[],
  targetFacility: Pick<
    FacilityInstance,
    'id' | 'zone' | 'origin' | 'footprint' | 'exitTile'
  >,
  allFacilities: Record<string, FacilityInstance>,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): SpatialSynergyState {
  let conversionBonusPct = 0;
  let recoveryBonusPct = 0;
  let aestheticPenaltyPct = 0;
  const activeNotes: string[] = [];

  const otherFacilities = Object.values(allFacilities).filter(
    (fac) => fac.id !== targetFacility.id
  );

  // Aturan 1: Bonus +30% peluang transaksi untuk Nutrition di dekat pintu keluar Cardio/Strength (<= 3 tile)
  if (targetFacility.zone === 'NUTRITION') {
    const nearbyWorkoutExit = otherFacilities.find((fac) => {
      if (fac.zone !== 'CARDIO' && fac.zone !== 'STRENGTH') {
        return false;
      }
      const distToExit = minManhattanDistanceToTile(
        targetFacility.origin,
        targetFacility.footprint,
        fac.exitTile
      );
      return (
        distToExit <= config.spatialSynergy.maxWorkoutExitToNutritionRadius
      );
    });

    if (nearbyWorkoutExit) {
      conversionBonusPct = config.spatialSynergy.nutritionConversionBonusPct;
      activeNotes.push(
        '+30% peluang transaksi (dekat pintu keluar area olahraga)'
      );
    }
  }

  // Aturan 2: Bonus +15% pemulihan fatigue jika Recovery bersebelahan dengan Taman/Pohon atau tepi Sungai
  if (targetFacility.zone === 'RECOVERY') {
    const perimeterCoords = getOrthogonalPerimeterTiles(
      targetFacility.origin,
      targetFacility.footprint,
      grid
    );

    const touchesRiver = perimeterCoords.some(
      (coord) => grid[coord.row][coord.col].terrain === 'RIVER'
    );

    const touchesDecoration = otherFacilities.some((fac) => {
      if (fac.zone !== 'DECORATION') return false;
      const dist = minFootprintManhattanDistance(
        targetFacility.origin,
        targetFacility.footprint,
        fac.origin,
        fac.footprint
      );
      return dist <= config.spatialSynergy.maxRecoveryToNatureDistance;
    });

    if (touchesRiver || touchesDecoration) {
      recoveryBonusPct = config.spatialSynergy.recoveryNatureBonusPct;
      activeNotes.push(
        touchesRiver && touchesDecoration
          ? '+15% pemulihan fatigue (sejuk di tepi sungai & taman)'
          : touchesRiver
            ? '+15% pemulihan fatigue (angin sejuk tepi sungai)'
            : '+15% pemulihan fatigue (rindang di sebelah taman/pohon)'
      );
    }
  }

  // Aturan 3: Penalti -20% skor estetika jika Agriculture/Compost berjarak < 3 tile dari Recovery atau Cafe (Nutrition)
  if (
    targetFacility.zone === 'RECOVERY' ||
    targetFacility.zone === 'NUTRITION'
  ) {
    const pollutingAgriculture = otherFacilities.find((fac) => {
      if (fac.zone !== 'AGRICULTURE') return false;
      const dist = minFootprintManhattanDistance(
        targetFacility.origin,
        targetFacility.footprint,
        fac.origin,
        fac.footprint
      );
      return dist < config.spatialSynergy.agriculturePollutionStrictRadius;
    });

    if (pollutingAgriculture) {
      aestheticPenaltyPct = config.spatialSynergy.agricultureAestheticPenaltyPct;
      activeNotes.push(
        '-20% skor estetika (terlalu dekat dengan area kebun/kompos)'
      );
    }
  } else if (targetFacility.zone === 'AGRICULTURE') {
    // Memberi peringatan dua arah pada bangunan Agriculture bila ia ditempatkan < 3 tile dari Recovery/Cafe
    const affectedNeighbor = otherFacilities.find((fac) => {
      if (fac.zone !== 'RECOVERY' && fac.zone !== 'NUTRITION') return false;
      const dist = minFootprintManhattanDistance(
        targetFacility.origin,
        targetFacility.footprint,
        fac.origin,
        fac.footprint
      );
      return dist < config.spatialSynergy.agriculturePollutionStrictRadius;
    });

    if (affectedNeighbor) {
      aestheticPenaltyPct = config.spatialSynergy.agricultureAestheticPenaltyPct;
      activeNotes.push(
        '-20% dampak estetika pada zona pemulihan/kafe di dekatnya'
      );
    }
  }

  return {
    conversionBonusPct,
    recoveryBonusPct,
    aestheticPenaltyPct,
    activeNotes,
  };
}

/**
 * Menyegarkan ulang nilai spatialSynergy seluruh fasilitas yang ada di peta
 * setiap kali ada bangunan baru yang didirikan atau dipindahkan.
 */
export function recalculateAllSpatialSynergies(
  grid: readonly (readonly GridTile[])[],
  facilities: Record<string, FacilityInstance>,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): Record<string, FacilityInstance> {
  const updated: Record<string, FacilityInstance> = {};
  for (const [id, fac] of Object.entries(facilities)) {
    updated[id] = {
      ...fac,
      spatialSynergy: calculateSpatialBonus(grid, fac, facilities, config),
    };
  }
  return updated;
}

// ==========================================
// 5. MUTASI IMMUTABLE PENEMPATAN BANGUNAN & JALAN
// ==========================================

/**
 * Menambahkan tile jalan setapak baru di atas tile GRASS kosong.
 */
export function placePathTile(
  grid: readonly (readonly GridTile[])[],
  coord: GridCoord,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): { success: boolean; grid: GridTile[][] } {
  if (!isWithinGridBounds(coord, grid)) {
    return { success: false, grid: grid.map((r) => r.map((t) => ({ ...t }))) };
  }
  const target = grid[coord.row][coord.col];
  if (target.terrain !== 'GRASS' || target.occupiedByFacilityId !== null) {
    return { success: false, grid: grid.map((r) => r.map((t) => ({ ...t }))) };
  }

  const nextGrid = grid.map((rowTiles, rIdx) =>
    rowTiles.map((tile, cIdx) =>
      rIdx === coord.row && cIdx === coord.col
        ? {
            ...tile,
            terrain: 'PATH' as const,
            localAestheticScore: config.aestheticBaseScores.path,
          }
        : { ...tile }
    )
  );

  return { success: true, grid: nextGrid };
}

/**
 * Memvalidasi dan menempatkan fasilitas baru ke dalam grid secara immutable,
 * sekaligus memperbarui sinergi spasial seluruh bangunan di sekitarnya.
 */
export function placeFacilityOnGrid(
  grid: readonly (readonly GridTile[])[],
  existingFacilities: Record<string, FacilityInstance>,
  params: CreateFacilityParams,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): {
  validation: PlacementValidationResult;
  grid: GridTile[][];
  facilities: Record<string, FacilityInstance>;
  placedFacility: FacilityInstance | null;
} {
  const validation = validateFacilityPlacement(
    grid,
    params.origin,
    params.footprint
  );

  if (
    !validation.isValid ||
    !validation.suggestedEntryTile ||
    !validation.suggestedExitTile
  ) {
    return {
      validation,
      grid: grid.map((r) => r.map((t) => ({ ...t }))),
      facilities: { ...existingFacilities },
      placedFacility: null,
    };
  }

  const occupiedSet = new Set(
    validation.footprintTiles.map((c) => `${c.col},${c.row}`)
  );

  const nextGrid = grid.map((rowTiles) =>
    rowTiles.map((tile) => {
      const key = `${tile.coord.col},${tile.coord.row}`;
      if (!occupiedSet.has(key)) {
        return { ...tile };
      }
      return {
        ...tile,
        occupiedByFacilityId: params.id,
      };
    })
  );

  const draftFacility: FacilityInstance = {
    id: params.id,
    definitionId: params.definitionId,
    zone: params.zone,
    origin: { ...params.origin },
    footprint: { ...params.footprint },
    entryTile: { ...validation.suggestedEntryTile },
    exitTile: { ...validation.suggestedExitTile },
    level: 1,
    maxCapacity: params.maxCapacity,
    ticketPrice: params.ticketPrice,
    dailyUpkeep: params.dailyUpkeep,
    rating: params.rating,
    occupantAgentIds: [],
    queueAgentIds: [],
    currentDemand: 0,
    congestionPenaltyPct: 0,
    activeRecipeOrCropId: null,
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
  };

  const mergedFacilities: Record<string, FacilityInstance> = {
    ...existingFacilities,
    [draftFacility.id]: draftFacility,
  };

  const recalculatedFacilities = recalculateAllSpatialSynergies(
    nextGrid,
    mergedFacilities,
    config
  );

  return {
    validation,
    grid: nextGrid,
    facilities: recalculatedFacilities,
    placedFacility: recalculatedFacilities[draftFacility.id],
  };
}
