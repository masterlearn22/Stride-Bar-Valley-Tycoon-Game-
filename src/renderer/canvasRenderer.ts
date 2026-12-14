// Target Path: src/renderer/canvasRenderer.ts
// Renderer HTML5 Canvas 2D Isometric untuk peta 125x125 Stride & Bar Valley (dengan viewport culling).
// Merender rumput lembah bertekstur, sungai mengalir animatif, jalan dua jalur,
// bangunan multi-tile dengan sprite per level upgrade, serta animasi pengunjung 60 FPS.

import {
  getFacilitySpritePath,
  TERRAIN_SPRITE_PATHS,
  VALLEY_GATE_SPRITE_PATH,
  VISITOR_SPRITE_PATHS,
} from '../config/assetsConfig';
import { getLoadedSprite, preloadCanvasSprites } from './assetSprites';
import { VisitorRenderPose } from './visitorAnimator';
import { ECONOMY_CONFIG } from '../config/economyConfig';
import {
  FacilityFootprintPreset,
  GRID_CONFIG,
  GridSystemConfig,
} from '../config/gridConfig';
import {
  calculateSpatialBonus,
  FootprintSize,
  getFootprintTiles,
  isWithinGridBounds,
  PlacementValidationResult,
  validateFacilityPlacement,
} from '../engine/gridSystem';
import {
  FacilityInstance,
  GridCoord,
  GridTile,
  SpatialSynergyState,
  VisitorAgent,
  VisitorSegmentId,
} from '../types/gameTypes';

export interface IsoCamera {
  originX: number;
  originY: number;
  zoom: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface BuildPreviewGhost {
  preset: FacilityFootprintPreset | null;
  isPathTool?: boolean;
  hoverCoord: GridCoord | null;
}

export interface FloatingFeedbackText {
  id: string;
  coord: GridCoord;
  text: string;
  color: string;
  ageSec: number;
  lifeSec: number;
}

export interface RendererSceneState {
  grid: readonly (readonly GridTile[])[];
  facilities: Record<string, FacilityInstance>;
  visitors?: Record<string, VisitorAgent>;
  visitorPoses?: Record<string, VisitorRenderPose>;
  floatingTexts?: readonly FloatingFeedbackText[];
  camera: IsoCamera;
  selectedFacilityId: string | null;
  buildGhost: BuildPreviewGhost | null;
}

export interface CanvasInteractionCallbacks {
  onInspectFacility?: (facility: FacilityInstance | null) => void;
  onConfirmPlacement?: (
    origin: GridCoord,
    preset: FacilityFootprintPreset,
    validation: PlacementValidationResult
  ) => void;
  onConfirmPathTile?: (coord: GridCoord) => void;
  onHoverPreviewChange?: (info: {
    hoverCoord: GridCoord | null;
    validation: PlacementValidationResult | null;
    previewSynergy: SpatialSynergyState | null;
  }) => void;
}

const SEGMENT_COLORS: Record<VisitorSegmentId, string> = {
  BEGINNER: '#14b8a6',
  DISTANCE_RUNNER: '#f97316',
  CALISTHENICS_ATHLETE: '#4f46e5',
};

const SPRITE_WIDTH_SCALE: Record<string, number> = {
  DIRT_TRACK: 1.03,
  RUNNING_TRACK: 1.02,
  PULL_UP_BAR: 1.04,
  PARALLEL_DIP_BARS: 1.04,
  STREET_WORKOUT_RIG: 1.04,
  GYM_CENTER: 1.04,
  CALISTHENICS_PARK: 1.04,
  BANANA_COMPOST_FARM: 1.12,
  COCONUT_GROVE: 1.16,
  COFFEE_GARDEN: 1.04,
  CHICKEN_COOP: 1.04,
  SMOOTHIE_KITCHEN: 1.05,
  RECOVERY_BENCH: 1.05,
  ICE_BATH_LOUNGE: 1.04,
  SHADE_TREE_PARK: 1.15,
};

function drawRoundedPillLabel(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  text: string,
  bgColor: string,
  textColor: string,
  zoom: number,
  fontSizePx = 9.5
): void {
  const fontSize = Math.max(8.5, Math.round(fontSizePx * zoom));
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = Math.max(5, 6 * zoom);
  const pillW = textW + padX * 2;
  const pillH = fontSize + Math.max(4, 5 * zoom);
  const rx = centerX - pillW / 2;
  const ry = centerY - pillH / 2;
  const radius = pillH / 2;

  ctx.beginPath();
  ctx.moveTo(rx + radius, ry);
  ctx.lineTo(rx + pillW - radius, ry);
  ctx.arcTo(rx + pillW, ry, rx + pillW, ry + radius, radius);
  ctx.lineTo(rx + pillW, ry + pillH - radius);
  ctx.arcTo(rx + pillW, ry + pillH, rx + pillW - radius, ry + pillH, radius);
  ctx.lineTo(rx + radius, ry + pillH);
  ctx.arcTo(rx, ry + pillH, rx, ry + pillH - radius, radius);
  ctx.lineTo(rx, ry + radius);
  ctx.arcTo(rx, ry, rx + radius, ry, radius);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.fillText(text, centerX, centerY + 0.5);
}

export function gridToIsoScreen(
  coord: GridCoord,
  camera: IsoCamera,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): ScreenPoint {
  const halfW = (config.isometricTile.tileWidthPx * camera.zoom) / 2;
  const halfH = (config.isometricTile.tileHeightPx * camera.zoom) / 2;

  return {
    x: camera.originX + (coord.col - coord.row) * halfW,
    y: camera.originY + (coord.col + coord.row) * halfH,
  };
}

export function isoScreenToGrid(
  point: ScreenPoint,
  camera: IsoCamera,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): GridCoord {
  const halfW = (config.isometricTile.tileWidthPx * camera.zoom) / 2;
  const halfH = (config.isometricTile.tileHeightPx * camera.zoom) / 2;

  const dx = point.x - camera.originX;
  const dy = point.y - camera.originY;

  const colFloat = (dx / halfW + dy / halfH) / 2;
  const rowFloat = (dy / halfH - dx / halfW) / 2;

  return {
    col: Math.floor(colFloat),
    row: Math.floor(rowFloat),
  };
}

function adjustHexBrightness(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 0xff) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 0xff) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 0xff) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawDiamondTile(
  ctx: CanvasRenderingContext2D,
  topVertex: ScreenPoint,
  tileW: number,
  tileH: number,
  fillStyle: string,
  strokeStyle: string,
  lineWidth = 1
): void {
  const halfW = tileW / 2;
  const halfH = tileH / 2;

  ctx.beginPath();
  ctx.moveTo(topVertex.x, topVertex.y);
  ctx.lineTo(topVertex.x + halfW, topVertex.y + halfH);
  ctx.lineTo(topVertex.x, topVertex.y + tileH);
  ctx.lineTo(topVertex.x - halfW, topVertex.y + halfH);
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();

  if (lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawIsometricBuildingPrism(
  ctx: CanvasRenderingContext2D,
  fac: FacilityInstance,
  origin: GridCoord,
  footprint: FootprintSize,
  elevationPx: number,
  roofColor: string,
  camera: IsoCamera,
  isSelected: boolean,
  label: string,
  config: Readonly<GridSystemConfig>
): void {
  const halfW = (config.isometricTile.tileWidthPx * camera.zoom) / 2;
  const halfH = (config.isometricTile.tileHeightPx * camera.zoom) / 2;
  const hPx = (elevationPx + (fac.level - 1) * 2) * camera.zoom;

  const topCorner = gridToIsoScreen(origin, camera, config);
  const rightCorner = {
    x: topCorner.x + footprint.width * halfW,
    y: topCorner.y + footprint.width * halfH,
  };
  const bottomCorner = {
    x: topCorner.x + (footprint.width - footprint.height) * halfW,
    y: topCorner.y + (footprint.width + footprint.height) * halfH,
  };
  const leftCorner = {
    x: topCorner.x - footprint.height * halfW,
    y: topCorner.y + footprint.height * halfH,
  };

  const spritePath = getFacilitySpritePath(fac.definitionId, fac.level);
  const spriteImg = spritePath ? getLoadedSprite(spritePath) : null;

  if (spriteImg) {
    const footprintSpanW = rightCorner.x - leftCorner.x;
    const widthScale = SPRITE_WIDTH_SCALE[fac.definitionId] ?? 1.04;
    const drawW = footprintSpanW * widthScale;
    const drawH = drawW * (spriteImg.naturalHeight / spriteImg.naturalWidth);
    const drawX = leftCorner.x - (drawW - footprintSpanW) / 2;
    const baseDepthPad = Math.max(2, 4 * camera.zoom);
    const drawY = bottomCorner.y + baseDepthPad - drawH;

    if (isSelected) {
      ctx.beginPath();
      ctx.moveTo(topCorner.x, topCorner.y);
      ctx.lineTo(rightCorner.x, rightCorner.y);
      ctx.lineTo(bottomCorner.x, bottomCorner.y);
      ctx.lineTo(leftCorner.x, leftCorner.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(36, 87, 197, 0.16)';
      ctx.fill();
      ctx.strokeStyle = config.palette.selectedStroke;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.drawImage(spriteImg, drawX, drawY, drawW, drawH);

    const badgeCenterX = (leftCorner.x + rightCorner.x) / 2;
    const badgeTopY = Math.max(14, drawY - 4 * camera.zoom);

    if (fac.zone !== 'DECORATION') {
      const capSuffix =
        fac.maxCapacity > 0
          ? ` • ${fac.occupantAgentIds.length}/${fac.maxCapacity}`
          : '';
      const badgeBg =
        fac.queueAgentIds.length > 0
          ? 'rgba(153, 27, 27, 0.86)'
          : 'rgba(15, 23, 42, 0.78)';
      drawRoundedPillLabel(
        ctx,
        badgeCenterX,
        badgeTopY,
        `${label}${capSuffix}`,
        badgeBg,
        '#ffffff',
        camera.zoom,
        9.2
      );
    }

    const hasPositiveSynergy =
      fac.spatialSynergy.conversionBonusPct > 0 ||
      fac.spatialSynergy.recoveryBonusPct > 0;
    const hasPenalty = fac.spatialSynergy.aestheticPenaltyPct < 0;

    if (hasPositiveSynergy || hasPenalty) {
      drawRoundedPillLabel(
        ctx,
        badgeCenterX,
        badgeTopY - 15 * camera.zoom,
        hasPenalty ? '⚠ -20%' : '★ Sinergi',
        hasPenalty ? 'rgba(190, 18, 60, 0.90)' : 'rgba(217, 119, 6, 0.90)',
        '#ffffff',
        camera.zoom,
        8.5
      );
    }
    return;
  }

  ctx.beginPath();
  ctx.moveTo(leftCorner.x, leftCorner.y);
  ctx.lineTo(bottomCorner.x, bottomCorner.y);
  ctx.lineTo(bottomCorner.x, bottomCorner.y - hPx);
  ctx.lineTo(leftCorner.x, leftCorner.y - hPx);
  ctx.closePath();
  ctx.fillStyle = adjustHexBrightness(roofColor, 0.81);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(bottomCorner.x, bottomCorner.y);
  ctx.lineTo(rightCorner.x, rightCorner.y);
  ctx.lineTo(rightCorner.x, rightCorner.y - hPx);
  ctx.lineTo(bottomCorner.x, bottomCorner.y - hPx);
  ctx.closePath();
  ctx.fillStyle = adjustHexBrightness(roofColor, 0.67);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(topCorner.x, topCorner.y - hPx);
  ctx.lineTo(rightCorner.x, rightCorner.y - hPx);
  ctx.lineTo(bottomCorner.x, bottomCorner.y - hPx);
  ctx.lineTo(leftCorner.x, leftCorner.y - hPx);
  ctx.closePath();
  ctx.fillStyle = roofColor;
  ctx.fill();

  ctx.strokeStyle = isSelected
    ? config.palette.selectedStroke
    : 'rgba(28, 36, 30, 0.32)';
  ctx.lineWidth = isSelected ? 2.6 : 1;
  ctx.stroke();

  const centerX = (leftCorner.x + rightCorner.x) / 2;
  const centerY = (topCorner.y + bottomCorner.y) / 2 - hPx;

  if (fac.zone === 'DECORATION') {
    ctx.beginPath();
    ctx.arc(centerX, centerY - 8 * camera.zoom, 13 * camera.zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#2e7d47';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centerX - 4 * camera.zoom, centerY - 11 * camera.zoom, 9 * camera.zoom, 0, Math.PI * 2);
    ctx.fillStyle = '#48a864';
    ctx.fill();
    return;
  }

  if (fac.zone === 'STRENGTH') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2 * camera.zoom;
    ctx.beginPath();
    ctx.moveTo(centerX - 8 * camera.zoom, centerY - 7 * camera.zoom);
    ctx.lineTo(centerX - 8 * camera.zoom, centerY - 20 * camera.zoom);
    ctx.lineTo(centerX + 8 * camera.zoom, centerY - 20 * camera.zoom);
    ctx.lineTo(centerX + 8 * camera.zoom, centerY - 7 * camera.zoom);
    ctx.stroke();
  }

  ctx.font = `600 ${Math.max(10, Math.round(10.5 * camera.zoom))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, centerX, centerY);

  if (fac.maxCapacity > 0) {
    ctx.font = `700 ${Math.max(8, Math.round(9.5 * camera.zoom))}px system-ui, sans-serif`;
    ctx.fillStyle = fac.queueAgentIds.length > 0 ? '#fecdd3' : '#d1fae5';
    ctx.fillText(
      `${fac.occupantAgentIds.length}/${fac.maxCapacity}`,
      centerX,
      centerY + 11 * camera.zoom
    );
  }

  const hasPositiveSynergy =
    fac.spatialSynergy.conversionBonusPct > 0 ||
    fac.spatialSynergy.recoveryBonusPct > 0;
  const hasPenalty = fac.spatialSynergy.aestheticPenaltyPct < 0;

  if (hasPositiveSynergy || hasPenalty) {
    ctx.font = `700 ${Math.max(9, Math.round(10 * camera.zoom))}px system-ui, sans-serif`;
    ctx.fillStyle = hasPenalty ? '#ffe4e6' : '#fef3c7';
    ctx.fillText(
      hasPenalty ? '⚠ -20%' : '★ Sinergi',
      centerX,
      centerY - 13 * camera.zoom
    );
  }
}

function drawPathLaneDividers(
  ctx: CanvasRenderingContext2D,
  tile: GridTile,
  grid: readonly (readonly GridTile[])[],
  topVertex: ScreenPoint,
  tileW: number,
  tileH: number,
  zoom: number
): void {
  const { col, row } = tile.coord;
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  const cx = topVertex.x;
  const cy = topVertex.y + halfH;

  const isPathAt = (c: number, r: number): boolean =>
    r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c].terrain === 'PATH';

  const hasN = isPathAt(col, row - 1);
  const hasE = isPathAt(col + 1, row);
  const hasS = isPathAt(col, row + 1);
  const hasW = isPathAt(col - 1, row);

  ctx.save();
  ctx.strokeStyle = 'rgba(128, 106, 76, 0.56)';
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  ctx.setLineDash([Math.max(2, 4 * zoom), Math.max(2, 3.5 * zoom)]);

  ctx.beginPath();
  if (hasN) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(topVertex.x + halfW * 0.5, topVertex.y + halfH * 0.5);
  }
  if (hasE) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(topVertex.x + halfW * 0.5, topVertex.y + halfH * 1.5);
  }
  if (hasS) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(topVertex.x - halfW * 0.5, topVertex.y + halfH * 1.5);
  }
  if (hasW) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(topVertex.x - halfW * 0.5, topVertex.y + halfH * 0.5);
  }
  ctx.stroke();

  // Jika persimpangan/belokan memiliki lebih dari 2 cabang atau 1 cabang buntu, gambar titik hub kecil
  const branchCount = [hasN, hasE, hasS, hasW].filter(Boolean).length;
  if (branchCount === 1 || branchCount >= 3) {
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.2, 1.8 * zoom), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(128, 106, 76, 0.52)';
    ctx.fill();
  }
  ctx.restore();
}

function drawVisitorBubble(
  ctx: CanvasRenderingContext2D,
  agent: VisitorAgent,
  facilities: Record<string, FacilityInstance>,
  camera: IsoCamera,
  config: Readonly<GridSystemConfig>,
  pose?: VisitorRenderPose
): void {
  const halfH = (config.isometricTile.tileHeightPx * camera.zoom) / 2;
  let drawCol = pose ? pose.col : agent.currentTile.col;
  let drawRow = pose ? pose.row : agent.currentTile.row;
  let screenDirX = pose ? pose.facingDirX : 1;

  if (!pose) {
    if (
      (agent.state === 'ENTERING' ||
        agent.state === 'SEEKING_SERVICE' ||
        agent.state === 'LEAVING') &&
      agent.pathQueue.length > 0
    ) {
      const nextStep = agent.pathQueue[0];
      const dCol = nextStep.col - drawCol;
      const dRow = nextStep.row - drawRow;
      screenDirX = dCol - dRow >= -0.05 ? 1 : -1;
      drawCol += dCol * agent.subTileProgress;
      drawRow += dRow * agent.subTileProgress;
    } else if (
      (agent.state === 'WORKOUT' || agent.state === 'CONSUMING') &&
      agent.targetFacilityId &&
      facilities[agent.targetFacilityId]
    ) {
      const f = facilities[agent.targetFacilityId];
      drawCol = f.origin.col + f.footprint.width * 0.55;
      drawRow = f.origin.row + f.footprint.height * 0.55;
    }
  }

  const pt = gridToIsoScreen({ col: drawCol, row: drawRow }, camera, config);
  const isMoving = pose
    ? pose.isMoving
    : agent.state === 'ENTERING' ||
      agent.state === 'SEEKING_SERVICE' ||
      agent.state === 'LEAVING';
  const isWorkingOut = pose ? pose.isWorkingOut : agent.state === 'WORKOUT';
  const walkPhase = pose ? pose.walkPhase : 0;

  const bounce = isWorkingOut
    ? Math.abs(Math.sin(walkPhase)) * 3.8 * camera.zoom
    : isMoving
      ? Math.abs(Math.sin(walkPhase)) * 2.0 * camera.zoom
      : 0;
  const strideTilt = isMoving
    ? Math.sin(walkPhase) * 0.055
    : isWorkingOut
      ? Math.sin(walkPhase) * 0.04
      : 0;
  const shadowScale = 1 - Math.min(0.18, (bounce / Math.max(1, 5 * camera.zoom)) * 0.16);
  const radius = Math.max(4.5, 6 * camera.zoom);

  ctx.beginPath();
  ctx.ellipse(
    pt.x,
    pt.y + halfH + 2 * camera.zoom,
    radius * 1.15 * shadowScale,
    radius * 0.5 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fill();

  const charSpritePath = VISITOR_SPRITE_PATHS[agent.segment];
  const charImg = charSpritePath ? getLoadedSprite(charSpritePath) : null;

  if (charImg) {
    const charH = Math.max(18, 28 * camera.zoom);
    const charW = charH * (charImg.naturalWidth / charImg.naturalHeight);
    const footY = pt.y + halfH + 2 * camera.zoom - bounce;

    ctx.save();
    ctx.translate(pt.x, footY);
    if (screenDirX < 0) {
      ctx.scale(-1, 1);
    }
    if (strideTilt !== 0) {
      ctx.rotate(strideTilt);
    }
    ctx.drawImage(charImg, -charW / 2, -charH, charW, charH);
    ctx.restore();

    if (agent.moveSpeedMultiplier > 1.05) {
      ctx.beginPath();
      ctx.arc(
        pt.x + charW * 0.35,
        footY - charH * 0.9,
        3.2 * camera.zoom,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    return;
  }

  ctx.beginPath();
  ctx.arc(pt.x, pt.y + halfH - radius - bounce, radius, 0, Math.PI * 2);
  ctx.fillStyle =
    SEGMENT_COLORS[agent.segment] ??
    (ECONOMY_CONFIG.visitorSegments[agent.segment] ? '#0f172a' : '#0f172a');
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (agent.moveSpeedMultiplier > 1.05) {
    ctx.beginPath();
    ctx.arc(
      pt.x + radius * 0.85,
      pt.y + halfH - radius * 1.85 - bounce,
      3 * camera.zoom,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
  }
}

function computeVisibleTileRange(
  grid: readonly (readonly GridTile[])[],
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  config: Readonly<GridSystemConfig>
): { minCol: number; maxCol: number; minRow: number; maxRow: number } {
  const height = grid.length;
  const width = height > 0 ? grid[0].length : 0;
  if (width === 0 || height === 0) {
    return { minCol: 0, maxCol: -1, minRow: 0, maxRow: -1 };
  }

  const corners = [
    isoScreenToGrid({ x: 0, y: 0 }, camera, config),
    isoScreenToGrid({ x: canvasW, y: 0 }, camera, config),
    isoScreenToGrid({ x: 0, y: canvasH }, camera, config),
    isoScreenToGrid({ x: canvasW, y: canvasH }, camera, config),
  ];

  let minCol = Number.POSITIVE_INFINITY;
  let maxCol = Number.NEGATIVE_INFINITY;
  let minRow = Number.POSITIVE_INFINITY;
  let maxRow = Number.NEGATIVE_INFINITY;

  for (const c of corners) {
    if (c.col < minCol) minCol = c.col;
    if (c.col > maxCol) maxCol = c.col;
    if (c.row < minRow) minRow = c.row;
    if (c.row > maxRow) maxRow = c.row;
  }

  return {
    minCol: Math.max(0, minCol - 3),
    maxCol: Math.min(width - 1, maxCol + 3),
    minRow: Math.max(0, minRow - 3),
    maxRow: Math.min(height - 1, maxRow + 3),
  };
}

function drawFlowingRiverEffects(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  topVertex: ScreenPoint,
  tileW: number,
  tileH: number,
  nowSec: number,
  zoom: number
): void {
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  const cx = topVertex.x;
  const cy = topVertex.y + halfH;
  const flowPhase = (nowSec * 0.85 + col * 0.25 + row * 0.15) % 1;
  const offset = (flowPhase - 0.5) * halfW * 0.65;

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + 0.14 * Math.sin(nowSec * 2.4 + col + row)})`;
  ctx.lineWidth = Math.max(1, 1.3 * zoom);
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(cx - halfW * 0.26 + offset * 0.6, cy - halfH * 0.14 + offset * 0.3);
  ctx.quadraticCurveTo(
    cx + offset * 0.6,
    cy - halfH * 0.24 + offset * 0.3,
    cx + halfW * 0.22 + offset * 0.6,
    cy + halfH * 0.06 + offset * 0.3
  );
  ctx.stroke();
  ctx.restore();
}

export function renderValleyIsometricFrame(
  ctx: CanvasRenderingContext2D,
  scene: RendererSceneState,
  logicalWidth?: number,
  logicalHeight?: number,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): void {
  preloadCanvasSprites();
  const canvasW = logicalWidth ?? ctx.canvas.width;
  const canvasH = logicalHeight ?? ctx.canvas.height;
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.fillStyle = config.palette.background;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const scaledTileW = config.isometricTile.tileWidthPx * scene.camera.zoom;
  const scaledTileH = config.isometricTile.tileHeightPx * scene.camera.zoom;
  const nowSec = Date.now() * 0.001;
  const isBuildMode = Boolean(scene.buildGhost);

  const grassImgA = getLoadedSprite(TERRAIN_SPRITE_PATHS.grassA);
  const grassImgB = getLoadedSprite(TERRAIN_SPRITE_PATHS.grassB);
  const riverImgA = getLoadedSprite(TERRAIN_SPRITE_PATHS.riverA);
  const riverImgB = getLoadedSprite(TERRAIN_SPRITE_PATHS.riverB);

  const vis = computeVisibleTileRange(
    scene.grid,
    scene.camera,
    canvasW,
    canvasH,
    config
  );

  // Overdraw tipis (~2.5%) agar tile rumput & sungai menyambung tanpa celah garis rambut
  const tilePadW = scaledTileW * 1.028;
  const tilePadH = scaledTileH * 1.028;
  const padOffsetX = (tilePadW - scaledTileW) / 2;
  const padOffsetY = (tilePadH - scaledTileH) / 2;

  for (let row = vis.minRow; row <= vis.maxRow; row++) {
    for (let col = vis.minCol; col <= vis.maxCol; col++) {
      const tile = scene.grid[row][col];
      const topVertex = gridToIsoScreen(tile.coord, scene.camera, config);

      if (tile.terrain === 'GRASS') {
        const hash = Math.abs((col * 73856093) ^ (row * 19349663)) % 10;
        const gImg = hash < 2 && grassImgB ? grassImgB : grassImgA;
        if (gImg) {
          ctx.drawImage(
            gImg,
            topVertex.x - scaledTileW / 2 - padOffsetX,
            topVertex.y - padOffsetY,
            tilePadW,
            tilePadH
          );
          if (isBuildMode) {
            drawDiamondTile(
              ctx,
              topVertex,
              scaledTileW,
              scaledTileH,
              'rgba(0, 0, 0, 0)',
              'rgba(255, 255, 255, 0.22)',
              0.8
            );
          }
        } else {
          const fill =
            (row + col) % 2 === 0
              ? config.palette.grassEven
              : config.palette.grassOdd;
          drawDiamondTile(
            ctx,
            topVertex,
            scaledTileW,
            scaledTileH,
            fill,
            isBuildMode ? config.palette.gridLine : fill,
            isBuildMode ? 1 : 0.4
          );
        }
      } else if (tile.terrain === 'RIVER') {
        const rImg = (col + row) % 2 === 0 ? riverImgA : (riverImgB ?? riverImgA);
        if (rImg) {
          ctx.drawImage(
            rImg,
            topVertex.x - scaledTileW / 2 - padOffsetX,
            topVertex.y - padOffsetY,
            tilePadW,
            tilePadH
          );
          drawFlowingRiverEffects(
            ctx,
            col,
            row,
            topVertex,
            scaledTileW,
            scaledTileH,
            nowSec,
            scene.camera.zoom
          );
        } else {
          const wave = Math.sin(nowSec * 2.2 + col * 0.6 + row) > 0.35;
          drawDiamondTile(
            ctx,
            topVertex,
            scaledTileW,
            scaledTileH,
            wave ? config.palette.riverRipple : config.palette.riverFill,
            'rgba(255, 255, 255, 0.22)',
            1
          );
        }
      } else {
        drawDiamondTile(
          ctx,
          topVertex,
          scaledTileW,
          scaledTileH,
          config.palette.pathFill,
          config.palette.pathBorder,
          1
        );
        drawPathLaneDividers(
          ctx,
          tile,
          scene.grid,
          topVertex,
          scaledTileW,
          scaledTileH,
          scene.camera.zoom
        );
      }
    }
  }

  // Sprite & Label Gerbang Lembah
  const gatePt = gridToIsoScreen(
    config.initialLayout.entryGate,
    scene.camera,
    config
  );
  const gateImg = getLoadedSprite(VALLEY_GATE_SPRITE_PATH);
  if (gateImg) {
    const drawW = scaledTileW * 1.06;
    const drawH = drawW * (gateImg.naturalHeight / gateImg.naturalWidth);
    const drawX = gatePt.x - drawW / 2;
    const drawY = gatePt.y + scaledTileH + 3 * scene.camera.zoom - drawH;
    ctx.drawImage(gateImg, drawX, drawY, drawW, drawH);
  }
  ctx.font = `700 ${Math.max(9, Math.round(10 * scene.camera.zoom))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.fillText(
    'GERBANG LEMBAH',
    gatePt.x,
    gatePt.y + scaledTileH + 12 * scene.camera.zoom
  );

  // Highlight Kursor Pembangunan
  if (scene.buildGhost && scene.buildGhost.hoverCoord) {
    const { preset, isPathTool, hoverCoord } = scene.buildGhost;
    if (isPathTool) {
      const valid =
        isWithinGridBounds(hoverCoord, scene.grid) &&
        scene.grid[hoverCoord.row][hoverCoord.col].terrain === 'GRASS' &&
        scene.grid[hoverCoord.row][hoverCoord.col].occupiedByFacilityId === null;
      const topVertex = gridToIsoScreen(hoverCoord, scene.camera, config);
      drawDiamondTile(
        ctx,
        topVertex,
        scaledTileW,
        scaledTileH,
        valid
          ? config.palette.validPlacementFill
          : config.palette.invalidPlacementFill,
        valid
          ? config.palette.validPlacementStroke
          : config.palette.invalidPlacementStroke,
        2
      );
    } else if (preset) {
      const validation = validateFacilityPlacement(
        scene.grid,
        hoverCoord,
        preset.footprint
      );
      const highlightFill = validation.isValid
        ? config.palette.validPlacementFill
        : config.palette.invalidPlacementFill;
      const highlightStroke = validation.isValid
        ? config.palette.validPlacementStroke
        : config.palette.invalidPlacementStroke;

      for (const coord of getFootprintTiles(hoverCoord, preset.footprint)) {
        if (!isWithinGridBounds(coord, scene.grid)) continue;
        const topVertex = gridToIsoScreen(coord, scene.camera, config);
        drawDiamondTile(
          ctx,
          topVertex,
          scaledTileW,
          scaledTileH,
          highlightFill,
          highlightStroke,
          2
        );
      }
    }
  }

  // Bangunan (Painter's Algorithm)
  const sortedFacilities = Object.values(scene.facilities).sort((a, b) => {
    const depthA =
      a.origin.col + a.footprint.width + (a.origin.row + a.footprint.height);
    const depthB =
      b.origin.col + b.footprint.width + (b.origin.row + b.footprint.height);
    return depthA - depthB;
  });

  for (const fac of sortedFacilities) {
    const preset = config.sampleFacilities[fac.definitionId];
    const elevationPx = preset?.elevationPx ?? 18;
    const roofColor = preset?.roofColor ?? '#6c8ebf';
    const shortName = preset?.displayName.split(' ')[0] ?? fac.zone;

    drawIsometricBuildingPrism(
      ctx,
      fac,
      fac.origin,
      fac.footprint,
      elevationPx,
      roofColor,
      scene.camera,
      fac.id === scene.selectedFacilityId,
      `${shortName} L${fac.level}`,
      config
    );
  }

  // Pengunjung (diurutkan dengan kedalaman kontinu termasuk posisi jalur kanan-kiri)
  if (scene.visitors) {
    const poses = scene.visitorPoses;
    const sortedVisitors = Object.values(scene.visitors).sort((a, b) => {
      const pa = poses?.[a.id];
      const pb = poses?.[b.id];
      const depthA = pa ? pa.col + pa.row : a.currentTile.col + a.currentTile.row;
      const depthB = pb ? pb.col + pb.row : b.currentTile.col + b.currentTile.row;
      return depthA - depthB;
    });
    for (const agent of sortedVisitors) {
      drawVisitorBubble(
        ctx,
        agent,
        scene.facilities,
        scene.camera,
        config,
        poses?.[agent.id]
      );
    }
  }

  // Teks Melayang (+Koin / Sinergi)
  if (scene.floatingTexts) {
    for (const ft of scene.floatingTexts) {
      const progress = Math.min(1, ft.ageSec / Math.max(0.1, ft.lifeSec));
      const pt = gridToIsoScreen(ft.coord, scene.camera, config);
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pt.x, pt.y - 18 - progress * 24);
      ctx.restore();
    }
  }
}

export function attachValleyCanvasInteractions(
  canvas: HTMLCanvasElement,
  getScene: () => RendererSceneState,
  updateHoverCoord: (coord: GridCoord | null) => void,
  callbacks: CanvasInteractionCallbacks,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): () => void {
  const getCanvasLocalPoint = (event: MouseEvent): ScreenPoint => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handleMouseMove = (event: MouseEvent): void => {
    const scene = getScene();
    const localPt = getCanvasLocalPoint(event);
    const rawCoord = isoScreenToGrid(localPt, scene.camera, config);
    const validCoord = isWithinGridBounds(rawCoord, scene.grid)
      ? rawCoord
      : null;

    updateHoverCoord(validCoord);

    if (scene.buildGhost?.preset && callbacks.onHoverPreviewChange) {
      if (!validCoord) {
        callbacks.onHoverPreviewChange({
          hoverCoord: null,
          validation: null,
          previewSynergy: null,
        });
        return;
      }

      const validation = validateFacilityPlacement(
        scene.grid,
        validCoord,
        scene.buildGhost.preset.footprint
      );

      const previewSynergy = validation.isValid
        ? calculateSpatialBonus(
            scene.grid,
            {
              id: '__PREVIEW__',
              zone: scene.buildGhost.preset.zone,
              origin: validCoord,
              footprint: scene.buildGhost.preset.footprint,
              exitTile: validation.suggestedExitTile ?? validCoord,
            },
            scene.facilities,
            config
          )
        : null;

      callbacks.onHoverPreviewChange({
        hoverCoord: validCoord,
        validation,
        previewSynergy,
      });
    }
  };

  const handleClick = (event: MouseEvent): void => {
    const scene = getScene();
    const localPt = getCanvasLocalPoint(event);
    const clickedCoord = isoScreenToGrid(localPt, scene.camera, config);

    if (!isWithinGridBounds(clickedCoord, scene.grid)) {
      callbacks.onInspectFacility?.(null);
      return;
    }

    if (scene.buildGhost) {
      if (scene.buildGhost.isPathTool) {
        callbacks.onConfirmPathTile?.(clickedCoord);
        return;
      }
      if (scene.buildGhost.preset) {
        const validation = validateFacilityPlacement(
          scene.grid,
          clickedCoord,
          scene.buildGhost.preset.footprint
        );
        if (validation.isValid) {
          callbacks.onConfirmPlacement?.(
            clickedCoord,
            scene.buildGhost.preset,
            validation
          );
        }
      }
      return;
    }

    const clickedTile = scene.grid[clickedCoord.row][clickedCoord.col];
    if (clickedTile.occupiedByFacilityId) {
      const targetFacility =
        scene.facilities[clickedTile.occupiedByFacilityId] ?? null;
      callbacks.onInspectFacility?.(targetFacility);
    } else {
      callbacks.onInspectFacility?.(null);
    }
  };

  canvas.addEventListener('mousemove', handleMouseMove);
  canvas.addEventListener('click', handleClick);

  return () => {
    canvas.removeEventListener('mousemove', handleMouseMove);
    canvas.removeEventListener('click', handleClick);
  };
}
