/**
 * Query-Minimization Primitives:
 * 1. Read-Through Cache Interface (LRU + TTL + Version/Prefix Invalidation)
 * 2. Single-Flight Request Coalescing (deduplicates concurrent cache misses)
 * 3. Microtask BatchLoader (DataLoader pattern eliminating N+1 queries)
 */

export interface CacheEntry<T> {
	value: T;
	expiresAt: number;
	version: number;
}

export interface CacheStats {
	hits: number;
	misses: number;
	evictions: number;
	coalescedFlights: number;
	size: number;
}

export interface CacheStore {
	get<T>(key: string): T | undefined;
	set<T>(key: string, value: T, ttlMs?: number): void;
	delete(key: string): void;
	invalidateByPrefix(prefix: string): number;
	clear(): void;
	getStats(): CacheStats;
}

export class LruTtlCache implements CacheStore {
	private readonly store = new Map<string, CacheEntry<unknown>>();
	private readonly maxEntries: number;
	private readonly defaultTtlMs: number;
	private hits = 0;
	private misses = 0;
	private evictions = 0;
	private coalescedFlights = 0;
	private versionCounter = 0;

	constructor(options?: { maxEntries?: number | undefined; defaultTtlMs?: number | undefined }) {
		this.maxEntries = options?.maxEntries ?? 2500;
		this.defaultTtlMs =
			options?.defaultTtlMs ??
			(Number(process.env.RENKEI_CACHE_TTL_MS) || 30_000);
	}

	get<T>(key: string): T | undefined {
		const entry = this.store.get(key);
		if (!entry) {
			this.misses += 1;
			return undefined;
		}
		if (Date.now() > entry.expiresAt) {
			this.store.delete(key);
			this.misses += 1;
			return undefined;
		}
		// Refresh LRU position in O(1)
		this.store.delete(key);
		this.store.set(key, entry);
		this.hits += 1;
		return entry.value as T;
	}

	set<T>(key: string, value: T, ttlMs?: number): void {
		if (this.store.has(key)) {
			this.store.delete(key);
		} else if (this.store.size >= this.maxEntries) {
			const oldestKey = this.store.keys().next().value;
			if (oldestKey !== undefined) {
				this.store.delete(oldestKey);
				this.evictions += 1;
			}
		}

		this.versionCounter += 1;
		this.store.set(key, {
			value,
			expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
			version: this.versionCounter,
		});
	}

	delete(key: string): void {
		this.store.delete(key);
	}

	invalidateByPrefix(prefix: string): number {
		let removed = 0;
		for (const key of this.store.keys()) {
			if (key.startsWith(prefix)) {
				this.store.delete(key);
				removed += 1;
			}
		}
		return removed;
	}

	clear(): void {
		this.store.clear();
	}

	recordCoalescedFlight(): void {
		this.coalescedFlights += 1;
	}

	getStats(): CacheStats {
		return {
			hits: this.hits,
			misses: this.misses,
			evictions: this.evictions,
			coalescedFlights: this.coalescedFlights,
			size: this.store.size,
		};
	}
}

/**
 * Single-Flight Coalescer:
 * Ensures N concurrent requests for the same cache-missed key execute ONLY ONE DB query.
 */
export class SingleFlight {
	private readonly inFlight = new Map<string, Promise<unknown>>();

	async run<T>(
		key: string,
		loader: () => Promise<T>,
		onCoalesced?: () => void,
	): Promise<T> {
		const existing = this.inFlight.get(key) as Promise<T> | undefined;
		if (existing) {
			onCoalesced?.();
			return existing;
		}

		const promise = (async () => {
			try {
				return await loader();
			} finally {
				this.inFlight.delete(key);
			}
		})();

		this.inFlight.set(key, promise);
		return promise;
	}

	activeCount(): number {
		return this.inFlight.size;
	}
}

/**
 * Combines Read-Through Cache + Single-Flight Coalescing.
 * Prevents thundering herd on hot keys (e.g. 20 peers joining one room simultaneously).
 */
export class ReadThroughCache {
	readonly lru: LruTtlCache;
	readonly singleFlight = new SingleFlight();

	constructor(options?: { maxEntries?: number | undefined; defaultTtlMs?: number | undefined }) {
		this.lru = new LruTtlCache(options);
	}

	async getOrLoad<T>(
		key: string,
		loader: () => Promise<T>,
		options?: { ttlMs?: number | undefined; skipCacheNull?: boolean | undefined },
	): Promise<T> {
		const cached = this.lru.get<T>(key);
		if (cached !== undefined) {
			return cached;
		}

		return this.singleFlight.run(
			key,
			async () => {
				// Double-check after winning/joining flight window
				const rechecked = this.lru.get<T>(key);
				if (rechecked !== undefined) {
					return rechecked;
				}
				const fresh = await loader();
				if (!(options?.skipCacheNull && (fresh === null || fresh === undefined))) {
					this.lru.set(key, fresh, options?.ttlMs);
				}
				return fresh;
			},
			() => this.lru.recordCoalescedFlight(),
		);
	}

	set<T>(key: string, value: T, ttlMs?: number): void {
		this.lru.set(key, value, ttlMs);
	}

	invalidate(key: string): void {
		this.lru.delete(key);
	}

	invalidateByPrefix(prefix: string): number {
		return this.lru.invalidateByPrefix(prefix);
	}

	stats(): CacheStats {
		return this.lru.getStats();
	}
}

/**
 * DataLoader-style Microtask Batcher:
 * Collects `.load(key)` calls within the same event loop tick and executes a single
 * batched `IN (...)` query, eliminating N+1 loops.
 */
export class BatchLoader<K extends string | number, V> {
	private queue: {
		key: K;
		resolve: (value: V) => void;
		reject: (reason?: unknown) => void;
	}[] = [];
	private scheduled = false;
	private readonly batchFn: (keys: readonly K[]) => Promise<Map<K, V>>;
	private readonly missingValue: () => V;
	private readonly maxBatchSize: number;

	constructor(
		batchFn: (keys: readonly K[]) => Promise<Map<K, V>>,
		missingValue: () => V,
		maxBatchSize = 100,
	) {
		this.batchFn = batchFn;
		this.missingValue = missingValue;
		this.maxBatchSize = maxBatchSize;
	}

	load(key: K): Promise<V> {
		return new Promise<V>((resolve, reject) => {
			this.queue.push({ key, resolve, reject });
			if (!this.scheduled) {
				this.scheduled = true;
				queueMicrotask(() => {
					void this.dispatch();
				});
			}
		});
	}

	private async dispatch(): Promise<void> {
		this.scheduled = false;
		const current = this.queue;
		this.queue = [];

		for (let i = 0; i < current.length; i += this.maxBatchSize) {
			const chunk = current.slice(i, i + this.maxBatchSize);
			const uniqueKeys = [...new Set(chunk.map((item) => item.key))];
			try {
				const resultMap = await this.batchFn(uniqueKeys);
				for (const item of chunk) {
					const val = resultMap.has(item.key)
						? (resultMap.get(item.key) as V)
						: this.missingValue();
					item.resolve(val);
				}
			} catch (err) {
				for (const item of chunk) {
					item.reject(err);
				}
			}
		}
	}
}

export const renkeiCache = new ReadThroughCache({
	maxEntries: 5000,
	defaultTtlMs: Number(process.env.RENKEI_CACHE_TTL_MS) || 30_000,
});
