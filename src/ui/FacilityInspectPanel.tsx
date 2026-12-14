// Target Path: src/ui/FacilityInspectPanel.tsx
// Panel Inspeksi Fasilitas yang muncul saat bangunan di Canvas diklik.
// Menampilkan level saat ini, tingkat kepadatan (Demand / Capacity), bonus sinergi spasial aktif,
// tombol Upgrade beserta estimasi balik modal ("ROI dalam X.X menit" dari economyEngine.ts),
// dan slider pengaturan harga tiket/produk.

import React from 'react';
import {
  getFacilitySpritePath,
  resolveAssetUrl,
} from '../config/assetsConfig';
import { FacilityFootprintPreset } from '../config/gridConfig';
import { NUTRITION_CONFIG } from '../config/nutritionConfig';
import { calculateROI } from '../engine/economyEngine';
import { getFacilityUpgradeFeatureSummary } from '../engine/stateManager';
import { FacilityInstance } from '../types/gameTypes';

export interface FacilityInspectPanelProps {
  facility: FacilityInstance;
  preset: FacilityFootprintPreset;
  currentCash: number;
  minTicketPrice?: number;
  maxTicketPrice?: number;
  onUpgradeFacility: (facilityId: string) => void;
  onChangeTicketPrice: (facilityId: string, newPrice: number) => void;
  onClose: () => void;
}

export const FacilityInspectPanel: React.FC<FacilityInspectPanelProps> = ({
  facility,
  preset,
  currentCash,
  minTicketPrice = 2,
  maxTicketPrice = 50,
  onUpgradeFacility,
  onChangeTicketPrice,
  onClose,
}) => {
  const activeOccupants = facility.occupantAgentIds.length;
  const waitingQueue = facility.queueAgentIds.length;
  const liveDemand = Math.max(
    facility.currentDemand,
    activeOccupants + waitingQueue
  );
  const capacity = Math.max(1, facility.maxCapacity);
  const utilizationRatio = Math.min(1.5, liveDemand / capacity);
  const isOverCapacity = liveDemand > capacity;

  // Hitung biaya upgrade & waktu balik modal (ROI) langsung dari mesin ekonomi murni Fase 1
  const roiAnalysis = calculateROI({
    baseCost: preset.baseCost,
    baseOutput: Math.max(1, preset.baseCapacity),
    currentLevel: facility.level,
    ticketPrice: facility.ticketPrice,
    cycleDurationSec: NUTRITION_CONFIG.visitorFSM.defaultWorkoutDurationSec,
    dailyUpkeep: facility.dailyUpkeep,
  });

  const roundedUpgradeCost = Math.round(roiAnalysis.upgradeCost);
  const canAffordUpgrade = currentCash >= roundedUpgradeCost;
  const formattedRoiText = Number.isFinite(roiAnalysis.upgradePaybackMinutes)
    ? `ROI dalam ${roiAnalysis.upgradePaybackMinutes.toFixed(1)} menit`
    : 'ROI pasif (tanpa tiket langsung)';

  const supportsPricing =
    facility.zone === 'CARDIO' ||
    facility.zone === 'STRENGTH' ||
    facility.zone === 'RECOVERY' ||
    facility.zone === 'NUTRITION';

  const currentSpritePath = getFacilitySpritePath(
    facility.definitionId,
    facility.level
  );
  const nextSpritePath = getFacilitySpritePath(
    facility.definitionId,
    roiAnalysis.targetLevel
  );
  const nextUpgradeSummary = getFacilityUpgradeFeatureSummary(
    preset,
    roiAnalysis.targetLevel
  );

  return (
    <aside className="w-80 bg-white/95 border border-slate-200 rounded-3xl p-4 select-none pointer-events-auto">
      {/* Header Nama Bangunan & Level */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {currentSpritePath && (
            <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1 shrink-0">
              <img
                src={resolveAssetUrl(currentSpritePath)}
                alt={preset.displayName}
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <div className="min-w-0">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-xl bg-slate-100 text-slate-600">
              {facility.zone} • Level {facility.level}
            </span>
            <h3 className="mt-1 text-base font-bold text-slate-900 leading-tight">
              {preset.displayName}
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center"
          aria-label="Tutup panel inspeksi"
        >
          ✕
        </button>
      </div>

      {/* Tingkat Kepadatan (Demand / Capacity) */}
      {preset.baseCapacity > 0 && (
        <div className="mt-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">
              Tingkat Kepadatan
            </span>
            <strong
              className={`tabular-nums font-bold ${
                isOverCapacity ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {liveDemand} / {facility.maxCapacity} slot
            </strong>
          </div>

          <div className="mt-2 w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isOverCapacity ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, utilizationRatio * 100)}%` }}
            />
          </div>

          {isOverCapacity && (
            <p className="mt-1.5 text-[11px] text-rose-600 font-medium">
              {facility.congestionPenaltyPct > 0
                ? `Antrean padat: penalti kepuasan -${Math.round(
                    facility.congestionPenaltyPct * 100
                  )}% & durasi +10%.`
                : 'Antrean padat: kapasitas terlampaui, durasi antrean +10%.'}
            </p>
          )}
        </div>
      )}

      {/* Daftar Bonus & Penalti Sinergi Spasial Aktif */}
      <div className="mt-3">
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Sinergi Tata Letak Spasial
        </span>
        {facility.spatialSynergy.activeNotes.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/70 rounded-2xl px-3 py-2">
            Belum ada bonus atau penalti spasial di lokasi ini.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {facility.spatialSynergy.activeNotes.map((note) => {
              const isPenalty = note.trim().startsWith('-');
              return (
                <li
                  key={note}
                  className={`text-xs font-medium px-3 py-1.5 rounded-2xl border ${
                    isPenalty
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {note}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Slider Pengaturan Harga Tiket / Layanan */}
      {supportsPricing && (
        <div className="mt-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label
              htmlFor={`price-slider-${facility.id}`}
              className="font-semibold text-slate-700"
            >
              Harga Tiket / Layanan
            </label>
            <span className="font-bold text-slate-900 tabular-nums">
              {facility.ticketPrice} koin
            </span>
          </div>
          <input
            id={`price-slider-${facility.id}`}
            type="range"
            min={minTicketPrice}
            max={maxTicketPrice}
            step={1}
            value={facility.ticketPrice}
            onChange={(e) =>
              onChangeTicketPrice(facility.id, Number(e.target.value))
            }
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 tabular-nums mt-0.5">
            <span>{minTicketPrice} koin</span>
            <span>{maxTicketPrice} koin</span>
          </div>
        </div>
      )}

      {/* Tombol Upgrade, Pratinjau Bentuk & Fitur Level Berikutnya */}
      <div className="mt-4 pt-3 border-t border-slate-200">
        <div className="mb-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5">
          <div className="flex items-center gap-2.5">
            {nextSpritePath && (
              <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 shrink-0">
                <img
                  src={resolveAssetUrl(nextSpritePath)}
                  alt={`Preview Level ${roiAnalysis.targetLevel}`}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold text-slate-800">
                Fitur {nextUpgradeSummary.tierTitle}
              </span>
              <ul className="mt-0.5 space-y-0.5 text-[10px] text-slate-600 leading-snug">
                {nextUpgradeSummary.perks.map((perk) => (
                  <li key={perk}>• {perk}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!canAffordUpgrade}
          onClick={() => onUpgradeFacility(facility.id)}
          className={`w-full rounded-2xl px-4 py-2.5 text-left transition-colors flex items-center justify-between ${
            canAffordUpgrade
              ? 'bg-slate-900 hover:bg-slate-800 text-white'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
          }`}
        >
          <div>
            <span className="block text-xs font-bold">
              Upgrade ke Level {roiAnalysis.targetLevel}
            </span>
            <span
              className={`block text-[11px] ${
                canAffordUpgrade ? 'text-emerald-300' : 'text-slate-500'
              }`}
            >
              {formattedRoiText}
            </span>
          </div>
          <span className="text-sm font-bold tabular-nums">
            {roundedUpgradeCost} koin
          </span>
        </button>

        {roiAnalysis.recommendedAction === 'BUILD_NEW' &&
          preset.baseCapacity > 0 && (
            <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1">
              Saran efisiensi: Membangun unit baru ({roiAnalysis.newBuildPaybackMinutes.toFixed(1)}{' '}
              mnt) kini lebih cepat balik modal dibanding upgrade level tinggi.
            </p>
          )}
      </div>
    </aside>
  );
};
