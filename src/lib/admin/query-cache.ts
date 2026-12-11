/**
 * Lightweight client-side query cache for Admin pages (60s TTL + in-flight dedupe).
 * Prevents redundant serverFn calls when switching between Admin sections;
 * mutations explicitly invalidate their key before reloading.
 */

const DEFAULT_TTL_MS = 60_000;

interface CacheEntry<T> {
	data: T;
	expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

export function getCachedAdminData<T>(key: string): T | null {
	const entry = cache.get(key);
	if (!entry) return null;
	if (entry.expiresAt <= Date.now()) {
		cache.delete(key);
		return null;
	}
	return entry.data as T;
}

export async function fetchCachedAdminData<T>(
	key: string,
	fetcher: () => Promise<T>,
	opts?: { force?: boolean; ttlMs?: number },
): Promise<T> {
	const ttlMs = opts?.ttlMs ?? DEFAULT_TTL_MS;
	if (!opts?.force) {
		const hit = getCachedAdminData<T>(key);
		if (hit !== null) return hit;
		const pending = inFlight.get(key);
		if (pending) return pending as Promise<T>;
	}

	const promise = fetcher()
		.then((data) => {
			cache.set(key, { data, expiresAt: Date.now() + ttlMs });
			return data;
		})
		.finally(() => {
			inFlight.delete(key);
		});

	inFlight.set(key, promise);
	return promise;
}

export function invalidateAdminCache(key?: string): void {
	if (key) {
		cache.delete(key);
	} else {
		cache.clear();
	}
}
