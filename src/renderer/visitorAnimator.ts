// Target Path: src/renderer/visitorAnimator.ts
// Penginterpolasi animasi 60 FPS untuk pergerakan karakter pengunjung di atas jalur jalan setapak,
// lengkap dengan pemisahan dua jalur (kanan/kiri) agar karakter berlawanan arah tidak saling bertabrakan,
// serta fase ayunan langkah jalan yang halus (berhenti rapi saat simulasi di-pause).

import {
  FacilityInstance,
  GridCoord,
  VisitorAgent,
} from '../types/gameTypes';

export interface VisitorRenderPose {
  /** Posisi kontinu pada grid (sudah termasuk offset jalur kanan-kiri) */
  col: number;
  row: number;
  /** Arah layar horizontal (+1 menghadap kanan, -1 menghadap kiri) */
  facingDirX: number;
  /** Fase langkah berjalan (radian kontinu) */
  walkPhase: number;
  /** True bila karakter sedang berjalan aktif */
  isMoving: boolean;
  /** True bila karakter sedang berolahraga aktif */
  isWorkingOut: boolean;
}

interface InternalTrackerState {
  /** Jalur grid pada tick aktif dari posisi awal tick hingga target akhir tick */
  activePath: GridCoord[];
  /** Jarak awal tick di sepanjang activePath */
  startDist: number;
  /** Jarak akhir tick di sepanjang activePath */
  endDist: number;
  /** Mode transisi khusus saat masuk/keluar fasilitas */
  fromPos: { col: number; row: number } | null;
  toPos: { col: number; row: number } | null;
  /** Posisi aktual terakhir yang sudah di-render (untuk transisi mulus) */
  lastCol: number;
  lastRow: number;
  /** Vektor arah jalur kanan yang dihaluskan agar belokan di perempatan mulus */
  smoothLaneX: number;
  smoothLaneY: number;
  facingDirX: number;
  walkPhase: number;
}

const LANE_OFFSET_TILES = 0.22;

function isWalkingState(state: VisitorAgent['state']): boolean {
  return (
    state === 'ENTERING' ||
    state === 'SEEKING_SERVICE' ||
    state === 'LEAVING'
  );
}

function sameCoord(a: GridCoord, b: GridCoord): boolean {
  return a.col === b.col && a.row === b.row;
}

function getFacilitySlotCoord(
  agentId: string,
  facility: FacilityInstance
): { col: number; row: number } {
  const occIdx = Math.max(0, facility.occupantAgentIds.indexOf(agentId));
  const total = Math.max(1, facility.occupantAgentIds.length);
  const spreadAngle = total > 1 ? (occIdx / total) * Math.PI * 2 : 0;
  const radius = total > 1 ? Math.min(0.28, 0.14 * facility.footprint.width) : 0;

  return {
    col:
      facility.origin.col +
      facility.footprint.width * 0.5 +
      Math.cos(spreadAngle) * radius,
    row:
      facility.origin.row +
      facility.footprint.height * 0.5 +
      Math.sin(spreadAngle) * radius,
  };
}

function samplePathAtDistance(
  path: readonly GridCoord[],
  dist: number
): { col: number; row: number; dirCol: number; dirRow: number } {
  if (path.length === 0) {
    return { col: 0, row: 0, dirCol: 1, dirRow: 0 };
  }
  if (path.length === 1) {
    return { col: path[0].col, row: path[0].row, dirCol: 1, dirRow: 0 };
  }

  const maxDist = path.length - 1;
  const clamped = Math.max(0, Math.min(maxDist, dist));
  const idx = Math.min(maxDist - 1, Math.floor(clamped));
  const frac = clamped - idx;
  const a = path[idx];
  const b = path[idx + 1];
  const dCol = b.col - a.col;
  const dRow = b.row - a.row;
  const len = Math.hypot(dCol, dRow) || 1;

  return {
    col: a.col + dCol * frac,
    row: a.row + dRow * frac,
    dirCol: dCol / len,
    dirRow: dRow / len,
  };
}

function deterministicAgentJitter(agentId: string): number {
  let hash = 0;
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash * 31 + agentId.charCodeAt(i)) | 0;
  }
  return ((Math.abs(hash) % 9) - 4) * 0.008;
}

export class VisitorMotionController {
  private trackers = new Map<string, InternalTrackerState>();

  public reset(): void {
    this.trackers.clear();
  }

  /**
   * Dipanggil setiap kali 1 tick simulasi baru selesai agar setiap karakter
   * memiliki lintasan jalan yang pasti antara kondisi tick sebelumnya dan tick terbaru.
   */
  public onSimulationTick(
    prevVisitors: Record<string, VisitorAgent>,
    nextVisitors: Record<string, VisitorAgent>,
    facilities: Record<string, FacilityInstance>
  ): void {
    const activeIds = new Set(Object.keys(nextVisitors));
    for (const id of this.trackers.keys()) {
      if (!activeIds.has(id)) {
        this.trackers.delete(id);
      }
    }

    for (const next of Object.values(nextVisitors)) {
      const prev = prevVisitors[next.id];
      const existing = this.trackers.get(next.id);

      if (isWalkingState(next.state)) {
        if (
          prev &&
          isWalkingState(prev.state) &&
          prev.targetFacilityId === next.targetFacilityId
        ) {
          // Susun jalur kontinu dari posisi tick sebelumnya hingga sisa path tick terbaru
          const prevFullPath = [prev.currentTile, ...prev.pathQueue];
          const matchIdx = prevFullPath.findIndex((c) =>
            sameCoord(c, next.currentTile)
          );

          if (matchIdx >= 0) {
            const initSample = samplePathAtDistance(
              prevFullPath,
              prev.subTileProgress
            );
            const tracker: InternalTrackerState = existing ?? {
              activePath: prevFullPath,
              startDist: prev.subTileProgress,
              endDist: matchIdx + next.subTileProgress,
              fromPos: null,
              toPos: null,
              lastCol: initSample.col,
              lastRow: initSample.row,
              smoothLaneX: -initSample.dirRow,
              smoothLaneY: initSample.dirCol,
              facingDirX: initSample.dirCol - initSample.dirRow >= -0.05 ? 1 : -1,
              walkPhase: 0,
            };
            tracker.activePath = prevFullPath;
            tracker.startDist = prev.subTileProgress;
            tracker.endDist = matchIdx + next.subTileProgress;
            tracker.fromPos = null;
            tracker.toPos = null;
            this.trackers.set(next.id, tracker);
            continue;
          }
        }

        // Karakter baru spawn atau baru keluar dari fasilitas -> interpolasi halus dari posisi terakhir
        const targetPath = [next.currentTile, ...next.pathQueue];
        const targetSample = samplePathAtDistance(
          targetPath,
          next.subTileProgress
        );
        const startPos = existing
          ? { col: existing.lastCol, row: existing.lastRow }
          : prev && prev.targetFacilityId && facilities[prev.targetFacilityId]
            ? getFacilitySlotCoord(next.id, facilities[prev.targetFacilityId])
            : { col: next.currentTile.col, row: next.currentTile.row };

        const isShortExitGlide =
          existing != null ||
          (prev != null && !isWalkingState(prev.state));

        const tracker: InternalTrackerState = existing ?? {
          activePath: targetPath,
          startDist: 0,
          endDist: next.subTileProgress,
          fromPos: null,
          toPos: null,
          lastCol: startPos.col,
          lastRow: startPos.row,
          smoothLaneX: -targetSample.dirRow,
          smoothLaneY: targetSample.dirCol,
          facingDirX: 1,
          walkPhase: Math.random() * Math.PI * 2,
        };

        if (isShortExitGlide) {
          tracker.activePath = targetPath;
          tracker.fromPos = startPos;
          tracker.toPos = { col: targetSample.col, row: targetSample.row };
        } else {
          tracker.activePath = targetPath;
          tracker.startDist = 0;
          tracker.endDist = next.subTileProgress;
          tracker.fromPos = null;
          tracker.toPos = null;
        }
        this.trackers.set(next.id, tracker);
      } else {
        // WORKOUT, CONSUMING, atau QUEUING
        let dest: { col: number; row: number } = {
          col: next.currentTile.col,
          row: next.currentTile.row,
        };
        if (
          (next.state === 'WORKOUT' || next.state === 'CONSUMING') &&
          next.targetFacilityId &&
          facilities[next.targetFacilityId]
        ) {
          dest = getFacilitySlotCoord(next.id, facilities[next.targetFacilityId]);
        } else if (next.state === 'QUEUING' && next.targetFacilityId && facilities[next.targetFacilityId]) {
          const fac = facilities[next.targetFacilityId];
          const qIdx = Math.max(0, fac.queueAgentIds.indexOf(next.id));
          dest = {
            col: fac.entryTile.col + (qIdx % 2 === 0 ? 0.16 : -0.16),
            row: fac.entryTile.row + Math.min(0.25, qIdx * 0.08),
          };
        }

        const startPos = existing
          ? { col: existing.lastCol, row: existing.lastRow }
          : dest;
        const tracker: InternalTrackerState = existing ?? {
          activePath: [],
          startDist: 0,
          endDist: 0,
          fromPos: startPos,
          toPos: dest,
          lastCol: startPos.col,
          lastRow: startPos.row,
          smoothLaneX: 0,
          smoothLaneY: 0,
          facingDirX: 1,
          walkPhase: 0,
        };
        tracker.fromPos = startPos;
        tracker.toPos = dest;
        this.trackers.set(next.id, tracker);
      }
    }
  }

  /**
   * Menghitung posisi visual 60 FPS seluruh pengunjung untuk frame saat ini.
   */
  public computeRenderPoses(
    visitors: Record<string, VisitorAgent>,
    facilities: Record<string, FacilityInstance>,
    tickAlpha: number,
    frameDtSec: number,
    isPaused: boolean
  ): Record<string, VisitorRenderPose> {
    const poses: Record<string, VisitorRenderPose> = {};
    const clampedAlpha = Math.max(0, Math.min(1, tickAlpha));
    const laneBlend = isPaused ? 0 : Math.min(1, 1 - Math.exp(-10 * Math.max(0, frameDtSec)));

    for (const agent of Object.values(visitors)) {
      let tracker = this.trackers.get(agent.id);
      if (!tracker) {
        const initPath = [agent.currentTile, ...agent.pathQueue];
        const s = samplePathAtDistance(initPath, agent.subTileProgress);
        tracker = {
          activePath: initPath,
          startDist: agent.subTileProgress,
          endDist: agent.subTileProgress,
          fromPos: null,
          toPos: null,
          lastCol: s.col,
          lastRow: s.row,
          smoothLaneX: -s.dirRow,
          smoothLaneY: s.dirCol,
          facingDirX: 1,
          walkPhase: Math.random() * Math.PI * 2,
        };
        this.trackers.set(agent.id, tracker);
      }

      const walking = isWalkingState(agent.state);
      let baseCol = agent.currentTile.col;
      let baseRow = agent.currentTile.row;
      let targetLaneX = 0;
      let targetLaneY = 0;
      let screenDirX = tracker.facingDirX;

      if (walking) {
        if (tracker.fromPos && tracker.toPos) {
          const dx = tracker.toPos.col - tracker.fromPos.col;
          const dy = tracker.toPos.row - tracker.fromPos.row;
          const len = Math.hypot(dx, dy);
          baseCol = tracker.fromPos.col + dx * clampedAlpha;
          baseRow = tracker.fromPos.row + dy * clampedAlpha;
          if (len > 0.02) {
            const uCol = dx / len;
            const uRow = dy / len;
            targetLaneX = -uRow;
            targetLaneY = uCol;
            const sdx = uCol - uRow;
            if (Math.abs(sdx) > 0.05) {
              screenDirX = sdx >= 0 ? 1 : -1;
            }
          }
        } else {
          const curDist =
            tracker.startDist +
            (tracker.endDist - tracker.startDist) * clampedAlpha;
          const s = samplePathAtDistance(tracker.activePath, curDist);
          baseCol = s.col;
          baseRow = s.row;
          targetLaneX = -s.dirRow;
          targetLaneY = s.dirCol;
          const sdx = s.dirCol - s.dirRow;
          if (Math.abs(sdx) > 0.05) {
            screenDirX = sdx >= 0 ? 1 : -1;
          }
        }
      } else if (tracker.fromPos && tracker.toPos) {
        baseCol =
          tracker.fromPos.col +
          (tracker.toPos.col - tracker.fromPos.col) * clampedAlpha;
        baseRow =
          tracker.fromPos.row +
          (tracker.toPos.row - tracker.fromPos.row) * clampedAlpha;
      } else if (
        (agent.state === 'WORKOUT' || agent.state === 'CONSUMING') &&
        agent.targetFacilityId &&
        facilities[agent.targetFacilityId]
      ) {
        const slot = getFacilitySlotCoord(
          agent.id,
          facilities[agent.targetFacilityId]
        );
        baseCol = slot.col;
        baseRow = slot.row;
      }

      if (walking) {
        if (laneBlend > 0) {
          tracker.smoothLaneX += (targetLaneX - tracker.smoothLaneX) * laneBlend;
          tracker.smoothLaneY += (targetLaneY - tracker.smoothLaneY) * laneBlend;
        }
      } else if (laneBlend > 0) {
        tracker.smoothLaneX += (0 - tracker.smoothLaneX) * laneBlend;
        tracker.smoothLaneY += (0 - tracker.smoothLaneY) * laneBlend;
      }

      const laneMag = walking
        ? LANE_OFFSET_TILES + deterministicAgentJitter(agent.id)
        : 0;
      const finalCol = baseCol + tracker.smoothLaneX * laneMag;
      const finalRow = baseRow + tracker.smoothLaneY * laneMag;

      tracker.lastCol = baseCol;
      tracker.lastRow = baseRow;
      tracker.facingDirX = screenDirX;

      if (!isPaused) {
        const speedMult = Math.max(0.5, agent.moveSpeedMultiplier);
        if (walking) {
          tracker.walkPhase += frameDtSec * 10.5 * speedMult;
        } else if (agent.state === 'WORKOUT') {
          tracker.walkPhase += frameDtSec * 7.5;
        }
      }

      poses[agent.id] = {
        col: finalCol,
        row: finalRow,
        facingDirX: tracker.facingDirX,
        walkPhase: tracker.walkPhase,
        isMoving: walking,
        isWorkingOut: agent.state === 'WORKOUT',
      };
    }

    return poses;
  }
}
