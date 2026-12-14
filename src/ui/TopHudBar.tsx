// Target Path: src/ui/TopHudBar.tsx
// Komponen Top HUD Bar bergaya clean matte ("Futuristic Bubble" tanpa efek neon glow/shadow berlebihan).
// Menampilkan Saldo Kas, Arus Kas Bersih (+koin/menit hijau atau -koin/menit merah),
// Pengunjung Aktif, Skor Estetika Lingkungan, Hari ke-N beserta Jam Game, dan pemicu Weekend Event.

import React from 'react';
import { resolveAssetUrl, UI_ASSET_PATHS } from '../config/assetsConfig';
import { ECONOMY_CONFIG } from '../config/economyConfig';
import { ActiveWeekendEvent, SimSpeed } from '../types/gameTypes';

export interface TopHudBarProps {
  cash: number;
  netCashFlowPerMin: number;
  activeVisitorCount: number;
  aestheticScore: number;
  dayNumber: number;
  dayTickElapsed: number;
  simSpeed: SimSpeed;
  weekendEventReady: boolean;
  activeEvent: ActiveWeekendEvent | null;
  onChangeSimSpeed: (speed: SimSpeed) => void;
  onOpenWeekendEventPicker: () => void;
}

/**
 * Mengonversi progres tick harian (0..179) menjadi format jam operasional lembah (06:00 - 22:00).
 */
export function formatValleyClock(
  dayTickElapsed: number,
  ticksPerDay: number = ECONOMY_CONFIG.time.ticksPerGameDay
): string {
  const clampedRatio = Math.min(1, Math.max(0, dayTickElapsed / ticksPerDay));
  const operatingMinutesTotal = 16 * 60; // 06:00 hingga 22:00 = 16 jam
  const currentMinutesFrom6AM = Math.floor(clampedRatio * operatingMinutesTotal);
  const hours = 6 + Math.floor(currentMinutesFrom6AM / 60);
  const minutes = currentMinutesFrom6AM % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export const TopHudBar: React.FC<TopHudBarProps> = ({
  cash,
  netCashFlowPerMin,
  activeVisitorCount,
  aestheticScore,
  dayNumber,
  dayTickElapsed,
  simSpeed,
  weekendEventReady,
  activeEvent,
  onChangeSimSpeed,
  onOpenWeekendEventPicker,
}) => {
  const isPositiveFlow = netCashFlowPerMin >= 0;
  const formattedFlow = `${isPositiveFlow ? '+' : ''}${netCashFlowPerMin.toFixed(
    1
  )} koin/menit`;
  const clockLabel = formatValleyClock(dayTickElapsed);

  return (
    <header className="w-full px-3 pt-3 pointer-events-none select-none">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 bg-white/95 border border-slate-200 rounded-3xl px-4 py-2.5 pointer-events-auto">
        {/* Kiri: Saldo Kas & Arus Kas Bersih */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-100 border border-slate-200/80 rounded-2xl px-3 py-1.5">
            <img
              src={resolveAssetUrl(UI_ASSET_PATHS.iconCoin)}
              alt=""
              className="w-5 h-5 object-contain shrink-0"
            />
            <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
              Kas
            </span>
            <span className="text-base font-bold text-slate-900 tabular-nums">
              {Math.floor(cash).toLocaleString('id-ID')} koin
            </span>
          </div>

          <div
            className={`flex items-center gap-1.5 rounded-2xl px-3 py-1.5 border text-xs font-semibold tabular-nums ${
              isPositiveFlow
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <span>Arus Kas:</span>
            <span>{formattedFlow}</span>
          </div>
        </div>

        {/* Tengah: Pengunjung Aktif & Skor Estetika Lingkungan */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200/80 rounded-2xl px-3 py-1.5 text-xs text-slate-700">
            <img
              src={resolveAssetUrl(UI_ASSET_PATHS.iconVisitor)}
              alt=""
              className="w-4 h-4 object-contain shrink-0"
            />
            <span className="text-slate-500">Pengunjung:</span>
            <strong className="font-bold text-slate-900 tabular-nums">
              {activeVisitorCount}
            </strong>
          </div>

          <div className="flex items-center gap-1.5 bg-teal-50 border border-teal-200/80 rounded-2xl px-3 py-1.5 text-xs text-teal-800">
            <img
              src={resolveAssetUrl(UI_ASSET_PATHS.iconAesthetic)}
              alt=""
              className="w-4 h-4 object-contain shrink-0"
            />
            <span className="text-teal-600">Estetika:</span>
            <strong className="font-bold tabular-nums">
              {Math.round(aestheticScore)}/100
            </strong>
          </div>
        </div>

        {/* Kanan: Pemicu Weekend Event, Hari & Jam Game, serta Kontrol Kecepatan */}
        <div className="flex items-center gap-2">
          {activeEvent ? (
            <div className="flex items-center gap-1.5 bg-amber-100 border border-amber-300 text-amber-900 rounded-2xl px-3 py-1.5 text-xs font-semibold tabular-nums">
              <img
                src={resolveAssetUrl(UI_ASSET_PATHS.iconEvent)}
                alt=""
                className="w-4 h-4 object-contain shrink-0"
              />
              <span>
                Event 2.5x Aktif • {Math.ceil(activeEvent.remainingSec)}d
              </span>
            </div>
          ) : (
            weekendEventReady && (
              <button
                type="button"
                onClick={onOpenWeekendEventPicker}
                style={{
                  backgroundImage: `url(${resolveAssetUrl(UI_ASSET_PATHS.btnPillAmber)})`,
                  backgroundSize: '100% 100%',
                }}
                className="flex items-center gap-1.5 bg-amber-500 hover:brightness-105 active:brightness-95 text-white rounded-2xl px-4 py-1.5 text-xs font-bold transition-all shadow-sm"
              >
                <img
                  src={resolveAssetUrl(UI_ASSET_PATHS.iconEvent)}
                  alt=""
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span>Mulai Weekend Event!</span>
              </button>
            )
          )}

          <div className="bg-slate-900 text-white rounded-2xl px-3.5 py-1.5 text-xs font-medium tabular-nums flex items-center gap-2">
            <span>Hari ke-{dayNumber}</span>
            <span className="text-slate-400">•</span>
            <span className="font-semibold text-emerald-300">{clockLabel}</span>
          </div>

          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-2xl p-0.5">
            {([0, 1, 2] as const).map((spd) => {
              const label = spd === 0 ? 'II' : `${spd}x`;
              const active = simSpeed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeSimSpeed(spd)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
};
