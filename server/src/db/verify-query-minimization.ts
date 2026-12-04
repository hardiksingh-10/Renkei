import { renkeiCache, SingleFlight } from "./cache.js";
import { checkDatabaseHealth, disconnectPrisma, prisma, queryTelemetry } from "./prisma.js";
import { WriteBehindManager } from "./write-behind.js";
import { renkeiRepo } from "../repositories/renkei-repository.js";

async function verifyAlgorithmsWithoutDb(): Promise<void> {
	console.info("\n=== 1. Algorithm Verification (Single-Flight + Coalescing + Ephemeral) ===");

	renkeiCache.lru.clear();
	let loaderInvocations = 0;
	const sf = new SingleFlight();
	const concurrentCalls = Array.from({ length: 20 }, () =>
		renkeiCache.getOrLoad("test:room:proj-starter-1", async () => {
			loaderInvocations += 1;
			await new Promise((r) => setTimeout(r, 25));
			return { id: "proj-starter-1", name: "Renkei Starter" };
		}),
	);
	await Promise.all(concurrentCalls);

	await Promise.all(
		Array.from({ length: 10 }, () =>
			renkeiCache.getOrLoad("test:room:proj-starter-1", async () => {
				loaderInvocations += 1;
				return { id: "proj-starter-1", name: "Renkei Starter" };
			}),
		),
	);

	console.info(
		`[Single-Flight + Cache] 30 concurrent/repeat lookups -> DB loader calls: ${loaderInvocations} (expected: 1), coalesced flights: ${renkeiCache.stats().coalescedFlights}, cache hits: ${renkeiCache.stats().hits}`,
	);
	if (loaderInvocations !== 1 || sf.activeCount() !== 0) {
		throw new Error(`Single-Flight invariant failed: loaderInvocations=${loaderInvocations}`);
	}

	const wb = new WriteBehindManager({ debounceMs: 5000, maxWaitMs: 10000, maxMutations: 1000 });

	for (let i = 1; i <= 100; i++) {
		wb.enqueueFileEdit({
			workspaceId: "proj-starter-1",
			fileId: "file-main-ts",
			content: `console.log("keystroke ${i}");`,
			updatedById: "user-demo-1",
		});
	}
	for (let c = 1; c <= 500; c++) {
		wb.updateEphemeralCursor("project:proj-starter-1", "sock-1", "file-main-ts", [1, c]);
	}

	const wbStats = wb.getStats();
	console.info(
		`[Write-Behind Coalescing] 100 keystrokes + 500 cursor moves -> buffered entries queued for DB: ${wbStats.activeDirtyBuffers} (expected: 1 file entry), buffered mutations: ${wbStats.mutationsBuffered}`,
	);
	if (wbStats.activeDirtyBuffers !== 1) {
		wb.dispose();
		throw new Error(`Expected 1 coalesced dirty buffer, got ${wbStats.activeDirtyBuffers}`);
	}
	wb.dispose();
}

async function verifyLivePrismaTelemetry(): Promise<void> {
	console.info("\n=== 2. Live PostgreSQL + Prisma Query Telemetry ===");
	const healthy = await checkDatabaseHealth();
	if (!healthy) {
		console.warn(
			"[Live Telemetry Skipped] PostgreSQL is not reachable at DATABASE_URL. Configure PostgreSQL and run `npx prisma migrate dev` + `npx tsx prisma/seed-from-json.ts` to measure live SQL counts.",
		);
		return;
	}

	const sampleWs = await prisma.workspace.findFirst({
		select: {
			id: true,
			ownerId: true,
			files: {
				where: { type: "FILE" },
				select: { id: true, content: true },
				take: 1,
			},
		},
	});

	if (!sampleWs || sampleWs.files.length === 0) {
		console.warn("[Live Telemetry Skipped] No seeded workspace found. Run `npm run db:seed-json` first.");
		return;
	}

	const targetWsId = sampleWs.id;
	const targetOwnerId = sampleWs.ownerId;
	const targetFile = sampleWs.files[0]!;

	queryTelemetry.reset();
	renkeiCache.lru.clear();

	const joinReport = await queryTelemetry.measure("20 Concurrent room:join + RBAC", async () => {
		await Promise.all(
			Array.from({ length: 20 }, () =>
				renkeiRepo.getWorkspaceBootstrap(targetWsId, targetOwnerId),
			),
		);
	});
	console.info(
		`[Telemetry] ${joinReport.label}: ${joinReport.queriesExecuted} SQL queries (${joinReport.durationMs}ms) -> ops:`,
		joinReport.byOperation,
	);

	const rbacWarmReport = await queryTelemetry.measure("50 Warm RBAC Checks", async () => {
		for (let i = 0; i < 50; i++) {
			await renkeiRepo.getMemberRole(targetWsId, targetOwnerId);
		}
	});
	console.info(
		`[Telemetry] ${rbacWarmReport.label}: ${rbacWarmReport.queriesExecuted} SQL queries (expected: 0)`,
	);

	const editReport = await queryTelemetry.measure("40 Keystroke Edits + Checkpoint Flush", async () => {
		for (let i = 1; i <= 39; i++) {
			renkeiRepo.bufferFileEdit({
				workspaceId: targetWsId,
				fileId: targetFile.id,
				content: `// Coalesced edit #${i}\n${targetFile.content}`,
				updatedById: targetOwnerId,
			});
		}
		renkeiRepo.bufferFileEdit({
			workspaceId: targetWsId,
			fileId: targetFile.id,
			content: targetFile.content,
			updatedById: targetOwnerId,
		});
		await renkeiRepo.checkpointFile(targetWsId, targetFile.id);
	});
	console.info(
		`[Telemetry] ${editReport.label}: ${editReport.queriesExecuted} SQL queries (${editReport.durationMs}ms) -> ops:`,
		editReport.byOperation,
	);
}

async function run(): Promise<void> {
	await verifyAlgorithmsWithoutDb();
	await verifyLivePrismaTelemetry();
}

run()
	.catch((err) => {
		console.error("[Verification Failed]", err);
		process.exitCode = 1;
	})
	.finally(async () => {
		await disconnectPrisma();
	});

