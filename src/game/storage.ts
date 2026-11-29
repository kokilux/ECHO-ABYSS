// One place for every persistent key and for the safety net around it.
//
// localStorage is not guaranteed to work: private windows, sandboxed iframes
// and disabled site data make getItem/setItem throw a SecurityError, and a full
// disk makes setItem throw QuotaExceededError. Previously the sound toggle read
// storage inside a useState initializer, so a throwing browser produced a blank
// page, and a failed write inside gameOver() aborted the run result entirely.
// Every access now goes through the helpers below, which fall back to an
// in-memory map so the game keeps running for the rest of the session.

export const STORAGE_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  schema: 'echo-abyss-schema',
  sound: 'echo-abyss-sound',
  tutorialComplete: 'echo-abyss-tutorial-complete',
  runs: 'echo-abyss-runs',
  bestSector: 'echo-abyss-best-sector',
  unlockedLevel: 'echo-abyss-unlocked-level',
  campaignXp: 'echo-abyss-campaign-xp',
  bonusLoadout: 'echo-abyss-initial-bonuses',
  bestScore: (difficulty: string) => `echo-abyss-best-${difficulty}`,
  bestLevel: (level: number) => `echo-abyss-best-level-${level}`,
  levelClear: (level: number) => `echo-abyss-level-${level}-clear`,
} as const;

// Session-only fallback. Reads prefer real storage so a working browser is
// never shadowed by stale in-memory values.
const memory = new Map<string, string>();

export function readString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function writeString(key: string, value: string) {
  // Keep the fallback in sync even when the write succeeds: later writes may
  // start failing (quota) and the reader must still see the last value.
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Persistence is best effort; the run must not crash because of it.
  }
}

export function removeKey(key: string) {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignored for the same reason as writeString.
  }
}

interface IntOptions {
  min?: number;
  max?: number;
  fallback?: number;
}

/**
 * Reads a stored integer. Values that are missing, non-numeric or out of range
 * collapse to the fallback instead of leaking NaN into comparisons: `level.id >
 * NaN` is always false, which used to unlock every stage and then stop writing
 * new unlocks forever.
 */
export function readInt(key: string, options: IntOptions = {}): number {
  const { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, fallback = 0 } = options;
  const raw = readString(key);
  if (raw === null) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

/**
 * Stamps the schema version on first run and repairs values that an older
 * build (or a hand-edited profile) left in a state the current code cannot
 * compare against. Runs once at startup and is safe to call repeatedly.
 */
export function initializeStorage() {
  const stamped = readInt(STORAGE_KEYS.schema, { min: 0, fallback: 0 });
  if (stamped >= STORAGE_SCHEMA_VERSION) return { migrated: false, from: stamped };

  // The unlocked stage is the only value that participates in comparisons
  // before it is displayed, so it is the one worth rewriting eagerly. Version 1
  // had no schema marker, so everything below also covers profiles created
  // before this file existed.
  const unlocked = readString(STORAGE_KEYS.unlockedLevel);
  if (unlocked !== null && !Number.isFinite(Number(unlocked))) {
    removeKey(STORAGE_KEYS.unlockedLevel);
  }

  writeString(STORAGE_KEYS.schema, String(STORAGE_SCHEMA_VERSION));
  return { migrated: stamped > 0, from: stamped };
}
