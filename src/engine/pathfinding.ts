// Target Path: src/engine/pathfinding.ts
// Algoritma A* Pathfinding cepat dengan Binary Min-Heap & indeks numerik khusus tile jalan setapak (PATH)
// untuk pergerakan agen pengunjung pada grid 125x125 Stride & Bar Valley.

import { isWithinGridBounds, manhattanDistance } from './gridSystem';
import { GridCoord, GridTile } from '../types/gameTypes';

const ORTHOGONAL_DIRS: readonly GridCoord[] = [
  { col: 0, row: -1 }, // Utara
  { col: 1, row: 0 },  // Timur
  { col: 0, row: 1 },  // Selatan
  { col: -1, row: 0 }, // Barat
];

interface HeapEntry {
  idx: number;
  fCost: number;
  hCost: number;
}

class MinHeap {
  private data: HeapEntry[] = [];

  public get size(): number {
    return this.data.length;
  }

  public push(entry: HeapEntry): void {
    this.data.push(entry);
    this.bubbleUp(this.data.length - 1);
  }

  public pop(): HeapEntry | undefined {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0 && last) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(this.data[i], this.data[parent]) < 0) {
        const tmp = this.data[i];
        this.data[i] = this.data[parent];
        this.data[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(i: number): void {
    const n = this.data.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.compare(this.data[left], this.data[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && this.compare(this.data[right], this.data[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== i) {
        const tmp = this.data[i];
        this.data[i] = this.data[smallest];
        this.data[smallest] = tmp;
        i = smallest;
      } else {
        break;
      }
    }
  }

  private compare(a: HeapEntry, b: HeapEntry): number {
    if (a.fCost !== b.fCost) return a.fCost - b.fCost;
    return a.hCost - b.hCost;
  }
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

  const height = grid.length;
  const width = grid[0].length;
  const totalCells = width * height;

  const startIdx = start.row * width + start.col;
  const goalIdx = goal.row * width + goal.col;

  const gCosts = new Int32Array(totalCells);
  gCosts.fill(0x3fffffff);
  const parents = new Int32Array(totalCells);
  parents.fill(-1);
  const closed = new Uint8Array(totalCells);

  gCosts[startIdx] = 0;
  const heap = new MinHeap();
  const initH = manhattanDistance(start, goal);
  heap.push({ idx: startIdx, fCost: initH, hCost: initH });

  while (heap.size > 0) {
    const current = heap.pop()!;
    const curIdx = current.idx;
    if (closed[curIdx]) continue;
    closed[curIdx] = 1;

    if (curIdx === goalIdx) {
      const reconstructed: GridCoord[] = [];
      let cursor = curIdx;
      while (cursor !== startIdx && cursor !== -1) {
        const r = Math.floor(cursor / width);
        const c = cursor % width;
        reconstructed.push({ col: c, row: r });
        cursor = parents[cursor];
      }
      reconstructed.reverse();
      return reconstructed;
    }

    const curRow = Math.floor(curIdx / width);
    const curCol = curIdx % width;
    const nextG = gCosts[curIdx] + 1;

    for (const dir of ORTHOGONAL_DIRS) {
      const nc = curCol + dir.col;
      const nr = curRow + dir.row;
      if (nr < 0 || nr >= height || nc < 0 || nc >= width) continue;
      if (grid[nr][nc].terrain !== 'PATH') continue;

      const nIdx = nr * width + nc;
      if (closed[nIdx]) continue;

      if (nextG < gCosts[nIdx]) {
        gCosts[nIdx] = nextG;
        parents[nIdx] = curIdx;
        const hCost = Math.abs(nc - goal.col) + Math.abs(nr - goal.row);
        heap.push({ idx: nIdx, fCost: nextG + hCost, hCost });
      }
    }
  }

  return null;
}
