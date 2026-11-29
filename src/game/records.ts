// Run results and campaign unlocks, pulled out of GameEngine.
//
// These rules were buried in gameOver(), where they could only be exercised by
// driving a whole stage through the browser. They are plain functions over
// storage now, so the scoring/unlock edge cases (corrupted best score, final
// stage, replaying a cleared stage) are unit-testable without a renderer.

import { awardStageClear, readCampaignXp } from './campaign';
import { readInt, STORAGE_KEYS, writeString } from './storage';

/**
 * Records the best score and deepest sector at a sector checkpoint and reports
 * whether the score was a new best. The checkpoint screen promises that the
 * score is already saved, so this writes immediately; gameOver() then reuses
 * the stored value through `checkpointNewBest`.
 */
export function recordInfiniteCheckpoint(score: number, sector: number, difficulty: string) {
  const finalScore = Math.floor(score);
  const bestKey = STORAGE_KEYS.bestScore(difficulty);
  const newBest = finalScore > readInt(bestKey, { min: 0, fallback: 0 });
  if (newBest) writeString(bestKey, String(finalScore));
  if (sector > readInt(STORAGE_KEYS.bestSector, { min: 0, fallback: 0 })) {
    writeString(STORAGE_KEYS.bestSector, String(sector));
  }
  return newBest;
}

export interface RunRecordInput {
  score: number;
  sector: number;
  difficulty: string;
  /** Campaign stage, or null for INFINITE runs. */
  levelId: number | null;
  victory: boolean;
  /** A checkpoint recorded this exact score, so "best" was already improved. */
  checkpointNewBest: boolean;
  checkpointScore: number;
  /** False when this run already ended once (the ad revive continued it). */
  countRun: boolean;
}

export interface RunRecordResult {
  finalScore: number;
  newBest: boolean;
  xpEarned: number;
  totalXp: number;
  firstClear: boolean;
  unlocked: number;
  runs: number;
}

/** Score for a cleared campaign stage, including the clear bonus. */
export function clearedStageScore(score: number, levelId: number, hp: number) {
  return Math.floor(score) + 2500 * levelId + Math.max(0, Math.floor(hp)) * 10;
}

/**
 * Persists everything a finished run earns and returns the numbers the result
 * screen shows. Infinite runs never carry campaign XP; campaign runs only pay
 * out on victory, which is what made `firstClear` possible to report.
 */
export function recordRun(input: RunRecordInput, maxLevel: number): RunRecordResult {
  const finalScore = Math.floor(input.score);
  let newBest = false;

  if (input.levelId !== null) {
    const bestKey = STORAGE_KEYS.bestLevel(input.levelId);
    const previousBest = readInt(bestKey, { min: 0, fallback: 0 });
    newBest = finalScore > previousBest;
    if (newBest) writeString(bestKey, String(finalScore));
  } else {
    const bestKey = STORAGE_KEYS.bestScore(input.difficulty);
    const previousBest = readInt(bestKey, { min: 0, fallback: 0 });
    newBest = finalScore > previousBest;
    if (newBest) writeString(bestKey, String(finalScore));
    const bestSector = readInt(STORAGE_KEYS.bestSector, { min: 0, fallback: 0 });
    if (input.sector > bestSector) writeString(STORAGE_KEYS.bestSector, String(input.sector));
    // A checkpoint already saved this score, so it counts as a new best even
    // when the post-checkpoint run ended on the same number.
    newBest = newBest || (input.checkpointNewBest && input.checkpointScore === finalScore);
  }

  let xpEarned = 0;
  let totalXp = readCampaignXp();
  let firstClear = false;
  let unlocked = readInt(STORAGE_KEYS.unlockedLevel, { min: 1, max: maxLevel, fallback: 1 });

  if (input.levelId !== null && input.victory) {
    const reward = awardStageClear(input.levelId);
    xpEarned = reward.xpEarned;
    totalXp = reward.totalXp;
    firstClear = reward.firstClear;
    const next = Math.min(maxLevel, input.levelId + 1);
    if (next > unlocked) {
      unlocked = next;
      writeString(STORAGE_KEYS.unlockedLevel, String(next));
    }
  }

  const previousRuns = readInt(STORAGE_KEYS.runs, { min: 0, fallback: 0 });
  const runs = input.countRun ? previousRuns + 1 : previousRuns;
  if (input.countRun) writeString(STORAGE_KEYS.runs, String(runs));

  return { finalScore, newBest, xpEarned, totalXp, firstClear, unlocked, runs };
}
