// Target Path: src/engine/pathfinding.ts
// Algoritma A* Pathfinding ringan dan deterministik khusus di atas tile jalan setapak (PATH)
// untuk pergerakan agen pengunjung pada grid 24x24 Stride & Bar Valley.

import { isWithinGridBounds, manhattanDistance } from './gridSystem';
import { GridCoord, GridTile } from '../types/gameTypes';

interface AStarNode {
  coord: GridCoord;
  key: string;
  gCost: number;
  hCost: number;
  fCost: number;
  parentKey: string | null;
}

const ORTHOGONAL_DIRS: readonly GridCoord[] = [
  { col: 0, row: -1 }, // Utara
  { col: 1, row: 0 },  // Timur
  { col: 0, row: 1 },  // Selatan
  { col: -1, row: 0 }, // Barat
];

function coordKey(coord: GridCoord): string {
  return `${coord.col},${coord.row}`;
}

/**
 * Mencari rute jalan kaki terpendek dari koordinat start menuju goal yang HANYA melewati tile PATH.
 * - Mengembalikan array langkah GridCoord[] (tidak termasuk titik start, diakhiri titik goal).
 * - Mengembalikan [] jika start dan goal berada pada tile PATH yang sama.
 * - Mengembalikan null jika start/goal bukan PATH atau tidak ada jalur PATH yang menghubungkan keduanya.
 */
export function findPathOnWalkway(
  grid: readonly (readonly GridTile[])[],
  start: GridCoord,
  goal: GridCoord
): GridCoord[] | null {
  if (!isWithinGridBounds(start, grid) || !isWithinGridBounds(goal, grid)) {
    return null;
  }

  if (
    grid[start.row][start.col].terrain !== 'PATH' ||
    grid[goal.row][goal.col].terrain !== 'PATH'
  ) {
    return null;
  }

  if (start.col === goal.col && start.row === goal.row) {
    return [];
  }

  const startKey = coordKey(start);
  const goalKey = coordKey(goal);

  const openMap = new Map<string, AStarNode>();
  const closedMap = new Map<string, AStarNode>();

  const initialH = manhattanDistance(start, goal);
  openMap.set(startKey, {
    coord: { ...start },
    key: startKey,
    gCost: 0,
    hCost: initialH,
    fCost: initialH,
    parentKey: null,
  });

  while (openMap.size > 0) {
    // Pilih node dengan fCost terendah (tie-break pada hCost terendah agar pencarian fokus ke tujuan)
    let current: AStarNode | null = null;
    for (const candidate of openMap.values()) {
      if (
        current === null ||
        candidate.fCost < current.fCost ||
        (candidate.fCost === current.fCost && candidate.hCost < current.hCost)
      ) {
        current = candidate;
      }
    }

    if (!current) break;

    openMap.delete(current.key);
    closedMap.set(current.key, current);

    if (current.key === goalKey) {
      const reconstructed: GridCoord[] = [];
      let cursor: AStarNode | undefined = current;
      while (cursor && cursor.parentKey !== null) {
        reconstructed.push({ ...cursor.coord });
        cursor = closedMap.get(cursor.parentKey);
      }
      reconstructed.reverse();
      return reconstructed;
    }

    for (const dir of ORTHOGONAL_DIRS) {
      const nextCoord: GridCoord = {
        col: current.coord.col + dir.col,
        row: current.coord.row + dir.row,
      };

      if (!isWithinGridBounds(nextCoord, grid)) continue;
      if (grid[nextCoord.row][nextCoord.col].terrain !== 'PATH') continue;

      const nextKey = coordKey(nextCoord);
      if (closedMap.has(nextKey)) continue;

      const tentativeG = current.gCost + 1;
      const existingOpen = openMap.get(nextKey);

      if (!existingOpen || tentativeG < existingOpen.gCost) {
        const hCost = manhattanDistance(nextCoord, goal);
        openMap.set(nextKey, {
          coord: nextCoord,
          key: nextKey,
          gCost: tentativeG,
          hCost,
          fCost: tentativeG + hCost,
          parentKey: current.key,
        });
      }
    }
  }

  return null;
}
