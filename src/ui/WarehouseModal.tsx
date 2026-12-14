// Target Path: src/ui/WarehouseModal.tsx
// Modal manajemen Gudang (StorageCap), stok bahan mentah kebun, stok menu siap saji dapur,
// upgrade kapasitas gudang, serta tombol uji simulasi offline +1 jam dan reset permainan.

import React from 'react';
import {
  ITEM_ICON_PATHS,
  resolveAssetUrl,
  UI_ASSET_PATHS,
} from '../config/assetsConfig';
import { NUTRITION_CONFIG } from '../config/nutritionConfig';
import { getWarehouseUpgradeCost } from '../engine/productionSystem';
import { WarehouseState } from '../types/gameTypes';

export interface WarehouseModalProps {
  warehouse: WarehouseState;
  currentCash: number;
  onUpgradeWarehouse: () => void;
  onSimulateOneHourOffline: () => void;
  onResetValley: () => void;
  onClose: () => void;
}

export const WarehouseModal: React.FC<WarehouseModalProps> = ({
  warehouse,
  currentCash,
  onUpgradeWarehouse,
  onSimulateOneHourOffline,
  onResetValley,
  onClose,
}) => {
  const upgradeCost = Math.round(getWarehouseUpgradeCost(warehouse.level));
  const canAfford = currentCash >= upgradeCost;
  const fillPct = Math.min(
    100,
    Math.round((warehouse.totalStoredUnits / Math.max(1, warehouse.storageCap)) * 100)
  );

  const allMeta = Object.values(NUTRITION_CONFIG.items);
  const rawList = allMeta.filter((m) => m.category === 'RAW_MATERIAL');
  const prepList = allMeta.filter((m) => m.category === 'PREPARED_NUTRITION');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 select-none">
      <div className="w-full max-w-xl max-h-[88dvh] overflow-y-auto bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center p-1.5 shrink-0">
              <img
                src={resolveAssetUrl(UI_ASSET_PATHS.iconWarehouse)}
                alt=""
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-xl bg-slate-100 text-slate-600">
                Rantai Pasok &amp; Penyimpanan Lokal
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                Gudang Agrikultur &amp; Dapur Nutrisi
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

        {/* Status StorageCap */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Kapasitas Gudang (Level {warehouse.level})
            </span>
            <strong className="font-bold text-slate-900 tabular-nums">
              {warehouse.totalStoredUnits} / {warehouse.storageCap} unit
            </strong>
          </div>
          <div className="mt-2 w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                fillPct >= 95 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${fillPct}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Jika penuh, progres panen kebun tertahan di 100% tanpa membuang bahan.
            </span>
            <button
              type="button"
              disabled={!canAfford}
              onClick={onUpgradeWarehouse}
              className={`px-3.5 py-2 rounded-2xl text-xs font-semibold tabular-nums transition-colors ${
                canAfford
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              Upgrade (+{NUTRITION_CONFIG.warehouse.storageGainPerUpgradeLevel} Slot •{' '}
              {upgradeCost} koin)
            </button>
          </div>
        </div>

        {/* Bahan Mentah */}
        <div>
          <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
            Bahan Mentah Kebun &amp; Kandang
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {rawList.map((meta) => {
              const slot = warehouse.items[meta.itemId];
              return (
                <div
                  key={meta.itemId}
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 tabular-nums"
                >
                  <div className="flex items-center gap-2">
                    <img
                      src={resolveAssetUrl(ITEM_ICON_PATHS[meta.itemId])}
                      alt={meta.displayName}
                      className="w-8 h-8 object-contain shrink-0"
                    />
                    <span className="block text-xs font-semibold text-slate-800 leading-tight">
                      {meta.displayName}
                    </span>
                  </div>
                  <strong className="block text-base font-bold text-slate-900 mt-1.5">
                    {slot.quantity} unit
                  </strong>
                  <span className="block text-[10px] text-slate-500 mt-0.5">
                    Panen hari ini: {slot.totalProducedToday}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Produk Olahan Dapur */}
        <div>
          <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
            Menu Siap Saji Dapur Nutrisi
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {prepList.map((meta) => {
              const slot = warehouse.items[meta.itemId];
              return (
                <div
                  key={meta.itemId}
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 tabular-nums"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={resolveAssetUrl(ITEM_ICON_PATHS[meta.itemId])}
                        alt={meta.displayName}
                        className="w-8 h-8 object-contain shrink-0"
                      />
                      <span className="text-xs font-semibold text-slate-800 leading-tight">
                        {meta.displayName}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                      {meta.unitSellPrice} koin
                    </span>
                  </div>
                  <strong className="block text-base font-bold text-slate-900 mt-1">
                    {slot.quantity} porsi
                  </strong>
                  {slot.stockoutMissedSalesToday > 0 ? (
                    <span className="block text-[10px] font-semibold text-rose-600 mt-0.5">
                      Kehabisan stok hari ini: {slot.stockoutMissedSalesToday}x
                    </span>
                  ) : (
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      +{meta.energyRestoreAmount}% energi
                      {meta.moveSpeedMultiplierBuff > 1
                        ? ' • +25% kecepatan'
                        : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Kontrol Penyimpanan Offline */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-600">
            <strong>Auto-Save Offline Aktif</strong> (Maks 8 jam @ efisiensi 60%).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSimulateOneHourOffline}
              className="px-3 py-1.5 rounded-2xl text-xs font-semibold bg-slate-200/80 hover:bg-slate-300/80 text-slate-800"
            >
              Uji Offline +1 Jam
            </button>
            <button
              type="button"
              onClick={onResetValley}
              className="px-3 py-1.5 rounded-2xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
            >
              Reset Lembah
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
