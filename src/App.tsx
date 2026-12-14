// Target Path: src/App.tsx
// Root aplikasi React Stride & Bar Valley yang menyatukan Canvas 2D Isometric,
// simulation loop (1x / 2x + lompat hari), penyimpanan offline IndexedDB/localStorage,
// serta seluruh komponen HUD dan modal.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ECONOMY_CONFIG } from './config/economyConfig';
import { FacilityFootprintPreset, GRID_CONFIG } from './config/gridConfig';
import {
  ActiveWeekendEventDetailed,
  startWeekendEvent,
  WeekendEventSummaryReport,
} from './engine/eventManager';
import { runSingleSimulationTick } from './engine/simulationLoop';
import {
  buildNewFacilityAction,
  buildWalkwayPathAction,
  createInitialGameState,
  demolishFacilityAction,
  setFacilityPriceAction,
  upgradeFacilityAction,
} from './engine/stateManager';
import {
  IsoCamera,
  isoScreenToGrid,
  renderValleyIsometricFrame,
} from './renderer/canvasRenderer';
import {
  clearLocalGameSave,
  loadGameStateLocally,
  saveGameStateLocally,
} from './storage/localStore';
import { applyOfflineProgressToLoadedState } from './storage/offlineCalculator';
import { GameState, GridCoord, SimSpeed, WeekendEventId } from './types/gameTypes';
import { BottomBuildDrawer } from './ui/BottomBuildDrawer';
import { FacilityInspectPanel } from './ui/FacilityInspectPanel';
import { FinancialReportModal } from './ui/FinancialReportModal';
import { TopHudBar } from './ui/TopHudBar';
import { WarehouseModal } from './ui/WarehouseModal';
import { WeekendEventModal } from './ui/WeekendEventModal';
import { upgradeWarehouseStorage } from './engine/productionSystem';

export const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState()
  );
  const [detailedEvent, setDetailedEvent] =
    useState<ActiveWeekendEventDetailed | null>(null);
  const [eventModalMode, setEventModalMode] = useState<
    'CLOSED' | 'PICK_EVENT' | 'SUMMARY_REPORT'
  >('CLOSED');
  const [lastEventSummary, setLastEventSummary] =
    useState<WeekendEventSummaryReport | null>(null);

  const [selectedBuildPreset, setSelectedBuildPreset] =
    useState<FacilityFootprintPreset | null>(null);
  const [isPathBuildMode, setIsPathBuildMode] = useState<boolean>(false);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(
    null
  );

  const [isWarehouseOpen, setIsWarehouseOpen] = useState<boolean>(false);
  const [isFinanceOpen, setIsFinanceOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(gameState);
  const detailedEventRef = useRef<ActiveWeekendEventDetailed | null>(
    detailedEvent
  );
  const hoverCoordRef = useRef<GridCoord | null>(null);
  const cameraRef = useRef<IsoCamera>({
    originX: typeof window !== 'undefined' ? Math.round(window.innerWidth / 2) : 640,
    originY: 96,
    zoom: typeof window !== 'undefined' && window.innerWidth < 680 ? 0.75 : 1.0,
  });
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
  });

  stateRef.current = gameState;
  detailedEventRef.current = detailedEvent;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Load save data lokal & kalkulasi Offline Progress saat pertama kali aplikasi dibuka
  useEffect(() => {
    let cancelled = false;
    loadGameStateLocally().then((saved) => {
      if (cancelled || !saved) return;
      const { state: withOffline, offlineReport } =
        applyOfflineProgressToLoadedState(saved, Date.now());
      setGameState(withOffline);
      if (offlineReport && Math.abs(offlineReport.netCashEarned) >= 1) {
        const sign = offlineReport.netCashEarned >= 0 ? '+' : '';
        const mins = Math.round(offlineReport.cappedElapsedSec / 60);
        showToast(
          `Pendapatan Offline (${mins} menit @ 60%): ${sign}${Math.round(
            offlineReport.netCashEarned
          )} koin`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Loop Simulasi Tick (1x = 1000ms, 2x = 500ms)
  useEffect(() => {
    if (gameState.simSpeed === 0) return;
    const intervalMs = gameState.simSpeed === 2 ? 500 : 1000;

    const id = window.setInterval(() => {
      const outcome = runSingleSimulationTick(
        stateRef.current,
        detailedEventRef.current
      );
      setGameState(outcome.state);
      setDetailedEvent(outcome.activeDetailedEvent);

      if (outcome.completedEventSummary) {
        setLastEventSummary(outcome.completedEventSummary);
        setEventModalMode('SUMMARY_REPORT');
      }
      if (outcome.dayJustEndedLedger) {
        saveGameStateLocally(outcome.state);
      }
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [gameState.simSpeed]);

  // Loop Render 60 FPS HTML5 Canvas Isometric
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);

    let rafId = 0;
    const renderLoop = () => {
      const buildGhost =
        selectedBuildPreset || isPathBuildMode
          ? {
              preset: selectedBuildPreset,
              isPathTool: isPathBuildMode,
              hoverCoord: hoverCoordRef.current,
            }
          : null;

      renderValleyIsometricFrame(
        ctx,
        {
          grid: stateRef.current.grid,
          facilities: stateRef.current.facilities,
          visitors: stateRef.current.visitors,
          camera: cameraRef.current,
          selectedFacilityId,
          buildGhost,
        },
        window.innerWidth,
        window.innerHeight
      );
      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener('resize', syncCanvasSize);
      window.cancelAnimationFrame(rafId);
    };
  }, [selectedBuildPreset, isPathBuildMode, selectedFacilityId]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.originX,
      camY: cameraRef.current.originY,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    hoverCoordRef.current = isoScreenToGrid(
      { x: e.clientX - rect.left, y: e.clientY - rect.top },
      cameraRef.current
    );

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        cameraRef.current = {
          ...cameraRef.current,
          originX: dragRef.current.camX + dx,
          originY: dragRef.current.camY + dy,
        };
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const coord = isoScreenToGrid(
      { x: e.clientX - rect.left, y: e.clientY - rect.top },
      cameraRef.current
    );

    if (
      coord.row < 0 ||
      coord.row >= gameState.gridHeight ||
      coord.col < 0 ||
      coord.col >= gameState.gridWidth
    ) {
      setSelectedFacilityId(null);
      return;
    }

    if (isPathBuildMode) {
      const res = buildWalkwayPathAction(gameState, coord);
      showToast(res.message);
      if (res.success) {
        setGameState(res.state);
        saveGameStateLocally(res.state);
      }
      return;
    }

    if (selectedBuildPreset) {
      const res = buildNewFacilityAction(gameState, selectedBuildPreset, coord);
      showToast(res.message);
      if (res.success) {
        setGameState(res.state);
        setSelectedBuildPreset(null);
        setSelectedFacilityId(res.newFacilityId);
        saveGameStateLocally(res.state);
      }
      return;
    }

    const tile = gameState.grid[coord.row][coord.col];
    setSelectedFacilityId(tile.occupiedByFacilityId);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    cameraRef.current = {
      ...cameraRef.current,
      zoom: Math.min(1.6, Math.max(0.5, Number((cameraRef.current.zoom + delta).toFixed(2)))),
    };
  };

  const handleFastForwardOneDay = () => {
    let curState = gameState;
    let curEvent = detailedEvent;
    let summary: WeekendEventSummaryReport | null = null;
    const remaining = Math.max(
      1,
      ECONOMY_CONFIG.time.ticksPerGameDay - curState.dayTickElapsed
    );

    for (let i = 0; i < remaining; i++) {
      const out = runSingleSimulationTick(curState, curEvent);
      curState = out.state;
      curEvent = out.activeDetailedEvent;
      if (out.completedEventSummary) {
        summary = out.completedEventSummary;
      }
    }

    setGameState(curState);
    setDetailedEvent(curEvent);
    saveGameStateLocally(curState);
    if (summary) {
      setLastEventSummary(summary);
      setEventModalMode('SUMMARY_REPORT');
    } else {
      showToast(`Memasuki Hari ke-${curState.dayNumber}!`);
    }
  };

  const handleStartWeekendEvent = (eventId: WeekendEventId) => {
    const started = startWeekendEvent(eventId);
    setDetailedEvent(started);
    setGameState((prev) => ({
      ...prev,
      weekendEventReady: false,
      activeEvent: started,
    }));
    setEventModalMode('CLOSED');
    showToast('Acara dimulai! Kedatangan pengunjung naik 2.5x selama 120 detik.');
  };

  const inspectedFacility = selectedFacilityId
    ? gameState.facilities[selectedFacilityId] ?? null
    : null;
  const inspectedPreset = inspectedFacility
    ? GRID_CONFIG.sampleFacilities[inspectedFacility.definitionId] ?? null
    : null;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#e9f0e6]">
      {/* Lapisan Canvas 2D Isometric */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onWheel={handleWheel}
        className={`absolute inset-0 w-full h-full touch-none ${
          selectedBuildPreset || isPathBuildMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Lapisan Top HUD + Tombol Akses Cepat Gudang, Laporan, & Jalan */}
      <div className="relative z-20 flex flex-col items-center">
        <TopHudBar
          cash={gameState.cash}
          netCashFlowPerMin={gameState.rollingNetCashPerMin}
          activeVisitorCount={Object.keys(gameState.visitors).length}
          aestheticScore={gameState.globalAestheticScore}
          dayNumber={gameState.dayNumber}
          dayTickElapsed={gameState.dayTickElapsed}
          simSpeed={gameState.simSpeed}
          weekendEventReady={gameState.weekendEventReady}
          activeEvent={gameState.activeEvent}
          onChangeSimSpeed={(spd: SimSpeed) =>
            setGameState((prev) => ({ ...prev, simSpeed: spd }))
          }
          onOpenWeekendEventPicker={() => setEventModalMode('PICK_EVENT')}
        />

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2 px-3">
          <button
            type="button"
            onClick={() => setIsWarehouseOpen(true)}
            className="bg-white/95 border border-slate-200 hover:bg-slate-50 rounded-2xl px-3.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums"
          >
            Gudang ({gameState.warehouse.totalStoredUnits}/
            {gameState.warehouse.storageCap})
          </button>

          <button
            type="button"
            onClick={() => setIsFinanceOpen(true)}
            className="bg-white/95 border border-slate-200 hover:bg-slate-50 rounded-2xl px-3.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            Laporan Keuangan
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedBuildPreset(null);
              setIsPathBuildMode((prev) => !prev);
            }}
            className={`rounded-2xl px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
              isPathBuildMode
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-white/95 border-slate-200 hover:bg-slate-50 text-slate-800'
            }`}
          >
            {isPathBuildMode
              ? 'Selesai Bangun Jalan'
              : `Bangun Jalan (${GRID_CONFIG.pathBuildCost} koin)`}
          </button>

          <button
            type="button"
            onClick={handleFastForwardOneDay}
            className="bg-white/95 border border-slate-200 hover:bg-slate-50 rounded-2xl px-3.5 py-1.5 text-xs font-semibold text-slate-800"
          >
            +1 Hari Cepat
          </button>
        </div>
      </div>

      {/* Panel Inspeksi Bangunan (Kanan) */}
      {inspectedFacility && inspectedPreset && (
        <div className="absolute right-3 top-28 z-30 max-h-[calc(100dvh-230px)] overflow-y-auto rounded-3xl">
          <FacilityInspectPanel
            facility={inspectedFacility}
            preset={inspectedPreset}
            currentCash={gameState.cash}
            onUpgradeFacility={(facId) => {
              const res = upgradeFacilityAction(gameState, facId);
              if (res.success) {
                setGameState(res.state);
                saveGameStateLocally(res.state);
                showToast('Fasilitas berhasil di-upgrade!');
              }
            }}
            onChangeTicketPrice={(facId, price) => {
              setGameState((prev) => setFacilityPriceAction(prev, facId, price));
            }}
            onClose={() => setSelectedFacilityId(null)}
          />
          <div className="mt-1.5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                const res = demolishFacilityAction(
                  gameState,
                  inspectedFacility.id
                );
                if (res.success) {
                  setGameState(res.state);
                  setSelectedFacilityId(null);
                  saveGameStateLocally(res.state);
                  showToast(`Bangunan dibongkar (+${res.refund} koin).`);
                }
              }}
              className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl px-3.5 py-1.5 text-xs font-semibold"
            >
              Bongkar Bangunan (Refund 50%)
            </button>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-48 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-2xl pointer-events-none">
          {toastMessage}
        </div>
      )}

      {/* Bottom Build Drawer */}
      <div className="absolute bottom-0 inset-x-0 z-20">
        <BottomBuildDrawer
          currentCash={gameState.cash}
          catalogPresets={Object.values(GRID_CONFIG.sampleFacilities)}
          activeBuildDefinitionId={selectedBuildPreset?.definitionId ?? null}
          onSelectBuildPreset={(preset) => {
            setIsPathBuildMode(false);
            setSelectedFacilityId(null);
            setSelectedBuildPreset(preset);
          }}
        />
      </div>

      {/* Modal Gudang */}
      {isWarehouseOpen && (
        <WarehouseModal
          warehouse={gameState.warehouse}
          currentCash={gameState.cash}
          onUpgradeWarehouse={() => {
            const res = upgradeWarehouseStorage(
              gameState.warehouse,
              gameState.cash
            );
            if (res.success) {
              const next = {
                ...gameState,
                cash: res.remainingCash,
                warehouse: res.warehouse,
              };
              setGameState(next);
              saveGameStateLocally(next);
              showToast('Kapasitas gudang diperbesar!');
            }
          }}
          onSimulateOneHourOffline={() => {
            const simulated = applyOfflineProgressToLoadedState(
              { ...gameState, lastSavedAt: Date.now() - 3600 * 1000 },
              Date.now()
            );
            setGameState(simulated.state);
            saveGameStateLocally(simulated.state);
            if (simulated.offlineReport) {
              const net = Math.round(simulated.offlineReport.netCashEarned);
              showToast(
                `Simulasi Offline 1 Jam (60%): ${net >= 0 ? '+' : ''}${net} koin`
              );
            }
          }}
          onResetValley={async () => {
            await clearLocalGameSave();
            const fresh = createInitialGameState();
            setGameState(fresh);
            setDetailedEvent(null);
            setSelectedFacilityId(null);
            setIsWarehouseOpen(false);
            showToast('Lembah telah direset ke awal.');
          }}
          onClose={() => setIsWarehouseOpen(false)}
        />
      )}

      {/* Modal Laporan Keuangan */}
      {isFinanceOpen && (
        <FinancialReportModal
          dayNumber={gameState.dayNumber}
          currentDayLedger={gameState.currentDayLedger}
          ledgerHistory={gameState.ledgerHistory}
          facilities={gameState.facilities}
          warehouse={gameState.warehouse}
          onClose={() => setIsFinanceOpen(false)}
        />
      )}

      {/* Modal Weekend Event */}
      {eventModalMode !== 'CLOSED' && (
        <WeekendEventModal
          mode={eventModalMode}
          dayNumber={gameState.dayNumber}
          summaryReport={lastEventSummary}
          onStartEvent={handleStartWeekendEvent}
          onClose={() => setEventModalMode('CLOSED')}
        />
      )}
    </div>
  );
};

export default App;
