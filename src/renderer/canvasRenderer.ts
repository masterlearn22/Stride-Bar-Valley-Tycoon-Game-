// Target Path: src/renderer/canvasRenderer.ts
// Renderer HTML5 Canvas 2D Isometric untuk peta 24x24 Stride & Bar Valley.
// Merender terrain (rumput, sungai tepi lembah, jalan setapak), highlight pembangunan hijau/merah,
// bangunan multi-tile dengan Painter's Algorithm, serta karakter pengunjung (VisitorAgent) yang bergerak halus.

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

function drawVisitorBubble(
  ctx: CanvasRenderingContext2D,
  agent: VisitorAgent,
  facilities: Record<string, FacilityInstance>,
  camera: IsoCamera,
  config: Readonly<GridSystemConfig>
): void {
  const halfH = (config.isometricTile.tileHeightPx * camera.zoom) / 2;
  let drawCol = agent.currentTile.col;
  let drawRow = agent.currentTile.row;

  if (
    (agent.state === 'ENTERING' ||
      agent.state === 'SEEKING_SERVICE' ||
      agent.state === 'LEAVING') &&
    agent.pathQueue.length > 0
  ) {
    const nextStep = agent.pathQueue[0];
    drawCol += (nextStep.col - drawCol) * agent.subTileProgress;
    drawRow += (nextStep.row - drawRow) * agent.subTileProgress;
  } else if (
    (agent.state === 'WORKOUT' || agent.state === 'CONSUMING') &&
    agent.targetFacilityId &&
    facilities[agent.targetFacilityId]
  ) {
    const f = facilities[agent.targetFacilityId];
    drawCol = f.origin.col + f.footprint.width * 0.45;
    drawRow = f.origin.row + f.footprint.height * 0.45;
  }

  const pt = gridToIsoScreen({ col: drawCol, row: drawRow }, camera, config);
  const bounce =
    agent.state === 'WORKOUT'
      ? Math.abs(Math.sin(Date.now() * 0.008)) * 5 * camera.zoom
      : 0;
  const radius = Math.max(4.5, 6 * camera.zoom);

  ctx.beginPath();
  ctx.ellipse(
    pt.x,
    pt.y + halfH + 2 * camera.zoom,
    radius * 0.9,
    radius * 0.45,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.fill();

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

export function renderValleyIsometricFrame(
  ctx: CanvasRenderingContext2D,
  scene: RendererSceneState,
  logicalWidth?: number,
  logicalHeight?: number,
  config: Readonly<GridSystemConfig> = GRID_CONFIG
): void {
  const canvasW = logicalWidth ?? ctx.canvas.width;
  const canvasH = logicalHeight ?? ctx.canvas.height;
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = config.palette.background;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const scaledTileW = config.isometricTile.tileWidthPx * scene.camera.zoom;
  const scaledTileH = config.isometricTile.tileHeightPx * scene.camera.zoom;
  const nowSec = Date.now() * 0.001;

  for (let row = 0; row < scene.grid.length; row++) {
    for (let col = 0; col < scene.grid[row].length; col++) {
      const tile = scene.grid[row][col];
      const topVertex = gridToIsoScreen(tile.coord, scene.camera, config);

      let fill: string =
        (row + col) % 2 === 0
          ? config.palette.grassEven
          : config.palette.grassOdd;
      let stroke: string = config.palette.gridLine;

      if (tile.terrain === 'RIVER') {
        const wave = Math.sin(nowSec * 2.2 + col * 0.6 + row) > 0.35;
        fill = wave ? config.palette.riverRipple : config.palette.riverFill;
        stroke = 'rgba(255, 255, 255, 0.22)';
      } else if (tile.terrain === 'PATH') {
        fill = config.palette.pathFill;
        stroke = config.palette.pathBorder;
      }

      drawDiamondTile(ctx, topVertex, scaledTileW, scaledTileH, fill, stroke, 1);
    }
  }

  // Label Gerbang Lembah
  const gatePt = gridToIsoScreen(
    config.initialLayout.entryGate,
    scene.camera,
    config
  );
  ctx.font = `700 ${Math.max(9, Math.round(10 * scene.camera.zoom))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.fillText(
    'GERBANG LEMBAH',
    gatePt.x,
    gatePt.y + scaledTileH + 11 * scene.camera.zoom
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

  // Pengunjung
  if (scene.visitors) {
    const sortedVisitors = Object.values(scene.visitors).sort(
      (a, b) =>
        a.currentTile.col +
        a.currentTile.row -
        (b.currentTile.col + b.currentTile.row)
    );
    for (const agent of sortedVisitors) {
      drawVisitorBubble(ctx, agent, scene.facilities, scene.camera, config);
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
