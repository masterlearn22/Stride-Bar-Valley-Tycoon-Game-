// Target Path: src/ui/BottomBuildDrawer.tsx
// Komponen Bottom Build Drawer dengan 4 tab kategori:
// 1. Lari (Cardio) | 2. Kalistenik | 3. Kebun & Dapur | 4. Pemulihan & Dekorasi
// Menampilkan biaya bangun, biaya perawatan harian (upkeep), dan kapasitas slot masing-masing bangunan.

import React, { useState } from 'react';
import {
  FACILITY_SPRITE_PATHS,
  resolveAssetUrl,
} from '../config/assetsConfig';
import { FacilityFootprintPreset } from '../config/gridConfig';
import { FacilityZone } from '../types/gameTypes';

export type BuildDrawerTabId =
  | 'TAB_CARDIO'
  | 'TAB_CALISTHENICS'
  | 'TAB_FARM_KITCHEN'
  | 'TAB_RECOVERY_DECOR';

interface DrawerTabDefinition {
  id: BuildDrawerTabId;
  label: string;
  zones: readonly FacilityZone[];
}

const DRAWER_TABS: readonly DrawerTabDefinition[] = [
  {
    id: 'TAB_CARDIO',
    label: 'Lari (Cardio)',
    zones: ['CARDIO'],
  },
  {
    id: 'TAB_CALISTHENICS',
    label: 'Gym & Kalistenik',
    zones: ['STRENGTH'],
  },
  {
    id: 'TAB_FARM_KITCHEN',
    label: 'Kebun & Dapur',
    zones: ['AGRICULTURE', 'NUTRITION'],
  },
  {
    id: 'TAB_RECOVERY_DECOR',
    label: 'Pemulihan & Dekorasi',
    zones: ['RECOVERY', 'DECORATION'],
  },
];

export interface BottomBuildDrawerProps {
  currentCash: number;
  catalogPresets: readonly FacilityFootprintPreset[];
  activeBuildDefinitionId: string | null;
  onSelectBuildPreset: (preset: FacilityFootprintPreset | null) => void;
}

export const BottomBuildDrawer: React.FC<BottomBuildDrawerProps> = ({
  currentCash,
  catalogPresets,
  activeBuildDefinitionId,
  onSelectBuildPreset,
}) => {
  const [activeTab, setActiveTab] = useState<BuildDrawerTabId>('TAB_CARDIO');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const currentTabConfig =
    DRAWER_TABS.find((t) => t.id === activeTab) ?? DRAWER_TABS[0];

  const filteredPresets = catalogPresets.filter((preset) =>
    currentTabConfig.zones.includes(preset.zone)
  );

  return (
    <section className="w-full px-3 pb-3 pointer-events-none select-none">
      <div className="max-w-5xl mx-auto bg-white/95 border border-slate-200 rounded-3xl p-3 pointer-events-auto">
        {/* Baris Header Tab 4 Kategori */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DRAWER_TABS.map((tab) => {
              const isSelected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsCollapsed(false);
                  }}
                  className={`px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {activeBuildDefinitionId && (
              <button
                type="button"
                onClick={() => onSelectBuildPreset(null)}
                className="px-3 py-1.5 rounded-2xl text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
              >
                Batal Bangun
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="px-3 py-1.5 rounded-2xl text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200"
            >
              {isCollapsed ? 'Buka Menu' : 'Tutup'}
            </button>
          </div>
        </div>

        {/* Daftar Kartu Bangunan */}
        {!isCollapsed && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {filteredPresets.map((preset) => {
              const canAfford = currentCash >= preset.baseCost;
              const isSelected =
                activeBuildDefinitionId === preset.definitionId;

              return (
                <button
                  key={preset.definitionId}
                  type="button"
                  disabled={!canAfford}
                  onClick={() =>
                    onSelectBuildPreset(isSelected ? null : preset)
                  }
                  className={`text-left rounded-2xl p-3 border transition-colors flex flex-col justify-between ${
                    isSelected
                      ? 'bg-emerald-50 border-emerald-500'
                      : canAfford
                        ? 'bg-slate-50/90 border-slate-200 hover:border-slate-400 hover:bg-slate-100/70'
                        : 'bg-slate-100/50 border-slate-200/60 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      {FACILITY_SPRITE_PATHS[preset.definitionId] && (
                        <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center p-1 shrink-0">
                          <img
                            src={resolveAssetUrl(
                              FACILITY_SPRITE_PATHS[preset.definitionId]
                            )}
                            alt={preset.displayName}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                            {preset.displayName}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-xl bg-slate-200/80 text-slate-700 tabular-nums shrink-0">
                            {preset.footprint.width}x{preset.footprint.height}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 grid grid-cols-3 gap-1 text-[11px] tabular-nums">
                    <div>
                      <span className="block text-slate-500">Biaya</span>
                      <strong
                        className={
                          canAfford ? 'text-slate-900' : 'text-rose-600'
                        }
                      >
                        {preset.baseCost}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-slate-500">Upkeep/hr</span>
                      <strong className="text-slate-800">
                        {preset.dailyUpkeep}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-slate-500">Kapasitas</span>
                      <strong className="text-slate-800">
                        {preset.baseCapacity > 0
                          ? `${preset.baseCapacity} slot`
                          : 'Pasif'}
                      </strong>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
