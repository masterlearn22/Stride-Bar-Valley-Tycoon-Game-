// Target Path: src/config/gridConfig.ts
// Konfigurasi ukuran peta 24x24, tata letak sungai & jalan awal, katalog 13 fasilitas lintas 4 zona,
// konstanta sinergi spasial Manhattan, dan palet warna matte renderer Canvas 2D Isometric.

import { FacilityZone, GridCoord, ItemId } from '../types/gameTypes';

export interface FacilityFootprintPreset {
  definitionId: string;
  displayName: string;
  description?: string;
  zone: FacilityZone;
  footprint: {
    width: number;
    height: number;
  };
  baseCost: number;
  baseCapacity: number;
  baseTicketPrice: number;
  dailyUpkeep: number;
  baseRating: number;
  /** Tinggi visual balok isometrik pada Canvas (piksel) */
  elevationPx: number;
  /** Warna utama permukaan atap bangunan (gaya clean matte) */
  roofColor: string;
  /** Jenis tanaman/ternak otomatis untuk bangunan zona AGRICULTURE */
  defaultCropId?: ItemId | null;
}

export interface GridSystemConfig {
  dimensions: {
    width: number;  // 125 tile
    height: number; // 125 tile
  };
  isometricTile: {
    tileWidthPx: number;
    tileHeightPx: number;
  };
  initialLayout: {
    northRiverBandRows: number;
    eastRiverBandCols: number;
    mainSpinePathCol: number;
    crossAvenuePathRow: number;
    entryGate: GridCoord;
    exitGate: GridCoord;
  };
  pathBuildCost: number;
  spatialSynergy: {
    maxWorkoutExitToNutritionRadius: number;
    nutritionConversionBonusPct: number;
    maxRecoveryToNatureDistance: number;
    recoveryNatureBonusPct: number;
    agriculturePollutionStrictRadius: number;
    agricultureAestheticPenaltyPct: number;
  };
  aestheticBaseScores: {
    grass: number;
    riverBankBonus: number;
    path: number;
    decorationBonus: number;
  };
  palette: {
    background: string;
    grassEven: string;
    grassOdd: string;
    riverFill: string;
    riverRipple: string;
    pathFill: string;
    pathBorder: string;
    gridLine: string;
    validPlacementFill: string;
    validPlacementStroke: string;
    invalidPlacementFill: string;
    invalidPlacementStroke: string;
    selectedStroke: string;
  };
  sampleFacilities: Record<string, FacilityFootprintPreset>;
}

export const GRID_CONFIG: Readonly<GridSystemConfig> = {
  dimensions: {
    width: 125,
    height: 125,
  },
  isometricTile: {
    tileWidthPx: 64,
    tileHeightPx: 32,
  },
  initialLayout: {
    northRiverBandRows: 3,
    eastRiverBandCols: 4,
    mainSpinePathCol: 62,
    crossAvenuePathRow: 112,
    entryGate: { col: 62, row: 124 },
    exitGate: { col: 62, row: 124 },
  },
  pathBuildCost: 5,
  spatialSynergy: {
    maxWorkoutExitToNutritionRadius: 3,
    nutritionConversionBonusPct: 0.30,
    maxRecoveryToNatureDistance: 1,
    recoveryNatureBonusPct: 0.15,
    agriculturePollutionStrictRadius: 3,
    agricultureAestheticPenaltyPct: -0.20,
  },
  aestheticBaseScores: {
    grass: 50,
    riverBankBonus: 15,
    path: 45,
    decorationBonus: 20,
  },
  palette: {
    background: '#e9f0e6',
    grassEven: '#8fbf7f',
    grassOdd: '#86b676',
    riverFill: '#5da9c9',
    riverRipple: '#7ec0dc',
    pathFill: '#d7c7a9',
    pathBorder: '#bfa988',
    gridLine: 'rgba(44, 62, 47, 0.14)',
    validPlacementFill: 'rgba(46, 160, 88, 0.36)',
    validPlacementStroke: '#1e7e45',
    invalidPlacementFill: 'rgba(214, 64, 64, 0.36)',
    invalidPlacementStroke: '#a82828',
    selectedStroke: '#2457c5',
  },
  sampleFacilities: {
    // --- ZONA LARI (CARDIO) ---
    DIRT_TRACK: {
      definitionId: 'DIRT_TRACK',
      displayName: 'Trek Lari Tanah',
      description: 'Lintasan lari alami ramah pelari pemula.',
      zone: 'CARDIO',
      footprint: { width: 4, height: 2 },
      baseCost: 240,
      baseCapacity: 6,
      baseTicketPrice: 10,
      dailyUpkeep: 22,
      baseRating: 12,
      elevationPx: 9,
      roofColor: '#c97a4b',
      defaultCropId: null,
    },
    RUNNING_TRACK: {
      definitionId: 'RUNNING_TRACK',
      displayName: 'Lintasan Tartan 400m',
      description: 'Trek lari presisi favorit pelari jarak jauh.',
      zone: 'CARDIO',
      footprint: { width: 4, height: 2 },
      baseCost: 480,
      baseCapacity: 10,
      baseTicketPrice: 16,
      dailyUpkeep: 42,
      baseRating: 19,
      elevationPx: 11,
      roofColor: '#d96b43',
      defaultCropId: null,
    },

    // --- ZONA KALISTENIK (STRENGTH) ---
    PULL_UP_BAR: {
      definitionId: 'PULL_UP_BAR',
      displayName: 'Pull-Up Bar Besi',
      description: 'Tiang pull-up & muscle-up klasik.',
      zone: 'STRENGTH',
      footprint: { width: 1, height: 1 },
      baseCost: 120,
      baseCapacity: 3,
      baseTicketPrice: 9,
      dailyUpkeep: 11,
      baseRating: 10,
      elevationPx: 22,
      roofColor: '#5c7cfa',
      defaultCropId: null,
    },
    PARALLEL_DIP_BARS: {
      definitionId: 'PARALLEL_DIP_BARS',
      displayName: 'Parallel & Dip Bars',
      description: 'Bar sejajar untuk dips, L-sit, dan handstand.',
      zone: 'STRENGTH',
      footprint: { width: 2, height: 1 },
      baseCost: 230,
      baseCapacity: 5,
      baseTicketPrice: 13,
      dailyUpkeep: 20,
      baseRating: 15,
      elevationPx: 20,
      roofColor: '#3f51b5',
      defaultCropId: null,
    },
    STREET_WORKOUT_RIG: {
      definitionId: 'STREET_WORKOUT_RIG',
      displayName: 'Street Workout Rig',
      description: 'Rig kalistenik lengkap berkapasitas tinggi.',
      zone: 'STRENGTH',
      footprint: { width: 2, height: 2 },
      baseCost: 450,
      baseCapacity: 8,
      baseTicketPrice: 18,
      dailyUpkeep: 38,
      baseRating: 22,
      elevationPx: 26,
      roofColor: '#312e81',
      defaultCropId: null,
    },
    GYM_CENTER: {
      definitionId: 'GYM_CENTER',
      displayName: 'Gym & Fitness Center',
      description: 'Gedung gym indoor 6x6 lengkap dengan squat rack, bench press, & dumbbell.',
      zone: 'STRENGTH',
      footprint: { width: 6, height: 6 },
      baseCost: 720,
      baseCapacity: 18,
      baseTicketPrice: 22,
      dailyUpkeep: 58,
      baseRating: 28,
      elevationPx: 44,
      roofColor: '#4338ca',
      defaultCropId: null,
    },
    CALISTHENICS_PARK: {
      definitionId: 'CALISTHENICS_PARK',
      displayName: 'Taman Olahraga Calisthenics',
      description: 'Taman kalistenik luas 8x8 dengan rig multi-zona, monkey bar, & area kardio.',
      zone: 'STRENGTH',
      footprint: { width: 8, height: 8 },
      baseCost: 1150,
      baseCapacity: 28,
      baseTicketPrice: 20,
      dailyUpkeep: 76,
      baseRating: 36,
      elevationPx: 32,
      roofColor: '#3730a3',
      defaultCropId: null,
    },

    // --- ZONA KEBUN & DAPUR (AGRICULTURE & NUTRITION) ---
    BANANA_COMPOST_FARM: {
      definitionId: 'BANANA_COMPOST_FARM',
      displayName: 'Kebun Pisang',
      description: 'Panen 2 Pisang tiap 30d (jaga jarak >=3 tile dari kafe).',
      zone: 'AGRICULTURE',
      footprint: { width: 2, height: 2 },
      baseCost: 145,
      baseCapacity: 0,
      baseTicketPrice: 0,
      dailyUpkeep: 10,
      baseRating: 7,
      elevationPx: 15,
      roofColor: '#8d9b46',
      defaultCropId: 'BANANA',
    },
    COCONUT_GROVE: {
      definitionId: 'COCONUT_GROVE',
      displayName: 'Pohon Kelapa',
      description: 'Panen 2 Kelapa tiap 45d untuk Air Kelapa Segar.',
      zone: 'AGRICULTURE',
      footprint: { width: 2, height: 2 },
      baseCost: 170,
      baseCapacity: 0,
      baseTicketPrice: 0,
      dailyUpkeep: 12,
      baseRating: 7,
      elevationPx: 24,
      roofColor: '#5c9e57',
      defaultCropId: 'COCONUT',
    },
    COFFEE_GARDEN: {
      definitionId: 'COFFEE_GARDEN',
      displayName: 'Kebun Kopi Lembah',
      description: 'Panen 2 Biji Kopi tiap 60d (+25% kecepatan pengunjung).',
      zone: 'AGRICULTURE',
      footprint: { width: 2, height: 2 },
      baseCost: 195,
      baseCapacity: 0,
      baseTicketPrice: 0,
      dailyUpkeep: 14,
      baseRating: 8,
      elevationPx: 16,
      roofColor: '#7a5c43',
      defaultCropId: 'COFFEE_BEAN',
    },
    CHICKEN_COOP: {
      definitionId: 'CHICKEN_COOP',
      displayName: 'Kandang Ayam Kampung',
      description: 'Panen 3 Telur tiap 50d untuk Paket Nasi & Telur.',
      zone: 'AGRICULTURE',
      footprint: { width: 2, height: 2 },
      baseCost: 215,
      baseCapacity: 0,
      baseTicketPrice: 0,
      dailyUpkeep: 16,
      baseRating: 7,
      elevationPx: 18,
      roofColor: '#9c6b49',
      defaultCropId: 'EGG',
    },
    SMOOTHIE_KITCHEN: {
      definitionId: 'SMOOTHIE_KITCHEN',
      displayName: 'Smoothie & Protein Kitchen',
      description: 'Olah hasil kebun (+30% konversi dekat pintu keluar olahraga).',
      zone: 'NUTRITION',
      footprint: { width: 2, height: 2 },
      baseCost: 280,
      baseCapacity: 6,
      baseTicketPrice: 14,
      dailyUpkeep: 25,
      baseRating: 15,
      elevationPx: 26,
      roofColor: '#e6a13c',
      defaultCropId: null,
    },

    // --- ZONA PEMULIHAN & DEKORASI (RECOVERY & DECORATION) ---
    RECOVERY_BENCH: {
      definitionId: 'RECOVERY_BENCH',
      displayName: 'Recovery Bench Rindang',
      description: 'Pemulihan fatigue (+15% di tepi sungai atau taman).',
      zone: 'RECOVERY',
      footprint: { width: 1, height: 1 },
      baseCost: 95,
      baseCapacity: 3,
      baseTicketPrice: 7,
      dailyUpkeep: 8,
      baseRating: 9,
      elevationPx: 14,
      roofColor: '#4ca69d',
      defaultCropId: null,
    },
    ICE_BATH_LOUNGE: {
      definitionId: 'ICE_BATH_LOUNGE',
      displayName: 'Ice Bath & Recovery Lounge',
      description: 'Fasilitas fisioterapi & mandi es berkapasitas besar.',
      zone: 'RECOVERY',
      footprint: { width: 2, height: 2 },
      baseCost: 340,
      baseCapacity: 7,
      baseTicketPrice: 15,
      dailyUpkeep: 28,
      baseRating: 18,
      elevationPx: 22,
      roofColor: '#2c7a7b',
      defaultCropId: null,
    },
    SHADE_TREE_PARK: {
      definitionId: 'SHADE_TREE_PARK',
      displayName: 'Taman Pohon Rindang',
      description: 'Meningkatkan estetika lembah & bonus Recovery di sebelahnya.',
      zone: 'DECORATION',
      footprint: { width: 1, height: 1 },
      baseCost: 50,
      baseCapacity: 0,
      baseTicketPrice: 0,
      dailyUpkeep: 2,
      baseRating: 5,
      elevationPx: 28,
      roofColor: '#4c9560',
      defaultCropId: null,
    },
  },
} as const;
