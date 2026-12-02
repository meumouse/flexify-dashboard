import type { EntryKey, QueryCache } from '@pinia/colada';

/**
 * Mark the queries under each key as stale and refetch the ones on screen, without waiting.
 *
 * Pinia Colada's `invalidateQueries` answers with a promise of every refetch, and that promise
 * rejects when one of them fails — a record that was just deleted answers 404 — or is cancelled
 * because the screen moved on. Nothing waits on it after a save, so the rejection would go unhandled.
 * Each query keeps its own error in its state, which is where the screens read it from.
 *
 * @param cache The query cache (`useQueryCache()`).
 * @param keys Keys of the queries to refresh; each one covers every query under it.
 */
export function refreshQueries(cache: QueryCache, ...keys: EntryKey[]): void {
	for (const key of keys) {
		cache.invalidateQueries({ key }).catch(() => undefined);
	}
}
