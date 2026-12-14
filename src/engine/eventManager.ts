// Target Path: src/engine/eventManager.ts
// Mesin pengelola Weekend Event setiap hari ke-7 ("Sunday 5K Fun Run" & "Calisthenics Street Jam").
// Mengatur pemicu hari kelipatan 7, timer 120 detik, pengali kedatangan 2.5x,
// pencatatan pengunjung terlayani vs kecewa (antrean penuh / stok habis), dan bonus reputasi akhir.

import {
  EVENTS_CONFIG,
  EventsSystemConfig,
} from '../config/eventsConfig';
import { ActiveWeekendEvent, WeekendEventId } from '../types/gameTypes';

export type EventDisappointmentCause = 'QUEUE_FULL' | 'STOCK_OUT' | 'OTHER';

export interface ActiveWeekendEventDetailed extends ActiveWeekendEvent {
  disappointedByQueue: number;
  disappointedByStockout: number;
}

export interface WeekendEventSummaryReport {
  eventId: WeekendEventId;
  eventTitle: string;
  durationSec: number;
  totalRevenueEarned: number;
  visitorsServed: number;
  visitorsDisappointedTotal: number;
  disappointedByQueue: number;
  disappointedByStockout: number;
  serviceSuccessRatePct: number;
  reputationDelta: number;
  newReputationScore: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Mengecek apakah hari saat ini merupakan hari pemicu Weekend Event (setiap hari ke-7: 7, 14, 21, dst.).
 */
export function isWeekendEventTriggerDay(
  dayNumber: number,
  config: Readonly<EventsSystemConfig> = EVENTS_CONFIG
): boolean {
  return dayNumber > 0 && dayNumber % config.triggerDayInterval === 0;
}

/**
 * Memulai sesi Weekend Event baru selama 120 detik dengan pengali kedatangan 2.5x lipat.
 */
export function startWeekendEvent(
  eventId: WeekendEventId,
  config: Readonly<EventsSystemConfig> = EVENTS_CONFIG
): ActiveWeekendEventDetailed {
  const meta = config.catalog[eventId];
  return {
    eventId,
    remainingSec: meta.durationSec,
    arrivalMultiplier: meta.arrivalMultiplier,
    revenueEarned: 0,
    visitorsServed: 0,
    visitorsDisappointed: 0,
    disappointedByQueue: 0,
    disappointedByStockout: 0,
  };
}

/**
 * Mengembalikan pengali laju kedatangan pengunjung aktif (2.5x saat event berjalan, 1.0x pada hari biasa).
 */
export function getEffectiveEventArrivalMultiplier(
  activeEvent: ActiveWeekendEvent | null
): number {
  if (!activeEvent || activeEvent.remainingSec <= 0) {
    return 1.0;
  }
  return activeEvent.arrivalMultiplier;
}

/**
 * Mencatat transaksi sukses atau kekecewaan pengunjung selama Weekend Event berlangsung.
 */
export function recordWeekendEventActivity(
  activeEvent: ActiveWeekendEventDetailed,
  update: {
    revenueDelta?: number;
    servedCountDelta?: number;
    disappointmentCause?: EventDisappointmentCause;
  }
): ActiveWeekendEventDetailed {
  const next: ActiveWeekendEventDetailed = { ...activeEvent };

  if (update.revenueDelta && update.revenueDelta > 0) {
    next.revenueEarned += update.revenueDelta;
  }
  if (update.servedCountDelta && update.servedCountDelta > 0) {
    next.visitorsServed += update.servedCountDelta;
  }

  if (update.disappointmentCause) {
    next.visitorsDisappointed += 1;
    if (update.disappointmentCause === 'QUEUE_FULL') {
      next.disappointedByQueue += 1;
    } else if (update.disappointmentCause === 'STOCK_OUT') {
      next.disappointedByStockout += 1;
    }
  }

  return next;
}

/**
 * Memajukan timer Weekend Event sebesar dtSec detik.
 * Apabila durasi 120 detik selesai, mengembalikan activeEvent = null beserta laporan ringkasan modal akhir.
 */
export function tickWeekendEvent(
  activeEvent: ActiveWeekendEventDetailed | null,
  dtSec: number,
  currentReputationScore: number,
  config: Readonly<EventsSystemConfig> = EVENTS_CONFIG
): {
  activeEvent: ActiveWeekendEventDetailed | null;
  completedSummary: WeekendEventSummaryReport | null;
  updatedReputationScore: number;
} {
  if (!activeEvent) {
    return {
      activeEvent: null,
      completedSummary: null,
      updatedReputationScore: currentReputationScore,
    };
  }

  const nextRemaining = activeEvent.remainingSec - Math.max(0, dtSec);

  if (nextRemaining > 0) {
    return {
      activeEvent: {
        ...activeEvent,
        remainingSec: nextRemaining,
      },
      completedSummary: null,
      updatedReputationScore: currentReputationScore,
    };
  }

  // Event selesai -> Hitung tingkat keberhasilan pelayanan dan bonus reputasi bersih
  const meta = config.catalog[activeEvent.eventId];
  const totalParticipants =
    activeEvent.visitorsServed + activeEvent.visitorsDisappointed;
  const serviceRatio =
    totalParticipants > 0 ? activeEvent.visitorsServed / totalParticipants : 1.0;

  const rawBonus =
    meta.maxReputationBonus * serviceRatio -
    activeEvent.visitorsDisappointed * meta.reputationPenaltyPerDisappointed;

  // Batasi perubahan reputasi agar tetap wajar (antara -8 hingga +maxReputationBonus)
  const reputationDelta = Number(
    clamp(rawBonus, -8, meta.maxReputationBonus).toFixed(1)
  );
  const newReputationScore = Number(
    clamp(
      currentReputationScore + reputationDelta,
      config.minReputationScore,
      config.maxReputationScore
    ).toFixed(1)
  );

  const completedSummary: WeekendEventSummaryReport = {
    eventId: activeEvent.eventId,
    eventTitle: meta.title,
    durationSec: meta.durationSec,
    totalRevenueEarned: Number(activeEvent.revenueEarned.toFixed(2)),
    visitorsServed: activeEvent.visitorsServed,
    visitorsDisappointedTotal: activeEvent.visitorsDisappointed,
    disappointedByQueue: activeEvent.disappointedByQueue,
    disappointedByStockout: activeEvent.disappointedByStockout,
    serviceSuccessRatePct: Number((serviceRatio * 100).toFixed(1)),
    reputationDelta,
    newReputationScore,
  };

  return {
    activeEvent: null,
    completedSummary,
    updatedReputationScore: newReputationScore,
  };
}
