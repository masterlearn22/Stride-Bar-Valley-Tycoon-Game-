// Target Path: src/storage/schemaMigrator.ts
// Penjaga kompatibilitas save data lokal antar pembaruan versi aplikasi Stride & Bar Valley.

import { createInitialGameState } from '../engine/stateManager';
import { GameState } from '../types/gameTypes';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;

export function migrateSavedState(rawPayload: unknown): GameState | null {
  if (!rawPayload || typeof rawPayload !== 'object') {
    return null;
  }

  const candidate = rawPayload as Partial<GameState>;
  if (
    typeof candidate.schemaVersion !== 'number' ||
    !Array.isArray(candidate.grid) ||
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
