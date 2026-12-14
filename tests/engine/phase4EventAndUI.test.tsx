// Target Path: tests/engine/phase4EventAndUI.test.tsx
// Unit test Fase 4: memverifikasi siklus Weekend Event (hari ke-7, 120 detik, pengali 2.5x,
// rekap pengunjung terlayani vs kecewa antrean/stok) serta SSR rendering keempat komponen UI React.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GRID_CONFIG } from '../../src/config/gridConfig';
import {
  getEffectiveEventArrivalMultiplier,
  isWeekendEventTriggerDay,
  recordWeekendEventActivity,
  startWeekendEvent,
  tickWeekendEvent,
} from '../../src/engine/eventManager';
import { BottomBuildDrawer } from '../../src/ui/BottomBuildDrawer';
import { FacilityInspectPanel } from '../../src/ui/FacilityInspectPanel';
import { TopHudBar } from '../../src/ui/TopHudBar';
import { WeekendEventModal } from '../../src/ui/WeekendEventModal';
import { FacilityInstance } from '../../src/types/gameTypes';

function assertCondition(condition: boolean, label: string): void {
  if (!condition) {
    throw new Error(`[GAGAL] ${label}`);
  }
}

export function runPhase4Tests(): void {
  const passedSuites: string[] = [];

  // ------------------------------------------------------------------
  // TEST 1: Logika Weekend Event Manager (Hari ke-7, 120s, 2.5x, Ringkasan)
  // ------------------------------------------------------------------
  {
    assertCondition(
      !isWeekendEventTriggerDay(6) &&
        isWeekendEventTriggerDay(7) &&
        isWeekendEventTriggerDay(14),
      'Weekend Event hanya boleh terpicu setiap hari kelipatan 7'
    );

    let event = startWeekendEvent('SUNDAY_5K_FUN_RUN');
    assertCondition(
      event.remainingSec === 120 &&
        getEffectiveEventArrivalMultiplier(event) === 2.5,
      'Sunday 5K Fun Run wajib berdurasi 120 detik dengan pengali kedatangan 2.5x'
    );

    // Catat 18 pengunjung terlayani, 2 kecewa karena antrean, dan 1 kecewa karena stok habis
    event = recordWeekendEventActivity(event, {
      revenueDelta: 420,
      servedCountDelta: 18,
    });
    event = recordWeekendEventActivity(event, {
      disappointmentCause: 'QUEUE_FULL',
    });
    event = recordWeekendEventActivity(event, {
      disappointmentCause: 'QUEUE_FULL',
    });
    event = recordWeekendEventActivity(event, {
      disappointmentCause: 'STOCK_OUT',
    });

    // Jalankan 50 detik pertama -> event masih aktif (sisa 70 detik)
    const midStep = tickWeekendEvent(event, 50, 60);
    assertCondition(
      midStep.activeEvent !== null &&
        midStep.activeEvent.remainingSec === 70 &&
        midStep.completedSummary === null,
      'Pada detik ke-50 event wajib masih aktif dengan sisa 70 detik'
    );

    // Selesaikan sisa 70 detik -> event berakhir dan menghasilkan modal ringkasan
    const endStep = tickWeekendEvent(midStep.activeEvent, 70, 60);
    assertCondition(
      endStep.activeEvent === null && endStep.completedSummary !== null,
      'Setelah 120 detik penuh, event wajib selesai dan menghasilkan laporan ringkasan'
    );

    const summary = endStep.completedSummary!;
    assertCondition(
      summary.totalRevenueEarned === 420 &&
        summary.visitorsServed === 18 &&
        summary.disappointedByQueue === 2 &&
        summary.disappointedByStockout === 1 &&
        summary.reputationDelta > 0,
      'Laporan ringkasan akhir event wajib merinci pendapatan, terlayani, kecewa antrean/stok, dan bonus reputasi'
    );

    passedSuites.push('1. Siklus Penuh Weekend Event Manager (Hari ke-7, 120s, 2.5x)');
  }

  // ------------------------------------------------------------------
  // TEST 2: Verifikasi Render Komponen UI HUD, Drawer, Inspect ROI, & Event Modal
  // ------------------------------------------------------------------
  {
    const hudPositiveHtml = renderToStaticMarkup(
      <TopHudBar
        cash={1450}
        netCashFlowPerMin={42.5}
        activeVisitorCount={14}
        aestheticScore={78}
        dayNumber={7}
        dayTickElapsed={90}
        simSpeed={1}
        weekendEventReady={true}
        activeEvent={null}
        onChangeSimSpeed={() => {}}
        onOpenWeekendEventPicker={() => {}}
      />
    );
    assertCondition(
      hudPositiveHtml.includes('+42.5 koin/menit') &&
        hudPositiveHtml.includes('text-emerald-700') &&
        hudPositiveHtml.includes('Hari ke-7') &&
        hudPositiveHtml.includes('Mulai Weekend Event!'),
      'TopHudBar wajib merender arus kas positif warna hijau, Hari ke-7, dan tombol Weekend Event'
    );

    const hudNegativeHtml = renderToStaticMarkup(
      <TopHudBar
        cash={800}
        netCashFlowPerMin={-15.2}
        activeVisitorCount={3}
        aestheticScore={65}
        dayNumber={2}
        dayTickElapsed={0}
        simSpeed={2}
        weekendEventReady={false}
        activeEvent={null}
        onChangeSimSpeed={() => {}}
        onOpenWeekendEventPicker={() => {}}
      />
    );
    assertCondition(
      hudNegativeHtml.includes('-15.2 koin/menit') &&
        hudNegativeHtml.includes('text-rose-700'),
      'TopHudBar wajib merender arus kas negatif dengan indikator warna merah'
    );

    const drawerHtml = renderToStaticMarkup(
      <BottomBuildDrawer
        currentCash={1000}
        catalogPresets={Object.values(GRID_CONFIG.sampleFacilities)}
        activeBuildDefinitionId={null}
        onSelectBuildPreset={() => {}}
      />
    );
    assertCondition(
      drawerHtml.includes('Lari (Cardio)') &&
        drawerHtml.includes('Kalistenik') &&
        drawerHtml.includes('Kebun &amp; Dapur') &&
        drawerHtml.includes('Pemulihan &amp; Dekorasi'),
      'BottomBuildDrawer wajib menampilkan keempat tab kategori fasilitas'
    );

    const sampleTrackFacility: FacilityInstance = {
      id: 'track-ui-1',
      definitionId: 'RUNNING_TRACK',
      zone: 'CARDIO',
      origin: { col: 6, row: 10 },
      footprint: { width: 4, height: 2 },
      entryTile: { col: 6, row: 12 },
      exitTile: { col: 9, row: 12 },
      level: 2,
      maxCapacity: 10,
      ticketPrice: 14,
      dailyUpkeep: 38,
      rating: 16,
      occupantAgentIds: ['v1', 'v2', 'v3'],
      queueAgentIds: [],
      currentDemand: 3,
      congestionPenaltyPct: 0,
      activeRecipeOrCropId: null,
      productionProgressSec: 0,
      spatialSynergy: {
        conversionBonusPct: 0,
        recoveryBonusPct: 0,
        aestheticPenaltyPct: 0,
        activeNotes: ['+30% sinergi area kardio terhubung kafe'],
      },
      lifetimeRevenue: 280,
      todayRevenue: 84,
      todayVisitorsServed: 6,
    };

    const inspectHtml = renderToStaticMarkup(
      <FacilityInspectPanel
        facility={sampleTrackFacility}
        preset={GRID_CONFIG.sampleFacilities.RUNNING_TRACK}
        currentCash={1200}
        onUpgradeFacility={() => {}}
        onChangeTicketPrice={() => {}}
        onClose={() => {}}
      />
    );
    assertCondition(
      inspectHtml.includes('Level 2') &&
        inspectHtml.includes('3 / 10 slot') &&
        inspectHtml.includes('ROI dalam') &&
        inspectHtml.includes('Harga Tiket / Layanan'),
      'FacilityInspectPanel wajib menampilkan level, kepadatan Demand/Capacity, estimasi ROI menit, dan slider harga'
    );

    const modalHtml = renderToStaticMarkup(
      <WeekendEventModal
        mode="PICK_EVENT"
        dayNumber={7}
        summaryReport={null}
        onStartEvent={() => {}}
        onClose={() => {}}
      />
    );
    assertCondition(
      modalHtml.includes('Sunday 5K Fun Run') &&
        modalHtml.includes('Calisthenics Street Jam'),
      'WeekendEventModal wajib menampilkan opsi Sunday 5K Fun Run dan Calisthenics Street Jam'
    );

    passedSuites.push(
      '2. Render SSR Komponen React (TopHudBar, BottomBuildDrawer, FacilityInspectPanel, WeekendEventModal)'
    );
  }

  console.log('=== HASIL VERIFIKASI UNIT TEST FASE 4 ===');
  for (const suite of passedSuites) {
    console.log(`[LULUS] ${suite}`);
  }
  console.log(`Total: ${passedSuites.length}/2 kelompok pengujian Fase 4 lulus 100%.`);
}

runPhase4Tests();
