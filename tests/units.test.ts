import { beforeEach, describe, expect, it } from 'vitest';
import {
  CAMPAIGN_LOADOUT_KEY,
  CAMPAIGN_XP_KEY,
  MAX_BONUS_RANK,
  TOTAL_BONUS_RANKS,
  awardStageClear,
  countBonusRanks,
  getBonusInvestedXp,
  getBonusUpgradeCost,
  purchaseInitialBonus,
  readCampaignXp,
  readInitialBonuses,
  refundInitialBonus,
  resetInitialBonuses,
  sanitizeBonusLoadout,
} from '../src/game/campaign';
import { LEVELS } from '../src/game/levels';
import { clearedStageScore, recordInfiniteCheckpoint, recordRun } from '../src/game/records';
import { initializeStorage, readInt, STORAGE_KEYS, writeString } from '../src/game/storage';

beforeEach(() => {
  localStorage.clear();
});

describe('storage helpers', () => {
  it('falls back instead of returning NaN when a value is corrupted', () => {
    localStorage.setItem(STORAGE_KEYS.unlockedLevel, 'not-a-number');
    expect(readInt(STORAGE_KEYS.unlockedLevel, { min: 1, max: 100, fallback: 1 })).toBe(1);
    localStorage.setItem(STORAGE_KEYS.unlockedLevel, '250');
    expect(readInt(STORAGE_KEYS.unlockedLevel, { min: 1, max: 100, fallback: 1 })).toBe(100);
    localStorage.setItem(STORAGE_KEYS.unlockedLevel, '-4');
    expect(readInt(STORAGE_KEYS.unlockedLevel, { min: 1, max: 100, fallback: 1 })).toBe(1);
  });

  it('repairs a corrupted unlocked level when the schema version is stamped', () => {
    localStorage.setItem(STORAGE_KEYS.unlockedLevel, 'garbage');
    const result = initializeStorage();
    expect(result.migrated).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.unlockedLevel)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.schema)).toBeTruthy();
  });

  it('keeps working when storage throws (private mode / quota)', () => {
    const originalSet = Storage.prototype.setItem;
    const originalGet = Storage.prototype.getItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    Storage.prototype.getItem = () => {
      throw new Error('SecurityError');
    };
    try {
      expect(() => writeString('unit-test-key', 'value')).not.toThrow();
      expect(readInt('unit-test-key', { fallback: 7 })).toBe(7);
      // Writes still land in the in-memory fallback.
      expect(() => initializeStorage()).not.toThrow();
    } finally {
      Storage.prototype.setItem = originalSet;
      Storage.prototype.getItem = originalGet;
    }
  });
});

describe('campaign economy', () => {
  it('sanitizes stored ranks against the owned loadout', () => {
    expect(sanitizeBonusLoadout({ damage: 999, fireRate: -3 } as never)).toEqual({ damage: MAX_BONUS_RANK });
    expect(sanitizeBonusLoadout({ damage: 5 }, { damage: 2 })).toEqual({ damage: 2 });
  });

  it('keeps purchases and refunds symmetric', () => {
    localStorage.setItem(CAMPAIGN_XP_KEY, '1000');
    const first = purchaseInitialBonus('damage');
    expect(first.changed).toBe(true);
    expect(first.xp).toBe(1000 - getBonusUpgradeCost('damage', 0)!);
    expect(getBonusInvestedXp({ damage: 1 })).toBe(getBonusUpgradeCost('damage', 0));

    const refunded = refundInitialBonus('damage');
    expect(refunded.changed).toBe(true);
    expect(readInitialBonuses()).toEqual({});
    expect(readCampaignXp()).toBe(1000);
  });

  it('refuses purchases without enough XP and beyond the rank cap', () => {
    localStorage.setItem(CAMPAIGN_XP_KEY, '10');
    expect(purchaseInitialBonus('damage').changed).toBe(false);
    localStorage.setItem(CAMPAIGN_XP_KEY, '999999');
    localStorage.setItem(CAMPAIGN_LOADOUT_KEY, JSON.stringify({ damage: MAX_BONUS_RANK }));
    expect(purchaseInitialBonus('damage').changed).toBe(false);
    expect(getBonusUpgradeCost('damage', MAX_BONUS_RANK)).toBeNull();
  });

  it('resets a loadout and hands back every invested point', () => {
    localStorage.setItem(CAMPAIGN_XP_KEY, '0');
    localStorage.setItem(CAMPAIGN_LOADOUT_KEY, JSON.stringify({ damage: 2, mobility: 1 }));
    const invested = getBonusInvestedXp({ damage: 2, mobility: 1 });
    const reset = resetInitialBonuses();
    expect(reset.refund).toBe(invested);
    expect(reset.changed).toBe(true);
    expect(readCampaignXp()).toBe(invested);
    expect(readInitialBonuses()).toEqual({});
  });

  it('reports the rank cap the README advertises', () => {
    expect(TOTAL_BONUS_RANKS).toBe(MAX_BONUS_RANK * 6);
    expect(countBonusRanks({})).toBe(0);
  });

  it('pays first clears more than repeats', () => {
    const first = awardStageClear(12);
    const repeat = awardStageClear(12);
    expect(first.firstClear).toBe(true);
    expect(repeat.firstClear).toBe(false);
    expect(first.xpEarned).toBeGreaterThan(repeat.xpEarned);
  });
});

describe('stage definitions', () => {
  it('keeps every stage deterministic and within designed bounds', () => {
    expect(LEVELS).toHaveLength(100);
    for (const level of LEVELS) {
      expect(level.hasBoss).toBe(level.id % 5 === 0);
      expect(level.enemyTier).toBeLessThanOrEqual(13);
      expect(level.combatDuration).toBe(32 + Math.floor((level.id - 1) / 10) * 2);
    }
    expect(LEVELS[99]!.bossKind).toBe('warden');
  });
});

describe('run records', () => {
  const base = {
    sector: 3,
    difficulty: 'standard',
    victory: false,
    checkpointNewBest: false,
    checkpointScore: -1,
    countRun: true,
  };

  it('only records a new best when the score improves', () => {
    const first = recordRun({ ...base, score: 100, levelId: null }, 100);
    expect(first.newBest).toBe(true);
    const second = recordRun({ ...base, score: 50, levelId: null }, 100);
    expect(second.newBest).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.bestScore('standard'))).toBe('100');
  });

  it('carries a checkpoint best through to the final score', () => {
    localStorage.setItem(STORAGE_KEYS.bestScore('standard'), '500');
    const result = recordRun({ ...base, score: 500, levelId: null, checkpointNewBest: true, checkpointScore: 500 }, 100);
    expect(result.newBest).toBe(true);
  });

  it('unlocks the next stage on a first clear and never past the last one', () => {
    const cleared = recordRun({ ...base, score: 10, levelId: 5, victory: true }, LEVELS.length);
    expect(cleared.firstClear).toBe(true);
    expect(cleared.unlocked).toBe(6);
    expect(localStorage.getItem(STORAGE_KEYS.unlockedLevel)).toBe('6');

    const last = recordRun({ ...base, score: 10, levelId: LEVELS.length, victory: true }, LEVELS.length);
    expect(last.unlocked).toBe(LEVELS.length);
  });

  it('does not pay campaign XP for a lost stage', () => {
    const lost = recordRun({ ...base, score: 10, levelId: 5, victory: false }, LEVELS.length);
    expect(lost.xpEarned).toBe(0);
    expect(lost.firstClear).toBe(false);
    expect(readCampaignXp()).toBe(0);
  });

  it('counts a revived run only once', () => {
    recordRun({ ...base, score: 10, levelId: null }, 100);
    recordRun({ ...base, score: 20, levelId: null, countRun: false }, 100);
    expect(Number(localStorage.getItem(STORAGE_KEYS.runs))).toBe(1);
  });

  it('applies the clear bonus formula used by the result screen', () => {
    expect(clearedStageScore(1000.9, 7, 42.8)).toBe(1000 + 2500 * 7 + 420);
  });

  it('saves the best score and deepest sector at a sector checkpoint', () => {
    expect(recordInfiniteCheckpoint(1234.9, 10, 'standard')).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.bestScore('standard'))).toBe('1234');
    expect(localStorage.getItem(STORAGE_KEYS.bestSector)).toBe('10');
    // A later checkpoint with a lower score keeps the record but still deepens.
    expect(recordInfiniteCheckpoint(10, 20, 'standard')).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.bestScore('standard'))).toBe('1234');
    expect(localStorage.getItem(STORAGE_KEYS.bestSector)).toBe('20');
  });
});
