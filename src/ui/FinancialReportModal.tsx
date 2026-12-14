// Target Path: src/ui/FinancialReportModal.tsx
// Modal Laporan Keuangan Harian (Bagian 7B Blueprint):
// Menampilkan rincian pemasukan & upkeep per zona, kerugian akibat stok habis,
// grafik SVG arus kas bersih 7 hari terakhir (100% offline), dan saran optimasi otomatis.

import React from 'react';
import { resolveAssetUrl, UI_ASSET_PATHS } from '../config/assetsConfig';
import { GRID_CONFIG } from '../config/gridConfig';
import {
  DailyFinancialLedger,
  FacilityInstance,
  FacilityZone,
  WarehouseState,
} from '../types/gameTypes';

export interface FinancialReportModalProps {
  dayNumber: number;
  currentDayLedger: DailyFinancialLedger;
  ledgerHistory: readonly DailyFinancialLedger[];
  facilities: Record<string, FacilityInstance>;
  warehouse: WarehouseState;
  onClose: () => void;
}

const ZONE_LABELS: readonly { zone: FacilityZone; label: string }[] = [
  { zone: 'CARDIO', label: 'Zona Lari (Cardio)' },
  { zone: 'STRENGTH', label: 'Zona Kalistenik' },
  { zone: 'NUTRITION', label: 'Penjualan Dapur Nutrisi' },
  { zone: 'RECOVERY', label: 'Zona Pemulihan' },
  { zone: 'AGRICULTURE', label: 'Kebun & Kandang' },
  { zone: 'DECORATION', label: 'Taman & Dekorasi' },
];

export const FinancialReportModal: React.FC<FinancialReportModalProps> = ({
  dayNumber,
  currentDayLedger,
  ledgerHistory,
  facilities,
  warehouse,
  onClose,
}) => {
  const liveUpkeepByZone: Record<FacilityZone, number> = {
    CARDIO: 0,
    STRENGTH: 0,
    NUTRITION: 0,
    RECOVERY: 0,
    AGRICULTURE: 0,
    DECORATION: 0,
  };

  let totalDailyUpkeep = 0;
  let highQueueFacilityName: string | null = null;

  for (const fac of Object.values(facilities)) {
    liveUpkeepByZone[fac.zone] += fac.dailyUpkeep;
    totalDailyUpkeep += fac.dailyUpkeep;

    if (
      fac.maxCapacity > 0 &&
      (fac.occupantAgentIds.length + fac.queueAgentIds.length) /
        fac.maxCapacity >=
        0.85
    ) {
      highQueueFacilityName =
        GRID_CONFIG.sampleFacilities[fac.definitionId]?.displayName ?? fac.zone;
    }
  }

  const liveMissedLoss = Object.values(warehouse.items).reduce(
    (sum, item) => sum + item.stockoutMissedSalesToday * item.unitSellPrice,
    0
  );

  const chartPoints = [
    ...ledgerHistory,
    {
      ...currentDayLedger,
      dayNumber,
      netCashFlow: currentDayLedger.grossRevenue - totalDailyUpkeep,
    },
  ].slice(-7);

  const maxAbsNet = Math.max(
    50,
    ...chartPoints.map((pt) => Math.abs(pt.netCashFlow))
  );

  const advisorTip = highQueueFacilityName
    ? `Kepadatan pada ${highQueueFacilityName} melampaui 85%. Pertimbangkan upgrade kapasitas atau naikkan harga tiket sedikit untuk mengurai antrean.`
    : liveMissedLoss > 0
      ? `Terdapat potensi pemasukan sebesar ${Math.round(liveMissedLoss)} koin yang lepas karena stok dapur habis. Tambah kebun bahan mentah atau upgrade kapasitas gudang.`
      : 'Rasio kapasitas dan rantai pasok sehat. Pertahankan penempatan Dapur Nutrisi dalam jarak <= 3 petak dari pintu keluar olahraga untuk menjaga bonus konversi +30%.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 select-none">
      <div className="w-full max-w-xl max-h-[88dvh] overflow-y-auto bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center p-1.5 shrink-0">
              <img
                src={resolveAssetUrl(UI_ASSET_PATHS.iconFinance)}
                alt=""
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-xl bg-slate-100 text-slate-600">
                Buku Kas Lembah • Hari ke-{dayNumber}
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                Laporan Keuangan Harian
              </h2>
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

        {/* Ringkasan Kotor, Upkeep, & Stockout Loss */}
        <div className="grid grid-cols-3 gap-2.5 tabular-nums">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
            <span className="block text-[11px] text-emerald-700">
              Pemasukan Hari Ini
            </span>
            <strong className="block text-base font-bold text-emerald-900 mt-0.5">
              +{Math.round(currentDayLedger.grossRevenue)} koin
            </strong>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3">
            <span className="block text-[11px] text-rose-700">
              Upkeep Harian
            </span>
            <strong className="block text-base font-bold text-rose-900 mt-0.5">
              -{Math.round(totalDailyUpkeep)} koin
            </strong>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
            <span className="block text-[11px] text-amber-800">
              Stok Habis (Loss)
            </span>
            <strong className="block text-base font-bold text-amber-900 mt-0.5">
              {Math.round(liveMissedLoss)} koin
            </strong>
          </div>
        </div>

        {/* Rincian per Zona */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2 text-xs tabular-nums">
          <span className="block font-bold text-slate-800 mb-1">
            Pemasukan vs Biaya Perawatan per Zona
          </span>
          {ZONE_LABELS.map(({ zone, label }) => {
            const rev = Math.round(currentDayLedger.revenueByZone[zone] ?? 0);
            const upk = Math.round(liveUpkeepByZone[zone] ?? 0);
            return (
              <div key={zone} className="flex items-center justify-between">
                <span className="text-slate-600">{label}</span>
                <span>
                  <strong className="text-emerald-700">+{rev}</strong>
                  <span className="text-slate-400 mx-1">/</span>
                  <span className="text-rose-600">-{upk} koin</span>
                </span>
              </div>
            );
          })}
        </div>

        {/* Grafik Batang SVG 7 Hari Terakhir */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
          <span className="block text-xs font-bold text-slate-800 mb-2">
            Tren Arus Kas Bersih (7 Hari Terakhir)
          </span>
          <svg viewBox="0 0 460 116" className="w-full h-28">
            <line
              x1="12"
              y1="62"
              x2="448"
              y2="62"
              stroke="#cbd5e1"
              strokeWidth="1.2"
            />
            {chartPoints.map((pt, idx) => {
              const barW = 38;
              const gap = 22;
              const x = 22 + idx * (barW + gap);
              const barH = Math.max(
                3,
                Math.round((Math.abs(pt.netCashFlow) / maxAbsNet) * 44)
              );
              const isPos = pt.netCashFlow >= 0;
              const y = isPos ? 62 - barH : 62;
              return (
                <g key={`${pt.dayNumber}-${idx}`}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={isPos ? '#10b981' : '#e11d48'}
                  />
                  <text
                    x={x + barW / 2}
                    y={isPos ? y - 5 : y + barH + 12}
                    fontSize="10"
                    textAnchor="middle"
                    fill="#334155"
                  >
                    {isPos ? '+' : ''}
                    {Math.round(pt.netCashFlow)}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={110}
                    fontSize="10"
                    textAnchor="middle"
                    fill="#64748b"
                  >
                    H{pt.dayNumber}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Saran Otomatis Berbasis Data */}
        <div className="bg-teal-50 border border-teal-200 text-teal-900 rounded-2xl p-3.5 text-xs">
          <strong className="font-bold">Saran Ekonomi: </strong>
          <span>{advisorTip}</span>
        </div>
      </div>
    </div>
  );
};
