// Target Path: src/types/gameTypes.ts
// Kontrak tipe utama Stride & Bar Valley (dikunci pada Fase 0)

export type SimSpeed = 0 | 1 | 2;

export type TerrainType = 'GRASS' | 'RIVER' | 'PATH';

export type FacilityZone =
  | 'CARDIO'
  | 'STRENGTH'
  | 'AGRICULTURE'
  | 'NUTRITION'
  | 'RECOVERY'
  | 'DECORATION';

export type VisitorSegmentId =
  | 'BEGINNER'
  | 'DISTANCE_RUNNER'
  | 'CALISTHENICS_ATHLETE';

export type VisitorState =
  | 'ENTERING'
  | 'QUEUING'
  | 'WORKOUT'
  | 'SEEKING_SERVICE'
  | 'CONSUMING'
  | 'LEAVING';

export type ItemCategory = 'RAW_MATERIAL' | 'PREPARED_NUTRITION';

export type ItemId =
  | 'BANANA'
  | 'COCONUT'
  | 'COFFEE_BEAN'
  | 'EGG'
  | 'FRESH_COCONUT_WATER'
  | 'LOCAL_BLACK_COFFEE'
  | 'BANANA_OAT_SMOOTHIE'
  | 'RICE_EGG_PACK';

export type WeekendEventId = 'SUNDAY_5K_FUN_RUN' | 'CALISTHENICS_STREET_JAM';

export interface GridCoord {
  col: number;
  row: number;
}

export interface GridTile {
  coord: GridCoord;
  terrain: TerrainType;
  occupiedByFacilityId: string | null;
  localAestheticScore: number;
}

export interface SpatialSynergyState {
  conversionBonusPct: number;
  recoveryBonusPct: number;
  aestheticPenaltyPct: number;
  activeNotes: string[];
}

export interface FacilityInstance {
  id: string;
  definitionId: string;
  zone: FacilityZone;
  origin: GridCoord;
  footprint: {
    width: number;
    height: number;
  };
  entryTile: GridCoord;
  exitTile: GridCoord;
  level: number;
  maxCapacity: number;
  ticketPrice: number;
  dailyUpkeep: number;
  rating: number;
  occupantAgentIds: string[];
  queueAgentIds: string[];
  currentDemand: number;
  congestionPenaltyPct: number;
  activeRecipeOrCropId: ItemId | null;
  productionProgressSec: number;
  spatialSynergy: SpatialSynergyState;
  lifetimeRevenue: number;
  todayRevenue: number;
  todayVisitorsServed: number;
}

export interface VisitorAgent {
  id: string;
  segment: VisitorSegmentId;
  currentTile: GridCoord;
  subTileProgress: number;
  pathQueue: GridCoord[];
  baseMoveSpeed: number;
  moveSpeedMultiplier: number;
  state: VisitorState;
  targetFacilityId: string | null;
  remainingActivitySec: number;
  waitPatienceSec: number;
  energy: number;
  fatigue: number;
  hungerThirst: number;
  budgetRemaining: number;
  satisfactionScore: number;
  disappointmentReasons: string[];
}

export interface InventoryItem {
  itemId: ItemId;
  category: ItemCategory;
  quantity: number;
  reservedQuantity: number;
  unitBaseCost: number;
  unitSellPrice: number;
  totalProducedToday: number;
  stockoutMissedSalesToday: number;
}

export interface WarehouseState {
  level: number;
  storageCap: number;
  totalStoredUnits: number;
  items: Record<ItemId, InventoryItem>;
}

export interface DailyFinancialLedger {
  dayNumber: number;
  revenueByZone: Record<FacilityZone, number>;
  upkeepByZone: Record<FacilityZone, number>;
  grossRevenue: number;
  totalUpkeep: number;
  netCashFlow: number;
  estimatedStockoutLoss: number;
  visitorsServed: number;
  visitorsDisappointed: number;
}

export interface ActiveWeekendEvent {
  eventId: WeekendEventId;
  remainingSec: number;
  arrivalMultiplier: number;
  revenueEarned: number;
  visitorsServed: number;
  visitorsDisappointed: number;
}

export interface GameState {
  schemaVersion: number;
  lastSavedAt: number;
  tickCount: number;
  dayNumber: number;
  dayTickElapsed: number;
  simSpeed: SimSpeed;
  cash: number;
  rollingNetCashPerMin: number;
  reputationScore: number;
  globalAestheticScore: number;
  gridWidth: number;
  gridHeight: number;
  entryGateTile: GridCoord;
  exitGateTile: GridCoord;
  grid: GridTile[][];
  facilities: Record<string, FacilityInstance>;
  visitors: Record<string, VisitorAgent>;
  warehouse: WarehouseState;
  weekendEventReady: boolean;
  activeEvent: ActiveWeekendEvent | null;
  currentDayLedger: DailyFinancialLedger;
  ledgerHistory: DailyFinancialLedger[];
}
