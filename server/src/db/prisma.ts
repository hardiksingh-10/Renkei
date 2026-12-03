import { Prisma, PrismaClient } from "@prisma/client";

export interface QueryLogEntry {
	query: string;
	params: string;
	durationMs: number;
	timestamp: number;
}

class QueryTelemetryCollector {
	private enabled = process.env.PRISMA_LOG_QUERIES === "true";
	private totalQueries = 0;
	private totalDurationMs = 0;
	private countsByOperation = new Map<string, number>();
	private recent: QueryLogEntry[] = [];
	private readonly maxRecent = 100;

	record(event: { query: string; params: string; duration: number }): void {
		this.totalQueries += 1;
		this.totalDurationMs += event.duration;

		const opMatch = event.query.trim().match(/^(SELECT|INSERT|UPDATE|DELETE|BEGIN|COMMIT|ROLLBACK)/i);
		const op = opMatch?.[1]?.toUpperCase() ?? "OTHER";
		this.countsByOperation.set(op, (this.countsByOperation.get(op) ?? 0) + 1);

		this.recent.push({
			query: event.query,
			params: event.params,
			durationMs: event.duration,
			timestamp: Date.now(),
		});
		if (this.recent.length > this.maxRecent) {
			this.recent.shift();
		}

		if (this.enabled) {
			console.debug(`[PrismaQuery ${event.duration}ms] ${event.query}`);
		}
	}

	setVerbose(enabled: boolean): void {
		this.enabled = enabled;
	}

	reset(): void {
		this.totalQueries = 0;
		this.totalDurationMs = 0;
		this.countsByOperation.clear();
		this.recent = [];
	}

	snapshot(): {
		totalQueries: number;
		totalDurationMs: number;
		byOperation: Record<string, number>;
		recent: QueryLogEntry[];
	} {
		return {
			totalQueries: this.totalQueries,
			totalDurationMs: this.totalDurationMs,
			byOperation: Object.fromEntries(this.countsByOperation.entries()),
			recent: [...this.recent],
		};
	}

	/**
	 * Measures exact Prisma queries issued inside an async workflow.
	 */
	async measure<T>(
		label: string,
		fn: () => Promise<T>,
	): Promise<{
		result: T;
		queriesExecuted: number;
		durationMs: number;
		byOperation: Record<string, number>;
		label: string;
	}> {
		const beforeTotal = this.totalQueries;
		const beforeDuration = this.totalDurationMs;
		const beforeOps = new Map(this.countsByOperation);

		const result = await fn();

		const deltaOps: Record<string, number> = {};
		for (const [op, count] of this.countsByOperation.entries()) {
			const delta = count - (beforeOps.get(op) ?? 0);
			if (delta > 0) {
				deltaOps[op] = delta;
			}
		}

		return {
			label,
			result,
			queriesExecuted: this.totalQueries - beforeTotal,
			durationMs: this.totalDurationMs - beforeDuration,
			byOperation: deltaOps,
		};
	}
}

export const queryTelemetry = new QueryTelemetryCollector();

declare global {
	// eslint-disable-next-line no-var
	var __renkeiPrisma: PrismaClient<Prisma.PrismaClientOptions, "query" | "warn" | "error"> | undefined;
}

function createPrismaClient(): PrismaClient<Prisma.PrismaClientOptions, "query" | "warn" | "error"> {
	const client = new PrismaClient({
		log: [
			{ emit: "event", level: "query" },
			{ emit: "stdout", level: "warn" },
			{ emit: "stdout", level: "error" },
		],
	});

	client.$on("query", (e) => {
		queryTelemetry.record({
			query: e.query,
			params: e.params,
			duration: e.duration,
		});
	});

	return client;
}

/**
 * Hot-reload-safe singleton Prisma client (works across Next.js & Node uWebSockets/Socket.IO).
 */
export const prisma = globalThis.__renkeiPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
	globalThis.__renkeiPrisma = prisma;
}

export async function checkDatabaseHealth(): Promise<boolean> {
	try {
		await prisma.$queryRaw`SELECT 1`;
		return true;
	} catch {
		return false;
	}
}

export async function disconnectPrisma(): Promise<void> {
	await prisma.$disconnect();
}

