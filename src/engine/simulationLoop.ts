// Target Path: src/engine/simulationLoop.ts
// Orkestrator 1 siklus tick penuh (1 tick = 1 detik simulasi) yang menggabungkan:
// economyEngine, productionSystem, visitorAI, dan eventManager sesuai alur data Fase 0.

import { ECONOMY_CONFIG } from '../config/economyConfig';
import {
  ActiveWeekendEventDetailed,
  getEffectiveEventArrivalMultiplier,
  isWeekendEventTriggerDay,
  recordWeekendEventActivity,
  tickWeekendEvent,
  WeekendEventSummaryReport,
} from './eventManager';
import {
  calculateDailyNetCashFlow,
  calculateSegmentArrivalRate,
} from './economyEngine';
import { tickAllProductionFacilities } from './productionSystem';
import { spawnVisitorAgent, tickVisitorAgents } from './visitorAI';
import {
  DailyFinancialLedger,
  FacilityZone,
  GameState,
  VisitorSegmentId,
} from '../types/gameTypes';

let runtimeVisitorSeq = 1000;

export function createEmptyDailyLedger(dayNumber: number): DailyFinancialLedger {
  const emptyZones: Record<FacilityZone, number> = {
    CARDIO: 0,
    STRENGTH: 0,
    AGRICULTURE: 0,
    NUTRITION: 0,
    RECOVERY: 0,
    DECORATION: 0,
  };
  return {
    dayNumber,
    revenueByZone: { ...emptyZones },
    upkeepByZone: { ...emptyZones },
    grossRevenue: 0,
    totalUpkeep: 0,
    netCashFlow: 0,
    estimatedStockoutLoss: 0,
    visitorsServed: 0,
    visitorsDisappointed: 0,
  };
}

export interface SimulationTickOutcome {
  state: GameState;
  activeDetailedEvent: ActiveWeekendEventDetailed | null;
  completedEventSummary: WeekendEventSummaryReport | null;
  dayJustEndedLedger: DailyFinancialLedger | null;
}

/**
 * Menjalankan tepat 1 detik waktu simulasi (1 tick) secara deterministik dan immutable.
 */
export function runSingleSimulationTick(
  prevState: GameState,
  activeDetailedEvent: ActiveWeekendEventDetailed | null,
  randomFn: () => number = Math.random
): SimulationTickOutcome {
  let cash = prevState.cash;
  let reputationScore = prevState.reputationScore;
  let dayNumber = prevState.dayNumber;
  let dayTickElapsed = prevState.dayTickElapsed + 1;
  const tickCount = prevState.tickCount + 1;
  let weekendEventReady = prevState.weekendEventReady;

  // 1. Evaluasi Timer Weekend Event
  const eventStep = tickWeekendEvent(activeDetailedEvent, 1, reputationScore);
  let nextDetailedEvent = eventStep.activeEvent;
  const completedEventSummary = eventStep.completedSummary;
  reputationScore = eventStep.updatedReputationScore;

  // 2. Evaluasi Kedatangan Pengunjung Baru (Elastisitas Harga 3 Segmen)
  let nextVisitors = { ...prevState.visitors };
  const activeVisitorCount = Object.keys(nextVisitors).length;
  const workoutFacilities = Object.values(prevState.facilities).filter(
    (f) => f.zone === 'CARDIO' || f.zone === 'STRENGTH'
  );

  if (activeVisitorCount < 40 && workoutFacilities.length > 0) {
    const eventMult = getEffectiveEventArrivalMultiplier(nextDetailedEvent);
    const repMult = 0.75 + (reputationScore / 100) * 0.6;

    const segments: readonly VisitorSegmentId[] = [
      'BEGINNER',
      'DISTANCE_RUNNER',
      'CALISTHENICS_ATHLETE',
    ];

    for (const segId of segments) {
      const preferredZone =
        ECONOMY_CONFIG.visitorSegments[segId].primaryWorkoutZone;
      const matching = workoutFacilities.filter((f) => f.zone === preferredZone);
      const pool = matching.length > 0 ? matching : workoutFacilities;

      const avgRating =
        pool.reduce((s, f) => s + f.rating * (1 + 0.08 * (f.level - 1)), 0) /
        pool.length;
      const avgPrice =
        pool.reduce((s, f) => s + f.ticketPrice, 0) / pool.length;

      const arrivalRate = calculateSegmentArrivalRate({
        segmentId: segId,
        facilityRating: avgRating,
        ticketPrice: Math.max(1, avgPrice),
        demandMultiplier: eventMult * repMult,
      });

      // Skala arrivalRate siklus ke probabilitas spawn per detik
      const spawnProbability = Math.min(0.75, arrivalRate * 0.045);
      if (randomFn() < spawnProbability) {
        runtimeVisitorSeq += 1;
        const agent = spawnVisitorAgent({
          id: `vis-${runtimeVisitorSeq}`,
          segment: segId,
          entryGateTile: prevState.entryGateTile,
          grid: prevState.grid,
          facilities: prevState.facilities,
        });
        if (agent) {
          nextVisitors[agent.id] = agent;
        }
      }
    }
  }

  // 3. Rantai Produksi Agrikultur & Dapur Nutrisi
  const prodStep = tickAllProductionFacilities(
    prevState.facilities,
    prevState.warehouse,
    1
  );

  // 4. Pergerakan A* & FSM Pengunjung
  const visitorStep = tickVisitorAgents({
    grid: prevState.grid,
    visitors: nextVisitors,
    facilities: prodStep.facilities,
    warehouse: prodStep.warehouse,
    exitGateTile: prevState.exitGateTile,
    dtSec: 1,
  });

  nextVisitors = visitorStep.visitors;
  const nextFacilities = visitorStep.facilities;
  const nextWarehouse = visitorStep.warehouse;

  // 5. Pencatatan Pendapatan & Buku Kas Harian
  cash += visitorStep.totalRevenueEarned;
  const nextLedger: DailyFinancialLedger = {
    ...prevState.currentDayLedger,
    revenueByZone: { ...prevState.currentDayLedger.revenueByZone },
    upkeepByZone: { ...prevState.currentDayLedger.upkeepByZone },
  };

  for (const [zoneKey, rev] of Object.entries(visitorStep.revenueEarnedByZone)) {
    const z = zoneKey as FacilityZone;
    nextLedger.revenueByZone[z] += rev;
  }
  nextLedger.grossRevenue += visitorStep.totalRevenueEarned;

  if (nextDetailedEvent && visitorStep.totalRevenueEarned > 0) {
    nextDetailedEvent = recordWeekendEventActivity(nextDetailedEvent, {
      revenueDelta: visitorStep.totalRevenueEarned,
    });
  }

  for (const review of visitorStep.departedReviews) {
    if (review.disappointmentReasons.length === 0) {
      nextLedger.visitorsServed += 1;
      reputationScore = Math.min(
        100,
        reputationScore + Math.max(0, (review.finalSatisfactionScore - 0.85) * 0.5)
      );
      if (nextDetailedEvent) {
        nextDetailedEvent = recordWeekendEventActivity(nextDetailedEvent, {
          servedCountDelta: 1,
        });
      }
    } else {
      nextLedger.visitorsDisappointed += 1;
      reputationScore = Math.max(10, reputationScore - 0.3);
      if (nextDetailedEvent) {
        const hasStockout = review.disappointmentReasons.some((r) =>
          r.toLowerCase().includes('stok')
        );
        const hasQueue = review.disappointmentReasons.some((r) =>
          r.toLowerCase().includes('antrean')
        );
        nextDetailedEvent = recordWeekendEventActivity(nextDetailedEvent, {
          disappointmentCause: hasStockout
            ? 'STOCK_OUT'
            : hasQueue
              ? 'QUEUE_FULL'
              : 'OTHER',
        });
      }
    }
  }

  // Hitung rolling net cash per menit (EMA halus)
  const totalDailyUpkeepNow = Object.values(nextFacilities).reduce(
    (s, f) => s + f.dailyUpkeep,
    0
  );
  const instantNetPerMin =
    visitorStep.totalRevenueEarned * 60 -
    totalDailyUpkeepNow / ECONOMY_CONFIG.time.gameDayDurationMinutes;
  const rollingNetCashPerMin =
    prevState.rollingNetCashPerMin * 0.92 + instantNetPerMin * 0.08;

  // 6. Tutup Buku Siklus Hari (180 tick = 3 menit)
  let dayJustEndedLedger: DailyFinancialLedger | null = null;
  let nextLedgerHistory = [...prevState.ledgerHistory];
  let activeDayLedger = nextLedger;

  if (dayTickElapsed >= ECONOMY_CONFIG.time.ticksPerGameDay) {
    const upkeepsList = Object.values(nextFacilities).map((f) => f.dailyUpkeep);
    const cashFlowSummary = calculateDailyNetCashFlow({
      grossRevenue: nextLedger.grossRevenue,
      facilityUpkeeps: upkeepsList,
    });

    for (const fac of Object.values(nextFacilities)) {
      nextLedger.upkeepByZone[fac.zone] += fac.dailyUpkeep;
      fac.todayRevenue = 0;
      fac.todayVisitorsServed = 0;
    }

    let missedLossSum = 0;
    for (const item of Object.values(nextWarehouse.items)) {
      missedLossSum += item.stockoutMissedSalesToday * item.unitSellPrice;
      item.totalProducedToday = 0;
      item.stockoutMissedSalesToday = 0;
    }

    nextLedger.totalUpkeep = cashFlowSummary.totalFacilityUpkeep;
    nextLedger.netCashFlow = cashFlowSummary.netCashFlow;
    nextLedger.estimatedStockoutLoss = missedLossSum;

    cash = Math.max(0, cash - cashFlowSummary.totalFacilityUpkeep);
    dayJustEndedLedger = nextLedger;
    nextLedgerHistory = [...nextLedgerHistory.slice(-6), nextLedger];

    dayNumber += 1;
    dayTickElapsed = 0;
    activeDayLedger = createEmptyDailyLedger(dayNumber);

    if (isWeekendEventTriggerDay(dayNumber)) {
      weekendEventReady = true;
    }
  }

  const updatedState: GameState = {
    ...prevState,
    tickCount,
    dayNumber,
    dayTickElapsed,
    cash,
    rollingNetCashPerMin,
    reputationScore,
    facilities: nextFacilities,
    visitors: nextVisitors,
    warehouse: nextWarehouse,
    weekendEventReady,
    activeEvent: nextDetailedEvent,
    currentDayLedger: activeDayLedger,
    ledgerHistory: nextLedgerHistory,
  };

  return {
    state: updatedState,
    activeDetailedEvent: nextDetailedEvent,
    completedEventSummary,
    dayJustEndedLedger,
  };
}
