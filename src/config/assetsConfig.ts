// Target Path: src/config/assetsConfig.ts
// Katalog path aset visual (terrain rumput & sungai, bangunan level 1-3, karakter, item, ikon UI, & banner).
// Menggunakan BASE_URL Vite agar bekerja baik di localhost dev maupun subpath deployment GitHub Pages.

import { ItemId, VisitorSegmentId, WeekendEventId } from '../types/gameTypes';

function getBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const raw = metaEnv?.BASE_URL ?? '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function resolveAssetUrl(relPath: string): string {
  const clean = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  return `${getBaseUrl()}${clean}`;
}

export const TERRAIN_SPRITE_PATHS = {
  grassA: 'assets/terrain/grass_a.png',
  grassB: 'assets/terrain/grass_b.png',
  riverA: 'assets/terrain/river_a.png',
  riverB: 'assets/terrain/river_b.png',
} as const;

export const FACILITY_SPRITE_TIERS: Record<
  string,
  readonly [string, string, string]
> = {
  DIRT_TRACK: [
    'assets/buildings/dirt_track.png',
    'assets/buildings/dirt_track_l2.png',
    'assets/buildings/dirt_track_l3.png',
  ],
  RUNNING_TRACK: [
    'assets/buildings/running_track.png',
    'assets/buildings/running_track_l2.png',
    'assets/buildings/running_track_l3.png',
  ],
  PULL_UP_BAR: [
    'assets/buildings/pull_up_bar.png',
    'assets/buildings/pull_up_bar_l2.png',
    'assets/buildings/pull_up_bar_l3.png',
  ],
  PARALLEL_DIP_BARS: [
    'assets/buildings/parallel_dip_bars.png',
    'assets/buildings/parallel_dip_bars_l2.png',
    'assets/buildings/parallel_dip_bars_l3.png',
  ],
  STREET_WORKOUT_RIG: [
    'assets/buildings/street_workout_rig.png',
    'assets/buildings/street_workout_rig_l2.png',
    'assets/buildings/street_workout_rig_l3.png',
  ],
  GYM_CENTER: [
    'assets/buildings/gym_l1.png',
    'assets/buildings/gym_l2.png',
    'assets/buildings/gym_l3.png',
  ],
  CALISTHENICS_PARK: [
    'assets/buildings/calisthenics_park_l1.png',
    'assets/buildings/calisthenics_park_l2.png',
    'assets/buildings/calisthenics_park_l3.png',
  ],
  BANANA_COMPOST_FARM: [
    'assets/buildings/banana_farm.png',
    'assets/buildings/banana_farm_l2.png',
    'assets/buildings/banana_farm_l3.png',
  ],
  COCONUT_GROVE: [
    'assets/buildings/coconut_grove.png',
    'assets/buildings/coconut_grove_l2.png',
    'assets/buildings/coconut_grove_l3.png',
  ],
  COFFEE_GARDEN: [
    'assets/buildings/coffee_garden.png',
    'assets/buildings/coffee_garden_l2.png',
    'assets/buildings/coffee_garden_l3.png',
  ],
  CHICKEN_COOP: [
    'assets/buildings/chicken_coop.png',
    'assets/buildings/chicken_coop_l2.png',
    'assets/buildings/chicken_coop_l3.png',
  ],
  SMOOTHIE_KITCHEN: [
    'assets/buildings/smoothie_kitchen.png',
    'assets/buildings/smoothie_kitchen_l2.png',
    'assets/buildings/smoothie_kitchen_l3.png',
  ],
  RECOVERY_BENCH: [
    'assets/buildings/recovery_bench.png',
    'assets/buildings/recovery_bench_l2.png',
    'assets/buildings/recovery_bench_l3.png',
  ],
  ICE_BATH_LOUNGE: [
    'assets/buildings/ice_bath_lounge.png',
    'assets/buildings/ice_bath_lounge_l2.png',
    'assets/buildings/ice_bath_lounge_l3.png',
  ],
  SHADE_TREE_PARK: [
    'assets/buildings/shade_tree_park.png',
    'assets/buildings/shade_tree_park_l2.png',
    'assets/buildings/shade_tree_park_l3.png',
  ],
};

export const FACILITY_SPRITE_PATHS: Record<string, string> = Object.fromEntries(
  Object.entries(FACILITY_SPRITE_TIERS).map(([id, tiers]) => [id, tiers[0]])
);

export function getFacilitySpritePath(
  definitionId: string,
  level = 1
): string | null {
  const tiers = FACILITY_SPRITE_TIERS[definitionId];
  if (!tiers) return null;
  const idx = level <= 1 ? 0 : level === 2 ? 1 : 2;
  return tiers[idx];
}

export const VALLEY_GATE_SPRITE_PATH = 'assets/buildings/valley_gate.png';

export const VISITOR_SPRITE_PATHS: Record<VisitorSegmentId, string> = {
  BEGINNER: 'assets/characters/visitor_beginner.png',
  DISTANCE_RUNNER: 'assets/characters/visitor_runner.png',
  CALISTHENICS_ATHLETE: 'assets/characters/visitor_athlete.png',
};

export const ITEM_ICON_PATHS: Record<ItemId, string> = {
  BANANA: 'assets/items/banana.png',
  COCONUT: 'assets/items/coconut.png',
  COFFEE_BEAN: 'assets/items/coffee_bean.png',
  EGG: 'assets/items/egg.png',
  FRESH_COCONUT_WATER: 'assets/items/coconut_water.png',
  LOCAL_BLACK_COFFEE: 'assets/items/black_coffee.png',
  BANANA_OAT_SMOOTHIE: 'assets/items/banana_smoothie.png',
  RICE_EGG_PACK: 'assets/items/rice_egg_pack.png',
};

export const EVENT_BANNER_PATHS: Record<WeekendEventId, string> = {
  SUNDAY_5K_FUN_RUN: 'assets/ui/banner_fun_run.png',
  CALISTHENICS_STREET_JAM: 'assets/ui/banner_street_jam.png',
};

export const UI_ASSET_PATHS = {
  iconCoin: 'assets/ui/icon_coin.png',
  iconVisitor: 'assets/ui/icon_visitor.png',
  iconAesthetic: 'assets/ui/icon_aesthetic.png',
  iconWarehouse: 'assets/ui/icon_warehouse.png',
  iconFinance: 'assets/ui/icon_finance.png',
  iconRoad: 'assets/ui/icon_road.png',
  iconFastForward: 'assets/ui/icon_fast_forward.png',
  iconEvent: 'assets/ui/icon_event.png',
  btnPillGreen: 'assets/ui/btn_pill_green.png',
  btnPillAmber: 'assets/ui/btn_pill_amber.png',
  appIcon: 'assets/ui/app_icon.png',
} as const;
