export interface Settings {
  labels: boolean;
  lastRiffId: string | null;
}

export interface RiffStats {
  completions: number;
  bestFirstTry: number;
  bestTargets: number;
  lastCompletedAt: string;
}

export type StatsMap = Record<string, RiffStats>;

const DB_NAME = 'earriff';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const SETTINGS_KEY = 'earriff.settings.v1';
const STATS_KEY = 'earriff.stats.v1';
const USER_RIFFS_KEY = 'earriff.userRiffs.v1';
const LOCAL_PREFIX = 'earriff:';

let dbPromise: Promise<IDBDatabase> | null = null;

const STORAGE_TIMEOUT_MS = 1200;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Storage operation timed out')), timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  const attempt = new Promise<IDBDatabase>((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'));
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });

  dbPromise = withTimeout(attempt, STORAGE_TIMEOUT_MS).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });

  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise<T | undefined>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB read failed'));
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB write failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB write aborted'));
  });
}

function localGet<T>(key: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${key}`);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function localSet<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Storage may be unavailable in private mode.
  }
}

async function getValue<T>(key: string): Promise<T | undefined> {
  try {
    return await withTimeout(idbGet<T>(key), STORAGE_TIMEOUT_MS);
  } catch {
    return localGet<T>(key);
  }
}

async function setValue<T>(key: string, value: T): Promise<void> {
  try {
    await withTimeout(idbSet(key, value), STORAGE_TIMEOUT_MS);
  } catch {
    localSet(key, value);
  }
}

export async function loadSettings(): Promise<Settings> {
  const raw = await getValue<Partial<Settings>>(SETTINGS_KEY);
  return {
    labels: raw?.labels === true,
    lastRiffId: typeof raw?.lastRiffId === 'string' ? raw.lastRiffId : null,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await setValue(SETTINGS_KEY, settings);
}

export async function loadStats(): Promise<StatsMap> {
  const raw = await getValue<StatsMap>(STATS_KEY);
  if (!raw || typeof raw !== 'object') return {};

  const cleaned: StatsMap = {};
  for (const [riffId, value] of Object.entries(raw)) {
    if (
      value &&
      typeof value === 'object' &&
      Number.isFinite(value.completions) &&
      Number.isFinite(value.bestFirstTry) &&
      Number.isFinite(value.bestTargets) &&
      typeof value.lastCompletedAt === 'string'
    ) {
      cleaned[riffId] = value;
    }
  }
  return cleaned;
}

export async function saveStats(stats: StatsMap): Promise<void> {
  await setValue(STATS_KEY, stats);
}

const HISTORY_KEY = 'earriff.history.v1';

/** Practice history is sanitised by `sanitizeHistory` in game/progress. */
export async function loadHistoryValue(): Promise<unknown> {
  return getValue<unknown>(HISTORY_KEY);
}

export async function saveHistoryValue(value: unknown): Promise<void> {
  await setValue(HISTORY_KEY, value);
}

/**
 * User riffs live in the same local KV store as settings. They are validated by
 * the caller before being saved; this layer only guards the array shape.
 */
export async function loadUserRiffs<T>(): Promise<T[]> {
  const raw = await getValue<unknown>(USER_RIFFS_KEY);
  return Array.isArray(raw) ? (raw as T[]) : [];
}

export async function saveUserRiffs<T>(riffs: readonly T[]): Promise<void> {
  await setValue(USER_RIFFS_KEY, riffs);
}
