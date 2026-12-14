// Target Path: src/config/eventsConfig.ts
// Konfigurasi data terpusat untuk sistem Weekend Event setiap hari kelipatan 7
// ("Sunday 5K Fun Run" dan "Calisthenics Street Jam") tanpa hardcode di komponen UI.

import { VisitorSegmentId, WeekendEventId } from '../types/gameTypes';

export interface WeekendEventCatalogItem {
  eventId: WeekendEventId;
  title: string;
  subtitle: string;
  description: string;
  /** Durasi event berlangsung dalam detik waktu game (120 detik) */
  durationSec: number;
  /** Pengali tingkat kedatangan pengunjung selama event (2.5x lipat) */
  arrivalMultiplier: number;
  /** Segmen pengunjung utama yang mengalami lonjakan minat tertinggi */
  featuredSegment: VisitorSegmentId;
  /** Bonus reputasi maksimum bila rasio pelayanan mencapai 100% tanpa kekecewaan */
  maxReputationBonus: number;
  /** Penalti pengurang bonus reputasi per pengunjung yang kecewa akibat antrean/stok habis */
  reputationPenaltyPerDisappointed: number;
}

export interface EventsSystemConfig {
  /** Event komunitas dibuka setiap hari kelipatan 7 */
  triggerDayInterval: number;
  minReputationScore: number;
  maxReputationScore: number;
  catalog: Record<WeekendEventId, WeekendEventCatalogItem>;
}

export const EVENTS_CONFIG: Readonly<EventsSystemConfig> = {
  triggerDayInterval: 7,
  minReputationScore: 0,
  maxReputationScore: 100,
  catalog: {
    SUNDAY_5K_FUN_RUN: {
      eventId: 'SUNDAY_5K_FUN_RUN',
      title: 'Sunday 5K Fun Run',
      subtitle: 'Festival Lari Pagi Lembah',
      description:
        'Komunitas pelari berkumpul menjajal trek kardio dan memburu air kelapa segar serta kopi lokal.',
      durationSec: 120,
      arrivalMultiplier: 2.5,
      featuredSegment: 'DISTANCE_RUNNER',
      maxReputationBonus: 12,
      reputationPenaltyPerDisappointed: 0.6,
    },
    CALISTHENICS_STREET_JAM: {
      eventId: 'CALISTHENICS_STREET_JAM',
      title: 'Calisthenics Street Jam',
      subtitle: 'Kompetisi Pull-Up & Freestyle Bar',
      description:
        'Atlet kalistenik memadati area strength rig dan membutuhkan stok Paket Nasi & Telur berprotein tinggi.',
      durationSec: 120,
      arrivalMultiplier: 2.5,
      featuredSegment: 'CALISTHENICS_ATHLETE',
      maxReputationBonus: 14,
      reputationPenaltyPerDisappointed: 0.65,
    },
  },
} as const;
