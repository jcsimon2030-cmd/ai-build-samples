/**
 * One offline outbox for every domain.
 *
 * A queue is account-scoped (storage key `protocomp.outbox.v1.<name>.<userId>`)
 * and named, so two domains never share a key and two accounts on one device
 * never see each other's queued writes. Domain modules configure an instance
 * via `createOutbox` and drain it with `flushOutbox`, whose sender classifies
 * each attempt as:
 *
 * - 'success'   — remove the item (includes idempotent duplicates, e.g. 23505)
 * - 'retryable' — keep the item; with `backoff` enabled it is rescheduled with
 *                 bounded exponential delay, otherwise it retries next flush
 * - 'terminal'  — park the item (never auto-retried) and notify the consumer
 * - 'no_rows'   — the write affected nothing; count the attempt and drop the
 *                 item once `maxAttempts` bounded attempts are spent
 */

export type OutboxSendResult = 'success' | 'retryable' | 'terminal' | 'no_rows';

export const OUTBOX_KEY_PREFIX = 'protocomp.outbox.v1';
const MAX_RETRY_DELAY_MS = 60_000;
const PARKED_AT = Number.MAX_SAFE_INTEGER;

export interface OutboxItem<T> {
  id: string;
  userId: string;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  payload: T;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LegacyKeyConfig<T> {
  /** Legacy storage key, or a builder when the legacy key embedded the uid. */
  key: string | ((userId: string) => string);
  /**
   * Map one legacy row to a queue item (return null to drop a corrupt row).
   * The mapped item's own `userId` decides which scoped key it lands in, so
   * legacy rows that carried a uid stay with their account.
   */
  map: (raw: unknown, userId: string) => OutboxItem<T> | null;
}

export interface OutboxConfig<T> {
  requirePersistence?: boolean;
  /** Drop an item after this many bounded ('no_rows') attempts. */
  maxAttempts?: number;
  /** Exponential backoff on 'retryable' sends (2^attempts s, capped at 60s). */
  backoff?: boolean;
  legacyKeys?: LegacyKeyConfig<T>[];
  /** Queued items the incoming item supersedes are removed on enqueue. */
  supersedes?: (existing: OutboxItem<T>, incoming: OutboxItem<T>) => boolean;
}

export interface Outbox<T> {
  name: string;
  key(userId: string): string;
  read(userId: string, storage?: StorageLike): OutboxItem<T>[];
  write(userId: string, items: OutboxItem<T>[], storage?: StorageLike): OutboxItem<T>[];
  enqueue(item: OutboxItem<T>, storage?: StorageLike): OutboxItem<T>[];
  remove(userId: string, id: string, storage?: StorageLike): OutboxItem<T>[];
  config: OutboxConfig<T>;
}

export interface FlushSummary {
  /** True when another flush of the same queue was already running. */
  skipped: boolean;
  succeeded: number;
  dropped: number;
  parked: number;
  remaining: number;
}

function defaultStorage(): StorageLike | null {
  const storage = (globalThis as { localStorage?: StorageLike }).localStorage;
  return storage ?? null;
}

function newId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}${random}`;
}

export function createOutboxItem<T>(
  userId: string,
  payload: T,
  overrides: Partial<Pick<OutboxItem<T>, 'id' | 'createdAt' | 'attempts' | 'nextAttemptAt'>> = {},
): OutboxItem<T> {
  const createdAt = overrides.createdAt ?? Date.now();
  return {
    id: overrides.id ?? newId('outbox:'),
    userId,
    createdAt,
    attempts: overrides.attempts ?? 0,
    nextAttemptAt: overrides.nextAttemptAt ?? 0,
    payload,
  };
}

function parseItems<T>(raw: string | null): OutboxItem<T>[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxItem<T>[]) : [];
  } catch {
    return [];
  }
}

function scheduleRetry<T>(item: OutboxItem<T>, now: number): OutboxItem<T> {
  const attempts = item.attempts + 1;
  const delayMs = Math.min(2 ** attempts * 1000, MAX_RETRY_DELAY_MS);
  return { ...item, attempts, nextAttemptAt: now + delayMs };
}

export function isParkedOutboxItem(item: OutboxItem<unknown>): boolean {
  return item.nextAttemptAt === PARKED_AT;
}

export function createOutbox<T>(name: string, config: OutboxConfig<T> = {}): Outbox<T> {
  const key = (userId: string) => `${OUTBOX_KEY_PREFIX}.${name}.${userId}`;

  function persist(userId: string, items: OutboxItem<T>[], storage: StorageLike): OutboxItem<T>[] {
    try {
      if (items.length === 0) {
        storage.removeItem(key(userId));
      } else {
        storage.setItem(key(userId), JSON.stringify(items));
      }
    } catch (error) {
      if (config.requirePersistence) throw error;
      // Quota errors must never block the user's primary action.
    }
    return items;
  }

  function migrateLegacyKeys(userId: string, storage: StorageLike): void {
    for (const legacy of config.legacyKeys ?? []) {
      const legacyKey = typeof legacy.key === 'function' ? legacy.key(userId) : legacy.key;
      const raw = storage.getItem(legacyKey);
      if (raw == null) continue;
      let rows: unknown[] = [];
      try {
        const parsed = JSON.parse(raw);
        rows = Array.isArray(parsed) ? parsed : [];
      } catch {
        rows = [];
      }
      const byUser = new Map<string, OutboxItem<T>[]>();
      for (const row of rows) {
        const item = legacy.map(row, userId);
        if (!item) continue;
        const owner = item.userId || userId;
        byUser.set(owner, [...(byUser.get(owner) ?? []), item]);
      }
      for (const [owner, items] of byUser) {
        const existing = parseItems<T>(storage.getItem(key(owner)));
        persist(owner, [...existing, ...items.filter(item => !existing.some(queued => queued.id === item.id || config.supersedes?.(item, queued)))], storage);
      }
      storage.removeItem(legacyKey);
    }
  }

  return {
    name,
    key,
    config,
    read(userId, storage = defaultStorage() ?? undefined) {
      if (!storage) return [];
      migrateLegacyKeys(userId, storage);
      return parseItems<T>(storage.getItem(key(userId)));
    },
    write(userId, items, storage = defaultStorage() ?? undefined) {
      if (!storage) {
        if (config.requirePersistence) throw new Error('Local storage unavailable');
        return items;
      }
      return persist(userId, items, storage);
    },
    enqueue(item, storage = defaultStorage() ?? undefined) {
      if (!storage) {
        if (config.requirePersistence) throw new Error('Local storage unavailable');
        return [item];
      }
      migrateLegacyKeys(item.userId, storage);
      const existing = parseItems<T>(storage.getItem(key(item.userId))).filter(
        (queued) => queued.id !== item.id && !(config.supersedes?.(queued, item) ?? false),
      );
      return persist(item.userId, [...existing, item], storage);
    },
    remove(userId, id, storage = defaultStorage() ?? undefined) {
      if (!storage) return [];
      const remaining = parseItems<T>(storage.getItem(key(userId))).filter((item) => item.id !== id);
      return persist(userId, remaining, storage);
    },
  };
}

// One guard per scoped key: a mount flush and an 'online'-event flush must not
// process the same queue concurrently, across every consumer of this module.
const inFlight = new Set<string>();

export async function flushOutbox<T>(
  outbox: Outbox<T>,
  userId: string,
  send: (item: OutboxItem<T>) => Promise<OutboxSendResult>,
  options: {
    now?: number;
    storage?: StorageLike;
    onTerminal?: (item: OutboxItem<T>, error?: unknown) => void;
  } = {},
): Promise<FlushSummary> {
  const storage = options.storage ?? defaultStorage() ?? undefined;
  const guardKey = outbox.key(userId);
  if (inFlight.has(guardKey)) {
    return {
      skipped: true,
      succeeded: 0,
      dropped: 0,
      parked: 0,
      remaining: outbox.read(userId, storage).length,
    };
  }
  inFlight.add(guardKey);
  try {
    const now = options.now ?? Date.now();
    const attempted = new Set<string>();
    const attemptKey = (item: OutboxItem<T>) => JSON.stringify([item.id, item.userId, item.createdAt, item.payload]);
    let succeeded = 0;
    let dropped = 0;
    let parked = 0;

    while (attempted.size < 100) {
      const item = outbox.read(userId, storage).find(queued => queued.userId === userId && queued.nextAttemptAt <= now && !attempted.has(attemptKey(queued)));
      if (!item) break;
      attempted.add(attemptKey(item));
      const isAttempt = (queued: OutboxItem<T>) => queued.id === item.id
        && queued.userId === item.userId && queued.createdAt === item.createdAt
        && JSON.stringify(queued.payload) === JSON.stringify(item.payload);
      if (item.userId !== userId || !outbox.read(userId, storage).some(isAttempt)) continue;
      let result: OutboxSendResult;
      try {
        result = await send(item);
      } catch {
        result = 'retryable';
      }
      // Re-read before every mutation so a concurrent enqueue is never lost.
      const current = outbox.read(userId, storage);
      if (result === 'success') {
        outbox.write(userId, current.filter((queued) => !isAttempt(queued)), storage);
        succeeded += 1;
        continue;
      }
      if (result === 'no_rows') {
        const attempts = item.attempts + 1;
        const bound = outbox.config.maxAttempts;
        if (bound != null && attempts >= bound) {
          outbox.write(userId, current.filter((queued) => !isAttempt(queued)), storage);
          dropped += 1;
        } else {
          outbox.write(userId, current.map((queued) => (
            isAttempt(queued) ? { ...queued, attempts } : queued
          )), storage);
        }
        continue;
      }
      if (result === 'terminal') {
        outbox.write(userId, current.map((queued) => (
          isAttempt(queued) ? { ...queued, nextAttemptAt: PARKED_AT } : queued
        )), storage);
        if (current.some(isAttempt)) {
          parked += 1;
          options.onTerminal?.(item);
        }
        continue;
      }
      // retryable
      if (outbox.config.backoff) {
        outbox.write(userId, current.map((queued) => (
          isAttempt(queued) ? scheduleRetry(queued, now) : queued
        )), storage);
      }
    }

    return {
      skipped: false,
      succeeded,
      dropped,
      parked,
      remaining: outbox.read(userId, storage).length,
    };
  } finally {
    inFlight.delete(guardKey);
  }
}
