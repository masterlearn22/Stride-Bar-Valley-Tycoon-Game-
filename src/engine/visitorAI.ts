// Target Path: src/engine/visitorAI.ts
// Finite State Machine (FSM) untuk karakter pengunjung (NPC) yang menghubungkan:
// - economyEngine.ts (kapasitas, penalti antrean, dan tarif layanan)
// - gridSystem.ts (entryTile, exitTile, bonus konversi +30% nutrisi & +15% recovery)
// - productionSystem.ts (pembelian menu nutrisi, buff kecepatan +25% kopi, & pemulihan energi)
// - pathfinding.ts (navigasi A* di atas tile jalan setapak PATH)

import { ECONOMY_CONFIG, EconomyConfig } from '../config/economyConfig';
import {
  NUTRITION_CONFIG,
  NutritionAndVisitorAIConfig,
} from '../config/nutritionConfig';
import { calculateCycleThroughput } from './economyEngine';
import { findPathOnWalkway } from './pathfinding';
import { purchaseNutritionForVisitor } from './productionSystem';
import {
  FacilityInstance,
  FacilityZone,
  GridCoord,
  GridTile,
  VisitorAgent,
  VisitorSegmentId,
  WarehouseState,
} from '../types/gameTypes';

const TAG_NUTRITION_DONE_OR_FAILED = '[NUTRITION_VISITED]';
const TAG_RECOVERY_DONE_OR_FAILED = '[RECOVERY_VISITED]';

export interface VisitorDepartureReview {
  visitorId: string;
  segment: VisitorSegmentId;
  finalSatisfactionScore: number;
  disappointmentReasons: string[];
}

export interface VisitorTickStepResult {
  visitors: Record<string, VisitorAgent>;
  facilities: Record<string, FacilityInstance>;
  warehouse: WarehouseState;
  revenueEarnedByZone: Record<FacilityZone, number>;
  totalRevenueEarned: number;
  departedReviews: VisitorDepartureReview[];
}

function createEmptyZoneRevenue(): Record<FacilityZone, number> {
  return {
    CARDIO: 0,
    STRENGTH: 0,
    AGRICULTURE: 0,
    NUTRITION: 0,
    RECOVERY: 0,
    DECORATION: 0,
  };
}

function cloneFacilitiesMap(
  facilities: Record<string, FacilityInstance>
): Record<string, FacilityInstance> {
  const copy: Record<string, FacilityInstance> = {};
  for (const [id, fac] of Object.entries(facilities)) {
    copy[id] = {
      ...fac,
      occupantAgentIds: [...fac.occupantAgentIds],
      queueAgentIds: [...fac.queueAgentIds],
      spatialSynergy: {
        ...fac.spatialSynergy,
        activeNotes: [...fac.spatialSynergy.activeNotes],
      },
    };
  }
  return copy;
}

/**
 * Memilih fasilitas olahraga tujuan awal sesuai preferensi segmen pengunjung
 * yang memiliki jalur jalan kaki A* valid dari gerbang masuk.
 */
function pickInitialWorkoutFacility(
  grid: readonly (readonly GridTile[])[],
  fromTile: GridCoord,
  segment: VisitorSegmentId,
  facilities: Record<string, FacilityInstance>,
  economyCfg: Readonly<EconomyConfig>
): { facility: FacilityInstance; path: GridCoord[] } | null {
  const preferredZone = economyCfg.visitorSegments[segment].primaryWorkoutZone;

  const workoutCandidates = Object.values(facilities).filter(
    (f) => f.zone === 'CARDIO' || f.zone === 'STRENGTH'
  );

  let bestMatch: {
    facility: FacilityInstance;
    path: GridCoord[];
    score: number;
  } | null = null;

  for (const fac of workoutCandidates) {
    const path = findPathOnWalkway(grid, fromTile, fac.entryTile);
    if (!path) continue;

    const zoneMatchWeight = fac.zone === preferredZone ? 2.0 : 1.0;
    const freeSlots = Math.max(0, fac.maxCapacity - fac.occupantAgentIds.length);
    const availabilityBoost = freeSlots > 0 ? 1.25 : 0.7;
    const distanceFactor = 1 / (1 + path.length * 0.08);
    const score = fac.rating * zoneMatchWeight * availabilityBoost * distanceFactor;

    if (!bestMatch || score > bestMatch.score) {
      bestMatch = { facility: fac, path, score };
    }
  }

  return bestMatch
    ? { facility: bestMatch.facility, path: bestMatch.path }
    : null;
}

/**
 * Membuat agen pengunjung baru di gerbang masuk dengan state awal ENTERING.
 * Mengembalikan null apabila belum ada fasilitas olahraga yang terhubung jalan setapak.
 */
export function spawnVisitorAgent(
  params: {
    id: string;
    segment: VisitorSegmentId;
    entryGateTile: GridCoord;
    grid: readonly (readonly GridTile[])[];
    facilities: Record<string, FacilityInstance>;
  },
  economyCfg: Readonly<EconomyConfig> = ECONOMY_CONFIG,
  nutritionCfg: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): VisitorAgent | null {
  const segCfg = economyCfg.visitorSegments[params.segment];
  const target = pickInitialWorkoutFacility(
    params.grid,
    params.entryGateTile,
    params.segment,
    params.facilities,
    economyCfg
  );

  if (!target) return null;

  // Stamina awal rendah pada Beginner diterjemahkan menjadi fatigue awal sedikit lebih tinggi
  const startingFatigue = Math.max(0, Math.round((100 - segCfg.initialStamina) * 0.45));

  return {
    id: params.id,
    segment: params.segment,
    currentTile: { ...params.entryGateTile },
    subTileProgress: 0,
    pathQueue: target.path,
    baseMoveSpeed: nutritionCfg.visitorFSM.defaultBaseMoveSpeedTilesPerSec,
    moveSpeedMultiplier: 1.0,
    state: 'ENTERING',
    targetFacilityId: target.facility.id,
    remainingActivitySec: 0,
    waitPatienceSec: nutritionCfg.visitorFSM.maxQueuePatienceSec,
    energy: segCfg.initialStamina,
    fatigue: startingFatigue,
    hungerThirst: 25,
    budgetRemaining: segCfg.defaultBudget,
    satisfactionScore: 1.0,
    disappointmentReasons: [],
  };
}

/**
 * Menggerakkan agen di sepanjang pathQueue sejauh (baseMoveSpeed * moveSpeedMultiplier * dtSec) tile.
 * Mengembalikan true apabila agen sudah tiba di tile tujuan akhir.
 */
function advanceAgentAlongPath(agent: VisitorAgent, dtSec: number): boolean {
  if (agent.pathQueue.length === 0) {
    agent.subTileProgress = 0;
    return true;
  }

  const speedTilesPerSec =
    Math.max(0.1, agent.baseMoveSpeed) * Math.max(0.25, agent.moveSpeedMultiplier);
  let totalProgress = agent.subTileProgress + speedTilesPerSec * Math.max(0, dtSec);

  while (totalProgress >= 1.0 && agent.pathQueue.length > 0) {
    const nextStep = agent.pathQueue.shift()!;
    agent.currentTile = { ...nextStep };
    totalProgress -= 1.0;
  }

  agent.subTileProgress = agent.pathQueue.length === 0 ? 0 : totalProgress;
  return agent.pathQueue.length === 0;
}

/**
 * Mencari fasilitas layanan terdekat (NUTRITION atau RECOVERY) melalui jalur A*.
 * Untuk NUTRITION, bonus sinergi spasial +30% meningkatkan skor ketertarikan pengunjung.
 */
function findBestServiceFacility(
  grid: readonly (readonly GridTile[])[],
  fromTile: GridCoord,
  zone: 'NUTRITION' | 'RECOVERY',
  facilities: Record<string, FacilityInstance>
): { facility: FacilityInstance; path: GridCoord[] } | null {
  const candidates = Object.values(facilities).filter((f) => f.zone === zone);

  let best: {
    facility: FacilityInstance;
    path: GridCoord[];
    effectiveDistance: number;
  } | null = null;

  for (const fac of candidates) {
    const path = findPathOnWalkway(grid, fromTile, fac.entryTile);
    if (!path) continue;

    const synergyBoost =
      zone === 'NUTRITION' ? 1 + fac.spatialSynergy.conversionBonusPct : 1 + fac.spatialSynergy.recoveryBonusPct;
    const effectiveDistance = (path.length + 1) / Math.max(0.5, synergyBoost);

    if (!best || effectiveDistance < best.effectiveDistance) {
      best = { facility: fac, path, effectiveDistance };
    }
  }

  return best ? { facility: best.facility, path: best.path } : null;
}

function transitionAgentToLeaving(
  agent: VisitorAgent,
  grid: readonly (readonly GridTile[])[],
  exitGateTile: GridCoord
): void {
  const pathToExit = findPathOnWalkway(grid, agent.currentTile, exitGateTile);
  agent.state = 'LEAVING';
  agent.targetFacilityId = null;
  agent.remainingActivitySec = 0;
  agent.pathQueue = pathToExit ?? [];
}

/**
 * Mengevaluasi kebutuhan fisiologis pengunjung setelah selesai berlatih atau selesai menggunakan layanan:
 * 1. Jika Hunger/Thirst > 60% (dan belum mencoba dapur pada kunjungan ini) -> cari NUTRITION terdekat.
 * 2. Jika Fatigue > 75% (dan belum mencoba recovery pada kunjungan ini) -> cari RECOVERY terdekat.
 * 3. Jika keduanya terpenuhi atau tidak ada fasilitas yang terjangkau -> kembali ke gerbang keluar (LEAVING).
 */
function routePostActivityNeeds(
  agent: VisitorAgent,
  grid: readonly (readonly GridTile[])[],
  facilities: Record<string, FacilityInstance>,
  exitGateTile: GridCoord,
  internalVisitedFlags: Set<string>,
  nutritionCfg: Readonly<NutritionAndVisitorAIConfig>
): void {
  const needsNutrition =
    agent.hungerThirst > nutritionCfg.visitorFSM.hungerThirstServiceThreshold &&
    !internalVisitedFlags.has(TAG_NUTRITION_DONE_OR_FAILED);

  if (needsNutrition) {
    const nutritionTarget = findBestServiceFacility(
      grid,
      agent.currentTile,
      'NUTRITION',
      facilities
    );
    if (nutritionTarget) {
      agent.state = 'SEEKING_SERVICE';
      agent.targetFacilityId = nutritionTarget.facility.id;
      agent.pathQueue = nutritionTarget.path;
      return;
    }
    internalVisitedFlags.add(TAG_NUTRITION_DONE_OR_FAILED);
    agent.disappointmentReasons.push('Tidak menemukan kedai nutrisi saat lapar/haus');
    agent.satisfactionScore = Math.max(0.1, agent.satisfactionScore - 0.12);
  }

  const needsRecovery =
    agent.fatigue > nutritionCfg.visitorFSM.fatigueRecoveryThreshold &&
    !internalVisitedFlags.has(TAG_RECOVERY_DONE_OR_FAILED);

  if (needsRecovery) {
    const recoveryTarget = findBestServiceFacility(
      grid,
      agent.currentTile,
      'RECOVERY',
      facilities
    );
    if (recoveryTarget) {
      agent.state = 'SEEKING_SERVICE';
      agent.targetFacilityId = recoveryTarget.facility.id;
      agent.pathQueue = recoveryTarget.path;
      return;
    }
    internalVisitedFlags.add(TAG_RECOVERY_DONE_OR_FAILED);
    agent.disappointmentReasons.push('Tidak menemukan area pemulihan saat kelelahan');
    agent.satisfactionScore = Math.max(0.1, agent.satisfactionScore - 0.12);
  }

  transitionAgentToLeaving(agent, grid, exitGateTile);
}

function tryEnterWorkoutSlot(
  agent: VisitorAgent,
  facility: FacilityInstance,
  revenueByZone: Record<FacilityZone, number>,
  economyCfg: Readonly<EconomyConfig>,
  nutritionCfg: Readonly<NutritionAndVisitorAIConfig>
): boolean {
  if (facility.occupantAgentIds.length >= facility.maxCapacity) {
    return false;
  }

  const currentDemand =
    facility.occupantAgentIds.length + facility.queueAgentIds.length + 1;
  const throughput = calculateCycleThroughput(
    {
      demand: currentDemand,
      capacityK: facility.maxCapacity,
      ticketPrice: facility.ticketPrice,
      baseDurationSec: nutritionCfg.visitorFSM.defaultWorkoutDurationSec,
      baseSatisfactionMultiplier: agent.satisfactionScore,
    },
    economyCfg
  );

  agent.budgetRemaining -= facility.ticketPrice;
  const earned = facility.ticketPrice * throughput.effectiveSatisfactionMultiplier;

  facility.occupantAgentIds.push(agent.id);
  facility.currentDemand = currentDemand;
  facility.congestionPenaltyPct = throughput.satisfactionPenaltyPct;
  facility.todayRevenue += earned;
  facility.lifetimeRevenue += earned;
  facility.todayVisitorsServed += 1;
  revenueByZone[facility.zone] += earned;

  if (throughput.isCongested) {
    agent.satisfactionScore = Math.max(
      0.1,
      agent.satisfactionScore - throughput.satisfactionPenaltyPct
    );
  } else if (facility.level > 1) {
    agent.satisfactionScore = Math.min(
      1.5,
      agent.satisfactionScore + Math.min(0.15, 0.04 * (facility.level - 1))
    );
  }

  const levelSpeedFactor =
    1 + Math.min(0.45, 0.12 * Math.max(0, facility.level - 1));
  agent.state = 'WORKOUT';
  agent.remainingActivitySec = Math.max(
    4,
    throughput.effectiveDurationSec / levelSpeedFactor
  );
  return true;
}

/**
 * Menjalankan 1 langkah simulasi FSM untuk seluruh pengunjung aktif di peta.
 */
export function tickVisitorAgents(
  params: {
    grid: readonly (readonly GridTile[])[];
    visitors: Record<string, VisitorAgent>;
    facilities: Record<string, FacilityInstance>;
    warehouse: WarehouseState;
    exitGateTile: GridCoord;
    dtSec: number;
  },
  economyCfg: Readonly<EconomyConfig> = ECONOMY_CONFIG,
  nutritionCfg: Readonly<NutritionAndVisitorAIConfig> = NUTRITION_CONFIG
): VisitorTickStepResult {
  const nextFacilities = cloneFacilitiesMap(params.facilities);
  let currentWarehouse = params.warehouse;
  const nextVisitors: Record<string, VisitorAgent> = {};
  const revenueEarnedByZone = createEmptyZoneRevenue();
  const departedReviews: VisitorDepartureReview[] = [];

  for (const rawAgent of Object.values(params.visitors)) {
    const agent: VisitorAgent = {
      ...rawAgent,
      currentTile: { ...rawAgent.currentTile },
      pathQueue: rawAgent.pathQueue.map((p) => ({ ...p })),
      disappointmentReasons: [...rawAgent.disappointmentReasons],
    };

    // Simpan penanda layanan yang sudah dikunjungi berdasarkan riwayat internal
    const visitedFlags = new Set<string>();
    if (agent.moveSpeedMultiplier > 1.0 || agent.disappointmentReasons.some((r) => r.includes('nutrisi'))) {
      visitedFlags.add(TAG_NUTRITION_DONE_OR_FAILED);
    }

    switch (agent.state) {
      case 'ENTERING': {
        const arrived = advanceAgentAlongPath(agent, params.dtSec);
        if (arrived) {
          const fac = agent.targetFacilityId
            ? nextFacilities[agent.targetFacilityId]
            : undefined;

          if (!fac) {
            transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
            break;
          }

          if (agent.budgetRemaining < fac.ticketPrice) {
            agent.disappointmentReasons.push('Harga tiket fasilitas olahraga terlalu mahal');
            agent.satisfactionScore = Math.max(0.1, agent.satisfactionScore - 0.2);
            transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
            break;
          }

          const entered = tryEnterWorkoutSlot(
            agent,
            fac,
            revenueEarnedByZone,
            economyCfg,
            nutritionCfg
          );

          if (!entered) {
            if (!fac.queueAgentIds.includes(agent.id)) {
              fac.queueAgentIds.push(agent.id);
            }
            fac.currentDemand =
              fac.occupantAgentIds.length + fac.queueAgentIds.length;
            agent.state = 'QUEUING';
            agent.waitPatienceSec = nutritionCfg.visitorFSM.maxQueuePatienceSec;
          }
        }
        break;
      }

      case 'QUEUING': {
        const fac = agent.targetFacilityId
          ? nextFacilities[agent.targetFacilityId]
          : undefined;

        if (!fac) {
          transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
          break;
        }

        const isFirstInQueue = fac.queueAgentIds[0] === agent.id;
        if (isFirstInQueue && fac.occupantAgentIds.length < fac.maxCapacity) {
          fac.queueAgentIds.shift();
          tryEnterWorkoutSlot(
            agent,
            fac,
            revenueEarnedByZone,
            economyCfg,
            nutritionCfg
          );
          break;
        }

        agent.waitPatienceSec -= params.dtSec;
        if (agent.waitPatienceSec <= 0) {
          fac.queueAgentIds = fac.queueAgentIds.filter((id) => id !== agent.id);
          agent.disappointmentReasons.push('Antrean fasilitas olahraga terlalu lama');
          agent.satisfactionScore = Math.max(0.1, agent.satisfactionScore - 0.25);
          transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
        }
        break;
      }

      case 'WORKOUT': {
        const segCfg = economyCfg.visitorSegments[agent.segment];
        agent.fatigue = Math.min(
          100,
          agent.fatigue + nutritionCfg.visitorFSM.workoutFatigueGainPerSec * params.dtSec
        );
        agent.hungerThirst = Math.min(
          100,
          agent.hungerThirst +
            nutritionCfg.visitorFSM.workoutHungerThirstGainPerSec *
              segCfg.hydrationHungerMultiplier *
              params.dtSec
        );
        agent.energy = Math.max(
          0,
          agent.energy - nutritionCfg.visitorFSM.workoutEnergyDrainPerSec * params.dtSec
        );
        agent.remainingActivitySec -= params.dtSec;

        if (agent.remainingActivitySec <= 0) {
          const fac = agent.targetFacilityId
            ? nextFacilities[agent.targetFacilityId]
            : undefined;
          if (fac) {
            fac.occupantAgentIds = fac.occupantAgentIds.filter(
              (id) => id !== agent.id
            );
            agent.currentTile = { ...fac.exitTile };
          }
          agent.targetFacilityId = null;
          routePostActivityNeeds(
            agent,
            params.grid,
            nextFacilities,
            params.exitGateTile,
            visitedFlags,
            nutritionCfg
          );
        }
        break;
      }

      case 'SEEKING_SERVICE': {
        const arrived = advanceAgentAlongPath(agent, params.dtSec);
        if (arrived) {
          const serviceFac = agent.targetFacilityId
            ? nextFacilities[agent.targetFacilityId]
            : undefined;

          if (!serviceFac) {
            transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
            break;
          }

          if (serviceFac.zone === 'NUTRITION') {
            visitedFlags.add(TAG_NUTRITION_DONE_OR_FAILED);
            const purchase = purchaseNutritionForVisitor(
              currentWarehouse,
              agent.segment,
              agent.budgetRemaining,
              undefined,
              nutritionCfg
            );
            currentWarehouse = purchase.warehouse;

            if (purchase.purchased) {
              agent.budgetRemaining -= purchase.pricePaid;
              agent.energy = Math.min(100, agent.energy + purchase.energyRestored);
              agent.hungerThirst = Math.max(
                0,
                agent.hungerThirst - purchase.hungerThirstReduced
              );
              agent.moveSpeedMultiplier = Math.max(
                agent.moveSpeedMultiplier,
                purchase.moveSpeedMultiplierBuff
              );

              // Terapkan dampak kepuasan (termasuk penalti -20% jika kafe dekat kompos)
              const aestheticDelta =
                0.12 + serviceFac.spatialSynergy.aestheticPenaltyPct;
              agent.satisfactionScore = Math.min(
                1.5,
                Math.max(0.1, agent.satisfactionScore + aestheticDelta)
              );

              serviceFac.occupantAgentIds.push(agent.id);
              serviceFac.todayRevenue += purchase.pricePaid;
              serviceFac.lifetimeRevenue += purchase.pricePaid;
              serviceFac.todayVisitorsServed += 1;
              revenueEarnedByZone.NUTRITION += purchase.pricePaid;

              const levelSpeedFactor =
                1 + Math.min(0.45, 0.12 * Math.max(0, serviceFac.level - 1));
              agent.state = 'CONSUMING';
              agent.remainingActivitySec = Math.max(
                2,
                nutritionCfg.visitorFSM.defaultConsumeDurationSec / levelSpeedFactor
              );
            } else {
              agent.disappointmentReasons.push('Stok menu nutrisi di dapur habis');
              agent.satisfactionScore = Math.max(
                0.1,
                agent.satisfactionScore - 0.18
              );
              agent.currentTile = { ...serviceFac.exitTile };
              agent.targetFacilityId = null;
              routePostActivityNeeds(
                agent,
                params.grid,
                nextFacilities,
                params.exitGateTile,
                visitedFlags,
                nutritionCfg
              );
            }
          } else if (serviceFac.zone === 'RECOVERY') {
            visitedFlags.add(TAG_RECOVERY_DONE_OR_FAILED);
            if (
              serviceFac.occupantAgentIds.length < serviceFac.maxCapacity &&
              agent.budgetRemaining >= serviceFac.ticketPrice
            ) {
              agent.budgetRemaining -= serviceFac.ticketPrice;

              // Bonus +15% pemulihan fatigue jika Recovery Bench berada di sebelah sungai/taman!
              const effectiveFatigueRecovery =
                nutritionCfg.visitorFSM.baseRecoveryFatigueReduction *
                (1 + serviceFac.spatialSynergy.recoveryBonusPct);
              agent.fatigue = Math.max(
                0,
                agent.fatigue - effectiveFatigueRecovery
              );
              agent.energy = Math.min(
                100,
                agent.energy + nutritionCfg.visitorFSM.baseRecoveryEnergyRestore
              );

              const aestheticDelta =
                0.1 + serviceFac.spatialSynergy.aestheticPenaltyPct;
              agent.satisfactionScore = Math.min(
                1.5,
                Math.max(0.1, agent.satisfactionScore + aestheticDelta)
              );

              serviceFac.occupantAgentIds.push(agent.id);
              serviceFac.todayRevenue += serviceFac.ticketPrice;
              serviceFac.lifetimeRevenue += serviceFac.ticketPrice;
              serviceFac.todayVisitorsServed += 1;
              revenueEarnedByZone.RECOVERY += serviceFac.ticketPrice;

              const levelSpeedFactor =
                1 + Math.min(0.45, 0.12 * Math.max(0, serviceFac.level - 1));
              agent.state = 'CONSUMING';
              agent.remainingActivitySec = Math.max(
                3,
                nutritionCfg.visitorFSM.defaultRecoveryDurationSec / levelSpeedFactor
              );
            } else {
              agent.disappointmentReasons.push(
                'Area pemulihan penuh atau tidak terjangkau anggaran'
              );
              agent.satisfactionScore = Math.max(
                0.1,
                agent.satisfactionScore - 0.12
              );
              transitionAgentToLeaving(agent, params.grid, params.exitGateTile);
            }
          }
        }
        break;
      }

      case 'CONSUMING': {
        agent.remainingActivitySec -= params.dtSec;
        if (agent.remainingActivitySec <= 0) {
          const serviceFac = agent.targetFacilityId
            ? nextFacilities[agent.targetFacilityId]
            : undefined;
          if (serviceFac) {
            serviceFac.occupantAgentIds = serviceFac.occupantAgentIds.filter(
              (id) => id !== agent.id
            );
            agent.currentTile = { ...serviceFac.exitTile };
            if (serviceFac.zone === 'NUTRITION') {
              visitedFlags.add(TAG_NUTRITION_DONE_OR_FAILED);
            } else if (serviceFac.zone === 'RECOVERY') {
              visitedFlags.add(TAG_RECOVERY_DONE_OR_FAILED);
            }
          }
          agent.targetFacilityId = null;
          routePostActivityNeeds(
            agent,
            params.grid,
            nextFacilities,
            params.exitGateTile,
            visitedFlags,
            nutritionCfg
          );
        }
        break;
      }

      case 'LEAVING': {
        const exited = advanceAgentAlongPath(agent, params.dtSec);
        if (exited) {
          departedReviews.push({
            visitorId: agent.id,
            segment: agent.segment,
            finalSatisfactionScore: agent.satisfactionScore,
            disappointmentReasons: agent.disappointmentReasons,
          });
          // Jangan masukkan kembali ke nextVisitors karena agen sudah keluar dari gerbang
          continue;
        }
        break;
      }
    }

    nextVisitors[agent.id] = agent;
  }

  const totalRevenueEarned = Object.values(revenueEarnedByZone).reduce(
    (sum, v) => sum + v,
    0
  );

  return {
    visitors: nextVisitors,
    facilities: nextFacilities,
    warehouse: currentWarehouse,
    revenueEarnedByZone,
    totalRevenueEarned,
    departedReviews,
  };
}
