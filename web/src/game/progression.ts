import { DEFAULT_HARDWARE_SELECTION, FC_BOARD_PROFILES, GPS_MODULE_PROFILES } from '../sim/hardwareCatalog';
import type { FcBoardId, GpsModuleId, PackCells } from '../sim/types';
import { LEVELS, SHOP_ITEMS } from './levels';

/* Game — Offline local persistence and progression rules
   All player progress (coins, stars, unlocked levels, certification exams, equipped
   cosmetics, 4S/6S pack preference, and selected FC/GPS boards) is stored locally. */

export const STORAGE_KEY = 'drone_play_progress_v1';

export interface ExamResultRecord {
  score: number;
  timeSec: number;
  passed: boolean;
}

export interface PlayerProgress {
  version: 1;
  coins: number;
  xp: number;
  completedLevels: Record<string, { stars: 1 | 2 | 3; bestCoins: number }>;
  examResults: Record<string, ExamResultRecord>;
  ownedShopIds: string[];
  equippedMatId: string;
  equippedMotorId: string;
  equippedStackId: string;
  equippedGrommetId: string;
  selectedFcBoardId: FcBoardId;
  selectedGpsModuleId: GpsModuleId;
  selectedPackCells: PackCells;
}

export interface TechnicianRank {
  title: string;
  minXp: number;
  nextXp: number | null;
}

export const TECHNICIAN_RANKS: TechnicianRank[] = [
  { title: 'Bench Apprentice', minXp: 0, nextXp: 150 },
  { title: 'Solder Tech', minXp: 150, nextXp: 400 },
  { title: 'FPV Builder', minXp: 400, nextXp: 800 },
  { title: 'Flight Systems Tech', minXp: 800, nextXp: 1400 },
  { title: 'Senior Avionics Eng.', minXp: 1400, nextXp: 2200 },
  { title: 'Master Drone Engineer', minXp: 2200, nextXp: null },
];

export function createDefaultProgress(): PlayerProgress {
  return {
    version: 1,
    coins: 0,
    xp: 0,
    completedLevels: {},
    examResults: {},
    ownedShopIds: ['mat_slate', 'motor_gunmetal', 'stack_brass', 'grom_yellow'],
    equippedMatId: 'mat_slate',
    equippedMotorId: 'motor_gunmetal',
    equippedStackId: 'stack_brass',
    equippedGrommetId: 'grom_yellow',
    selectedFcBoardId: DEFAULT_HARDWARE_SELECTION.fcBoardId,
    selectedGpsModuleId: DEFAULT_HARDWARE_SELECTION.gpsModuleId,
    selectedPackCells: 4,
  };
}

export function getTechnicianRank(xp: number): TechnicianRank {
  let rank = TECHNICIAN_RANKS[0];
  for (const r of TECHNICIAN_RANKS) {
    if (xp >= r.minXp) rank = r;
  }
  return rank;
}

export function getStructuredExercises() {
  return LEVELS.filter((l) => !l.isSandbox && !l.isReference && !l.isExam);
}

export function getExamLevels() {
  return LEVELS.filter((l) => Boolean(l.isExam));
}

export function getCompletedExerciseCount(progress: PlayerProgress): {
  completed: number;
  total: number;
} {
  const structured = getStructuredExercises();
  const completed = structured.filter((l) => Boolean(progress.completedLevels[l.id])).length;
  return { completed, total: structured.length };
}

export function areAllExercisesCompleted(progress: PlayerProgress): boolean {
  const { completed, total } = getCompletedExerciseCount(progress);
  return total > 0 && completed >= total;
}

export function isLevelUnlocked(progress: PlayerProgress, levelId: string): boolean {
  const level = LEVELS.find((l) => l.id === levelId);
  if (!level) return false;
  if (level.isReference) return areAllExercisesCompleted(progress);
  if (level.isExam) {
    if (level.number === 101) return true;
    const prevExam = LEVELS.find((l) => l.isExam && l.number === level.number - 1);
    if (!prevExam) return true;
    return Boolean(progress.examResults[prevExam.id]?.passed || progress.completedLevels[prevExam.id]);
  }
  if (level.number === 1 || level.isSandbox) return true;
  const prevLevel = LEVELS.find((l) => l.number === level.number - 1);
  if (!prevLevel) return true;
  return Boolean(progress.completedLevels[prevLevel.id]);
}

export function recordLevelCompletion(
  progress: PlayerProgress,
  levelId: string,
  stars: 1 | 2 | 3,
  coinsEarned: number,
): { next: PlayerProgress; coinsDelta: number; xpDelta: number; firstClear: boolean } {
  const existing = progress.completedLevels[levelId];
  const firstClear = !existing;
  const prevCoins = existing?.bestCoins ?? 0;
  const coinsDelta = Math.max(0, coinsEarned - prevCoins);
  const bestStars = existing ? (Math.max(existing.stars, stars) as 1 | 2 | 3) : stars;
  const xpDelta = firstClear
    ? 100 + stars * 40
    : bestStars > (existing?.stars ?? 0)
      ? (bestStars - (existing?.stars ?? 0)) * 40
      : 0;

  const next: PlayerProgress = {
    ...progress,
    coins: progress.coins + coinsDelta,
    xp: progress.xp + xpDelta,
    completedLevels: {
      ...progress.completedLevels,
      [levelId]: {
        stars: bestStars,
        bestCoins: Math.max(prevCoins, coinsEarned),
      },
    },
  };

  return { next, coinsDelta, xpDelta, firstClear };
}

export function recordExamResult(
  progress: PlayerProgress,
  levelId: string,
  score: number,
  timeSec: number,
  passed: boolean,
  coinsEarned: number,
): { next: PlayerProgress; coinsDelta: number; xpDelta: number; firstPass: boolean } {
  const prev = progress.examResults[levelId];
  const firstPass = passed && !prev?.passed;
  let working = progress;
  let coinsDelta = 0;
  let xpDelta = 0;

  if (passed) {
    const stars: 1 | 2 | 3 = score >= 95 ? 3 : score >= 85 ? 2 : 1;
    const rec = recordLevelCompletion(progress, levelId, stars, coinsEarned);
    working = rec.next;
    coinsDelta = rec.coinsDelta;
    xpDelta = rec.xpDelta;
  }

  const bestScore = prev ? Math.max(prev.score, score) : score;
  const bestTime = prev && prev.passed && passed ? Math.min(prev.timeSec, timeSec) : timeSec;

  const next: PlayerProgress = {
    ...working,
    examResults: {
      ...working.examResults,
      [levelId]: {
        score: bestScore,
        timeSec: bestTime,
        passed: Boolean(prev?.passed || passed),
      },
    },
  };

  return { next, coinsDelta, xpDelta, firstPass };
}

export function purchaseOrEquipShopItem(
  progress: PlayerProgress,
  itemId: string,
): { ok: boolean; next: PlayerProgress; message: string } {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) {
    return { ok: false, next: progress, message: 'Unknown bench item.' };
  }

  const alreadyOwned = progress.ownedShopIds.includes(item.id);
  if (!alreadyOwned && progress.coins < item.cost) {
    return {
      ok: false,
      next: progress,
      message: `Need ${item.cost - progress.coins} more coins to unlock ${item.name}.`,
    };
  }

  const ownedShopIds = alreadyOwned
    ? progress.ownedShopIds
    : [...progress.ownedShopIds, item.id];

  const next: PlayerProgress = {
    ...progress,
    coins: alreadyOwned ? progress.coins : progress.coins - item.cost,
    ownedShopIds,
    equippedMatId: item.category === 'mat' ? item.id : progress.equippedMatId,
    equippedMotorId: item.category === 'motors' ? item.id : progress.equippedMotorId,
    equippedStackId: item.category === 'stack' ? item.id : progress.equippedStackId,
    equippedGrommetId: item.category === 'grommets' ? item.id : progress.equippedGrommetId,
  };

  return {
    ok: true,
    next,
    message: alreadyOwned ? `Equipped ${item.name}.` : `Unlocked & equipped ${item.name}!`,
  };
}

export function loadProgress(): PlayerProgress {
  try {
    if (typeof localStorage === 'undefined') return createDefaultProgress();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    if (parsed.version !== 1 || typeof parsed.coins !== 'number') {
      return createDefaultProgress();
    }
    const defaults = createDefaultProgress();
    const validFc =
      parsed.selectedFcBoardId && parsed.selectedFcBoardId in FC_BOARD_PROFILES
        ? parsed.selectedFcBoardId
        : defaults.selectedFcBoardId;
    const validGps =
      parsed.selectedGpsModuleId && parsed.selectedGpsModuleId in GPS_MODULE_PROFILES
        ? parsed.selectedGpsModuleId
        : defaults.selectedGpsModuleId;
    const validPack: PackCells = parsed.selectedPackCells === 6 ? 6 : 4;
    return {
      ...defaults,
      ...parsed,
      selectedFcBoardId: validFc,
      selectedGpsModuleId: validGps,
      selectedPackCells: validPack,
      equippedStackId: parsed.equippedStackId ?? defaults.equippedStackId,
      equippedGrommetId: parsed.equippedGrommetId ?? defaults.equippedGrommetId,
      ownedShopIds: Array.isArray(parsed.ownedShopIds)
        ? Array.from(
            new Set([
              'mat_slate',
              'motor_gunmetal',
              'stack_brass',
              'grom_yellow',
              ...parsed.ownedShopIds,
            ]),
          )
        : defaults.ownedShopIds,
      completedLevels: parsed.completedLevels ?? {},
      examResults: parsed.examResults ?? {},
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota exceptions gracefully
  }
}
