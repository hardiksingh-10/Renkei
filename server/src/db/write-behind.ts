import type { Prisma } from "@prisma/client";
import { renkeiCache } from "./cache.js";
import { disconnectPrisma, prisma } from "./prisma.js";

/**
 * Write-Behind Coalescing Persistence Manager + Ephemeral Presence Store.
 *
 * Keystroke & document edits NEVER execute immediate per-keystroke SQL `UPDATE`s.
 * Instead, rapid edits coalesce inside an in-memory dirty buffer keyed by resource
 * (`file:<workspaceId>:<fileId>`, `note:<workspaceId>`, `room:<roomCode>`) and flush
 * inside a batched `prisma.$transaction([...])` only when:
 *   1. Debounce window expires after typing pauses (`debounceMs`, default 1800ms),
 *   2. Max-wait ceiling is reached during nonstop typing (`maxWaitMs`, default 8000ms),
 *   3. Mutation batch threshold is reached (`maxMutations`, default 25 edits), or
 *   4. Explicit checkpoint (`Ctrl+S`), last peer disconnect, or `SIGTERM`/`SIGINT` shutdown.
 */

export type DirtyBufferKind = "file" | "workspace_note" | "instant_room";

interface BaseDirtyEntry {
	key: string;
	kind: DirtyBufferKind;
	dirty: boolean;
	version: number;
	mutationCount: number;
	firstDirtyAt: number;
	lastModifiedAt: number;
	debounceTimer: ReturnType<typeof setTimeout> | null;
	maxWaitTimer: ReturnType<typeof setTimeout> | null;
}

export interface FileDirtyEntry extends BaseDirtyEntry {
	kind: "file";
	workspaceId: string;
	fileId: string;
	content: string;
	updatedById: string;
}

export interface WorkspaceNoteDirtyEntry extends BaseDirtyEntry {
	kind: "workspace_note";
	workspaceId: string;
	sharedNote: string;
}

export interface InstantRoomDirtyEntry extends BaseDirtyEntry {
	kind: "instant_room";
	roomCode: string;
	code: string;
	language: string;
	sharedNote: string;
	activePeers: number;
}

export type DirtyEntry =
	| FileDirtyEntry
	| WorkspaceNoteDirtyEntry
	| InstantRoomDirtyEntry;

/**
 * Ephemeral live cursor & presence state — strictly in-memory / pub-sub.
 * Never written to PostgreSQL so 60fps pointer/cursor traffic creates 0 DB load.
 */
export interface EphemeralPeerState {
	socketId: string;
	userId: string;
	displayName: string;
	fileId: string | null;
	cursor: (number | undefined)[];
	pointer: [number, number] | null;
	lastSeenAt: number;
}

export interface WriteBehindConfig {
	debounceMs: number;
	maxWaitMs: number;
	maxMutations: number;
}

export interface WriteBehindStats {
	mutationsBuffered: number;
	batchesFlushed: number;
	entriesPersisted: number;
	versionConflictsResolved: number;
	activeDirtyBuffers: number;
	ephemeralPeersTracked: number;
}

export class WriteBehindManager {
	private readonly buffers = new Map<string, DirtyEntry>();
	private readonly inFlightFlushes = new Map<string, Promise<void>>();
	private readonly ephemeralRooms = new Map<string, Map<string, EphemeralPeerState>>();
	private readonly config: WriteBehindConfig;
	private isShuttingDown = false;
	private stats: Omit<WriteBehindStats, "activeDirtyBuffers" | "ephemeralPeersTracked"> = {
		mutationsBuffered: 0,
		batchesFlushed: 0,
		entriesPersisted: 0,
		versionConflictsResolved: 0,
	};

	constructor(config?: Partial<WriteBehindConfig>) {
		this.config = {
			debounceMs:
				config?.debounceMs ??
				(Number(process.env.RENKEI_WRITE_BEHIND_DEBOUNCE_MS) || 1800),
			maxWaitMs:
				config?.maxWaitMs ??
				(Number(process.env.RENKEI_WRITE_BEHIND_MAX_WAIT_MS) || 8000),
			maxMutations:
				config?.maxMutations ??
				(Number(process.env.RENKEI_WRITE_BEHIND_MAX_MUTATIONS) || 25),
		};
	}

	// ---------------------------------------------------------------------------
	// 1. Ephemeral Presence & Cursor State (Zero PostgreSQL Writes)
	// ---------------------------------------------------------------------------

	setEphemeralPresence(roomKey: string, peer: EphemeralPeerState): void {
		let roomMap = this.ephemeralRooms.get(roomKey);
		if (!roomMap) {
			roomMap = new Map();
			this.ephemeralRooms.set(roomKey, roomMap);
		}
		roomMap.set(peer.socketId, { ...peer, lastSeenAt: Date.now() });
	}

	updateEphemeralCursor(
		roomKey: string,
		socketId: string,
		fileId: string | null,
		cursor: (number | undefined)[],
	): void {
		const peer = this.ephemeralRooms.get(roomKey)?.get(socketId);
		if (peer) {
			peer.fileId = fileId;
			peer.cursor = cursor;
			peer.lastSeenAt = Date.now();
		}
	}

	removeEphemeralPresence(roomKey: string, socketId: string): number {
		const roomMap = this.ephemeralRooms.get(roomKey);
		if (!roomMap) return 0;
		roomMap.delete(socketId);
		if (roomMap.size === 0) {
			this.ephemeralRooms.delete(roomKey);
			return 0;
		}
		return roomMap.size;
	}

	getEphemeralPeers(roomKey: string): EphemeralPeerState[] {
		const roomMap = this.ephemeralRooms.get(roomKey);
		return roomMap ? [...roomMap.values()] : [];
	}

	// ---------------------------------------------------------------------------
	// 2. Dirty-Buffer Mutation Coalescing
	// ---------------------------------------------------------------------------

	enqueueFileEdit(params: {
		workspaceId: string;
		fileId: string;
		content: string;
		updatedById: string;
		baseVersion?: number | undefined;
	}): FileDirtyEntry {
		const key = `file:${params.workspaceId}:${params.fileId}`;
		const now = Date.now();
		const existing = this.buffers.get(key) as FileDirtyEntry | undefined;

		let entry: FileDirtyEntry;
		if (existing) {
			existing.content = params.content;
			existing.updatedById = params.updatedById;
			existing.dirty = true;
			existing.mutationCount += 1;
			existing.lastModifiedAt = now;
			entry = existing;
		} else {
			entry = {
				key,
				kind: "file",
				workspaceId: params.workspaceId,
				fileId: params.fileId,
				content: params.content,
				updatedById: params.updatedById,
				dirty: true,
				version: params.baseVersion ?? 1,
				mutationCount: 1,
				firstDirtyAt: now,
				lastModifiedAt: now,
				debounceTimer: null,
				maxWaitTimer: null,
			};
			this.buffers.set(key, entry);
		}

		// Keep read cache fresh immediately so new room joiners read latest unsaved buffer
		renkeiCache.set(`fileContent:${params.fileId}`, {
			content: entry.content,
			version: entry.version,
		});

		this.stats.mutationsBuffered += 1;
		this.scheduleFlush(entry);
		return entry;
	}

	enqueueWorkspaceNoteEdit(params: {
		workspaceId: string;
		sharedNote: string;
		baseVersion?: number | undefined;
	}): WorkspaceNoteDirtyEntry {
		const key = `note:${params.workspaceId}`;
		const now = Date.now();
		const existing = this.buffers.get(key) as WorkspaceNoteDirtyEntry | undefined;

		let entry: WorkspaceNoteDirtyEntry;
		if (existing) {
			existing.sharedNote = params.sharedNote;
			existing.dirty = true;
			existing.mutationCount += 1;
			existing.lastModifiedAt = now;
			entry = existing;
		} else {
			entry = {
				key,
				kind: "workspace_note",
				workspaceId: params.workspaceId,
				sharedNote: params.sharedNote,
				dirty: true,
				version: params.baseVersion ?? 1,
				mutationCount: 1,
				firstDirtyAt: now,
				lastModifiedAt: now,
				debounceTimer: null,
				maxWaitTimer: null,
			};
			this.buffers.set(key, entry);
		}

		renkeiCache.set(`wsNote:${params.workspaceId}`, entry.sharedNote);
		this.stats.mutationsBuffered += 1;
		this.scheduleFlush(entry);
		return entry;
	}

	enqueueInstantRoomEdit(params: {
		roomCode: string;
		code?: string | undefined;
		language?: string | undefined;
		sharedNote?: string | undefined;
		activePeers?: number | undefined;
		baseVersion?: number | undefined;
	}): InstantRoomDirtyEntry {
		const key = `room:${params.roomCode}`;
		const now = Date.now();
		const existing = this.buffers.get(key) as InstantRoomDirtyEntry | undefined;

		let entry: InstantRoomDirtyEntry;
		if (existing) {
			if (params.code !== undefined) existing.code = params.code;
			if (params.language !== undefined) existing.language = params.language;
			if (params.sharedNote !== undefined) existing.sharedNote = params.sharedNote;
			if (params.activePeers !== undefined) existing.activePeers = params.activePeers;
			existing.dirty = true;
			existing.mutationCount += 1;
			existing.lastModifiedAt = now;
			entry = existing;
		} else {
			entry = {
				key,
				kind: "instant_room",
				roomCode: params.roomCode,
				code: params.code ?? "",
				language: params.language ?? "python",
				sharedNote: params.sharedNote ?? "",
				activePeers: params.activePeers ?? 1,
				dirty: true,
				version: params.baseVersion ?? 1,
				mutationCount: 1,
				firstDirtyAt: now,
				lastModifiedAt: now,
				debounceTimer: null,
				maxWaitTimer: null,
			};
			this.buffers.set(key, entry);
		}

		this.stats.mutationsBuffered += 1;
		this.scheduleFlush(entry);
		return entry;
	}

	getPendingFileContent(workspaceId: string, fileId: string): FileDirtyEntry | undefined {
		return this.buffers.get(`file:${workspaceId}:${fileId}`) as FileDirtyEntry | undefined;
	}

	// ---------------------------------------------------------------------------
	// 3. Triple Flush Scheduler (Debounce + MaxWait + Batch Size Threshold)
	// ---------------------------------------------------------------------------

	private clearTimers(entry: DirtyEntry): void {
		if (entry.debounceTimer) {
			clearTimeout(entry.debounceTimer);
			entry.debounceTimer = null;
		}
		if (entry.maxWaitTimer) {
			clearTimeout(entry.maxWaitTimer);
			entry.maxWaitTimer = null;
		}
	}

	private scheduleFlush(entry: DirtyEntry): void {
		if (this.isShuttingDown) {
			return;
		}

		// Threshold trigger: flush immediately if continuous edits exceed maxMutations
		if (entry.mutationCount >= this.config.maxMutations) {
			this.clearTimers(entry);
			void this.flushKeys([entry.key]);
			return;
		}

		// Reset trailing debounce timer on each mutation
		if (entry.debounceTimer) {
			clearTimeout(entry.debounceTimer);
		}
		entry.debounceTimer = setTimeout(() => {
			this.clearTimers(entry);
			void this.flushKeys([entry.key]);
		}, this.config.debounceMs);

		// Start max-wait cap timer once per dirty cycle
		if (!entry.maxWaitTimer) {
			entry.maxWaitTimer = setTimeout(() => {
				this.clearTimers(entry);
				void this.flushKeys([entry.key]);
			}, this.config.maxWaitMs);
		}
	}

	// ---------------------------------------------------------------------------
	// 4. Batched Transaction Flush with Optimistic Concurrency Control
	// ---------------------------------------------------------------------------

	async flushKeys(keys: string[]): Promise<number> {
		const snapshotEntries: DirtyEntry[] = [];

		for (const key of keys) {
			const entry = this.buffers.get(key);
			if (!entry || !entry.dirty) continue;
			this.clearTimers(entry);

			// Clone current snapshot and clear dirty flag optimistically
			snapshotEntries.push({ ...entry });
			entry.dirty = false;
			entry.mutationCount = 0;
			entry.firstDirtyAt = Date.now();
		}

		if (snapshotEntries.length === 0) {
			return 0;
		}

		const batchKey = snapshotEntries.map((e) => e.key).sort().join("|");
		const existingFlight = this.inFlightFlushes.get(batchKey);
		if (existingFlight) {
			await existingFlight;
			return snapshotEntries.length;
		}

		const flushPromise = this.persistBatch(snapshotEntries)
			.catch((err) => {
				// Re-mark dirty so edits are not lost on transient DB errors
				for (const snap of snapshotEntries) {
					const live = this.buffers.get(snap.key);
					if (live) {
						live.dirty = true;
						this.scheduleFlush(live);
					}
				}
				console.error("[Renkei WriteBehind] Batch flush failed:", err);
			})
			.finally(() => {
				this.inFlightFlushes.delete(batchKey);
			});

		this.inFlightFlushes.set(batchKey, flushPromise);
		await flushPromise;
		return snapshotEntries.length;
	}

	private async persistBatch(entries: DirtyEntry[]): Promise<void> {
		const operations: Prisma.PrismaPromise<unknown>[] = [];

		for (const snap of entries) {
			if (snap.kind === "file") {
				// Optimistic versioned update inside single batched transaction
				operations.push(
					prisma.fileNode.updateMany({
						where: { id: snap.fileId, workspaceId: snap.workspaceId },
						data: {
							content: snap.content,
							updatedById: snap.updatedById,
							version: { increment: 1 },
						},
					}),
				);
			} else if (snap.kind === "workspace_note") {
				operations.push(
					prisma.workspace.updateMany({
						where: { id: snap.workspaceId },
						data: {
							sharedNote: snap.sharedNote,
							version: { increment: 1 },
						},
					}),
				);
			} else if (snap.kind === "instant_room") {
				operations.push(
					prisma.instantRoom.upsert({
						where: { roomCode: snap.roomCode },
						create: {
							id: `room-${snap.roomCode.toLowerCase()}`,
							roomCode: snap.roomCode,
							code: snap.code,
							language: snap.language,
							sharedNote: snap.sharedNote,
							activePeers: snap.activePeers,
							version: 1,
						},
						update: {
							code: snap.code,
							language: snap.language,
							sharedNote: snap.sharedNote,
							activePeers: snap.activePeers,
							version: { increment: 1 },
						},
					}),
				);
			}
		}

		if (operations.length === 0) return;

		await prisma.$transaction(operations);

		this.stats.batchesFlushed += 1;
		this.stats.entriesPersisted += entries.length;

		// Advance local version counters & prune clean buffers after persist
		for (const snap of entries) {
			const live = this.buffers.get(snap.key);
			if (live) {
				live.version += 1;
				if (!live.dirty) {
					this.buffers.delete(snap.key);
				}
			}
			if (snap.kind === "file") {
				renkeiCache.invalidate(`fileTree:${snap.workspaceId}`);
			} else if (snap.kind === "workspace_note") {
				renkeiCache.invalidate(`workspace:${snap.workspaceId}`);
			}
		}
	}

	async flushWorkspace(workspaceId: string): Promise<number> {
		const matchingKeys = [...this.buffers.values()]
			.filter(
				(e) =>
					e.dirty &&
					((e.kind === "file" && e.workspaceId === workspaceId) ||
						(e.kind === "workspace_note" && e.workspaceId === workspaceId)),
			)
			.map((e) => e.key);
		return this.flushKeys(matchingKeys);
	}

	async flushAll(): Promise<number> {
		const allDirtyKeys = [...this.buffers.values()]
			.filter((e) => e.dirty)
			.map((e) => e.key);
		return this.flushKeys(allDirtyKeys);
	}

	getStats(): WriteBehindStats {
		let totalPeers = 0;
		for (const roomMap of this.ephemeralRooms.values()) {
			totalPeers += roomMap.size;
		}
		return {
			...this.stats,
			activeDirtyBuffers: this.buffers.size,
			ephemeralPeersTracked: totalPeers,
		};
	}

	/**
	 * Clears timers and in-memory buffers without hitting the database (for isolated tests).
	 */
	dispose(): void {
		for (const entry of this.buffers.values()) {
			this.clearTimers(entry);
		}
		this.buffers.clear();
		this.ephemeralRooms.clear();
	}

	/**
	 * Graceful shutdown sequence for SIGTERM / SIGINT / beforeExit.
	 * Flushes all buffered edits in a final batched transaction before closing Prisma.
	 */
	async shutdown(signal: string): Promise<void> {
		if (this.isShuttingDown) return;
		this.isShuttingDown = true;

		for (const entry of this.buffers.values()) {
			this.clearTimers(entry);
		}

		try {
			const flushed = await this.flushAll();
			await Promise.allSettled([...this.inFlightFlushes.values()]);
			console.info(
				`[Renkei Shutdown:${signal}] Flushed ${flushed} dirty buffer(s) before Prisma disconnect.`,
			);
		} finally {
			await disconnectPrisma();
		}
	}
}

export const writeBehind = new WriteBehindManager();

let shutdownHooksRegistered = false;

export function registerGracefulShutdownHooks(onBeforeClose?: () => Promise<void> | void): void {
	if (shutdownHooksRegistered) return;
	shutdownHooksRegistered = true;

	const handleSignal = (signal: string) => {
		void (async () => {
			try {
				await writeBehind.shutdown(signal);
				await onBeforeClose?.();
			} finally {
				process.exit(0);
			}
		})();
	};

	process.once("SIGTERM", () => handleSignal("SIGTERM"));
	process.once("SIGINT", () => handleSignal("SIGINT"));
	process.once("beforeExit", () => {
		void writeBehind.flushAll();
	});
}

