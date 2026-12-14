// Target Path: src/ui/WeekendEventModal.tsx
// Modal Pemilihan & Ringkasan Hasil Weekend Event (Hari ke-7):
// 1. Mode Pemicu: Memilih "Sunday 5K Fun Run" atau "Calisthenics Street Jam" (120 detik, 2.5x kedatangan).
// 2. Mode Ringkasan Akhir: Menampilkan total pendapatan, pengunjung terlayani vs kecewa (antrean/stok habis),
//    serta bonus reputasi yang diraih.

import React from 'react';
import {
  EVENT_BANNER_PATHS,
  resolveAssetUrl,
  UI_ASSET_PATHS,
} from '../config/assetsConfig';
import { EVENTS_CONFIG } from '../config/eventsConfig';
import { WeekendEventSummaryReport } from '../engine/eventManager';
import { WeekendEventId } from '../types/gameTypes';

export interface WeekendEventModalProps {
  mode: 'PICK_EVENT' | 'SUMMARY_REPORT';
  dayNumber: number;
  summaryReport: WeekendEventSummaryReport | null;
  onStartEvent: (eventId: WeekendEventId) => void;
  onClose: () => void;
}

export const WeekendEventModal: React.FC<WeekendEventModalProps> = ({
  mode,
  dayNumber,
  summaryReport,
  onStartEvent,
  onClose,
}) => {
  const eventOptions = Object.values(EVENTS_CONFIG.catalog);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 select-none">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6">
        {mode === 'PICK_EVENT' ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center p-1.5 shrink-0 mt-0.5">
                  <img
                    src={resolveAssetUrl(UI_ASSET_PATHS.iconEvent)}
                    alt=""
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-xl bg-amber-100 text-amber-800">
                    Acara Komunitas Hari ke-{dayNumber}
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                    Pilih Weekend Event Lembah
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Selama 120 detik acara berlangsung, arus kedatangan pengunjung
                    meningkat 2.5x lipat. Pastikan kapasitas alat dan stok dapur
                    mencukupi!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {eventOptions.map((ev) => (
                <div
                  key={ev.eventId}
                  className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden"
                >
                  <img
                    src={resolveAssetUrl(EVENT_BANNER_PATHS[ev.eventId])}
                    alt={ev.title}
                    className="w-full h-28 object-cover border-b border-slate-200"
                  />
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ev.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800">
                          Kedatangan {ev.arrivalMultiplier}x
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-700">
                          Durasi {ev.durationSec} detik
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800">
                          Maks +{ev.maxReputationBonus} Reputasi
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartEvent(ev.eventId)}
                      className="shrink-0 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl transition-colors"
                    >
                      Mulai Acara
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          summaryReport && (
            <>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src={resolveAssetUrl(UI_ASSET_PATHS.iconEvent)}
                    alt=""
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-xl bg-emerald-100 text-emerald-800">
                    Ringkasan Acara Selesai
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                    {summaryReport.eventTitle}
                  </h2>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                  <span className="block text-xs text-slate-500">
                    Total Pendapatan
                  </span>
                  <strong className="mt-1 block text-lg font-bold text-slate-900 tabular-nums">
                    +{Math.round(summaryReport.totalRevenueEarned)} koin
                  </strong>
                </div>

                <div
                  className={`border rounded-2xl p-3.5 ${
                    summaryReport.reputationDelta >= 0
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <span className="block text-xs text-slate-600">
                    Bonus Reputasi
                  </span>
                  <strong
                    className={`mt-1 block text-lg font-bold tabular-nums ${
                      summaryReport.reputationDelta >= 0
                        ? 'text-emerald-800'
                        : 'text-rose-700'
                    }`}
                  >
                    {summaryReport.reputationDelta >= 0 ? '+' : ''}
                    {summaryReport.reputationDelta} poin
                  </strong>
                </div>
              </div>

              <div className="mt-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Pengunjung Terlayani Puas
                  </span>
                  <strong className="text-emerald-700 font-bold tabular-nums">
                    {summaryReport.visitorsServed} orang (
                    {summaryReport.serviceSuccessRatePct}%)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Kecewa karena Antrean Penuh
                  </span>
                  <strong className="text-rose-700 font-semibold tabular-nums">
                    {summaryReport.disappointedByQueue} orang
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Kecewa karena Stok Dapur Habis
                  </span>
                  <strong className="text-rose-700 font-semibold tabular-nums">
                    {summaryReport.disappointedByStockout} orang
                  </strong>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="mt-5 w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-2xl transition-colors"
              >
                Tutup &amp; Lanjutkan Permainan
              </button>
            </>
          )
        )}
      </div>
    </div>
  );
};
