// Target Path: src/storage/schemaMigrator.ts
// Penjaga kompatibilitas save data lokal antar pembaruan versi aplikasi Stride & Bar Valley.

import { GRID_CONFIG } from '../config/gridConfig';
import { createInitialGameState } from '../engine/stateManager';
import { GameState } from '../types/gameTypes';

export const CURRENT_SAVE_SCHEMA_VERSION = 2;

export function migrateSavedState(rawPayload: unknown): GameState | null {
  if (!rawPayload || typeof rawPayload !== 'object') {
    return null;
  }

  const candidate = rawPayload as Partial<GameState>;
  if (
    typeof candidate.schemaVersion !== 'number' ||
    candidate.schemaVersion < CURRENT_SAVE_SCHEMA_VERSION ||
    !Array.isArray(candidate.grid) ||
    candidate.grid.length !== GRID_CONFIG.dimensions.height ||
    !candidate.grid[0] ||
    candidate.grid[0].length !== GRID_CONFIG.dimensions.width ||
    !candidate.facilities ||
    !candidate.warehouse
  ) {
    return null;
  }

  const fallback = createInitialGameState();

  return {
    ...fallback,
    ...candidate,
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    // Reset pengunjung transien agar tidak terjebak di tile lama setelah reload
    visitors: {},
    activeEvent: null,
  };
}
