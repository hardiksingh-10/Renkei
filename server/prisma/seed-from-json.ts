import fs from "node:fs";
import path from "node:path";
import {
	type ExecutionStatus,
	type FileNodeType,
	type GitFileStatus,
	type InviteStatus,
	type KeybindingMode,
	Prisma,
	type Role,
} from "@prisma/client";
import { disconnectPrisma, prisma } from "../src/db/prisma.js";
import type { FileNode, RenkeiDatabase } from "../src/db/types.js";

/**
 * Idempotent JSON-to-PostgreSQL Migration Script (`prisma/seed-from-json.ts`).
 *
 * Safely reads `server/data/renkei-db.json` (or `RENKEI_DB_PATH`), validates records,
 * orders self-referential `FileNode` parents before children, and migrates all data
 * idempotently via `upsert` and `createMany({ skipDuplicates: true })`.
 *
 * Usage:
 *   npx tsx prisma/seed-from-json.ts [--dry-run] [--path=./data/renkei-db.json]
 */

function parseCliArgs() {
	const args = process.argv.slice(2);
	const dryRun = args.includes("--dry-run");
	const pathArg = args.find((a: string) => a.startsWith("--path="));
	const jsonPath =
		pathArg?.slice("--path=".length) ||
		process.env.RENKEI_DB_PATH ||
		path.resolve(process.cwd(), "data", "renkei-db.json");
	return { dryRun, jsonPath };
}

function toRole(role: string): Role {
	const upper = role.toUpperCase();
	if (upper === "OWNER" || upper === "EDITOR" || upper === "EXECUTOR" || upper === "VIEWER") {
		return upper;
	}
	return "VIEWER";
}

function toKeybindingMode(mode?: string): KeybindingMode {
	return mode?.toLowerCase() === "vim" ? "VIM" : "STANDARD";
}

function toFileNodeType(type: string): FileNodeType {
	return type.toLowerCase() === "folder" ? "FOLDER" : "FILE";
}

function toInviteStatus(status: string): InviteStatus {
	const upper = status.toUpperCase();
	if (upper === "ACCEPTED" || upper === "REVOKED") return upper;
	return "PENDING";
}

function toExecutionStatus(status: string): ExecutionStatus {
	const upper = status.toUpperCase();
	if (upper === "ERROR" || upper === "CANCELLED") return upper;
	return "SUCCESS";
}

function toGitFileStatus(status: string): GitFileStatus {
	const upper = status.toUpperCase();
	if (upper === "ADDED" || upper === "DELETED") return upper;
	return "MODIFIED";
}

function safeDate(value?: string): Date {
	if (!value) return new Date();
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Topologically sorts FileNodes so every folder precedes its children,
 * preventing self-referential foreign key violations on insert/upsert.
 */
function sortFilesParentFirst(files: FileNode[]): FileNode[] {
	const byId = new Map(files.map((f) => [f.id, f]));
	const depthCache = new Map<string, number>();

	const getDepth = (node: FileNode, visited = new Set<string>()): number => {
		const cached = depthCache.get(node.id);
		if (cached !== undefined) return cached;
		if (!node.parentId || visited.has(node.id)) {
			depthCache.set(node.id, 0);
			return 0;
		}
		const parent = byId.get(node.parentId);
		if (!parent) {
			depthCache.set(node.id, 0);
			return 0;
		}
		visited.add(node.id);
		const d = 1 + getDepth(parent, visited);
		depthCache.set(node.id, d);
		return d;
	};

	return [...files].sort((a, b) => getDepth(a) - getDepth(b));
}

async function main(): Promise<void> {
	const { dryRun, jsonPath } = parseCliArgs();

	if (!fs.existsSync(jsonPath)) {
		throw new Error(`JSON database file not found at: ${jsonPath}`);
	}

	const raw = fs.readFileSync(jsonPath, "utf-8");
	const data = JSON.parse(raw) as Partial<RenkeiDatabase>;

	const users = data.users ?? [];
	const projects = data.projects ?? [];
	const files = sortFilesParentFirst(data.files ?? []);
	const memberships = data.memberships ?? [];
	const invites = data.invites ?? [];
	const executions = data.executions ?? [];
	const debugStates = data.debugStates ?? {};

	console.info(`[Migration] Source: ${jsonPath}`);
	console.info(
		`[Migration] Found ${users.length} users, ${projects.length} workspaces, ${files.length} files, ${memberships.length} memberships, ${invites.length} invites, ${executions.length} executions`,
	);

	if (dryRun) {
		console.info("[Migration] Dry-run enabled — skipping PostgreSQL writes.");
		return;
	}

	const userIdSet = new Set(users.map((u) => u.id));
	const projectIdSet = new Set(projects.map((p) => p.id));
	const fileIdSet = new Set(files.map((f) => f.id));

	// 1. Migrate Users (Upsert for idempotency)
	for (const user of users) {
		await prisma.user.upsert({
			where: { id: user.id },
			create: {
				id: user.id,
				name: user.name,
				email: user.email.toLowerCase(),
				username: user.username.toLowerCase(),
				passwordHash: user.passwordHash,
				avatar: user.avatar,
				theme: user.preferences?.theme ?? "olympus-dark",
				fontSize: user.preferences?.fontSize ?? 14,
				tabSize: user.preferences?.tabSize ?? 2,
				keybindings: toKeybindingMode(user.preferences?.keybindings),
				createdAt: safeDate(user.createdAt),
			},
			update: {
				name: user.name,
				avatar: user.avatar,
				theme: user.preferences?.theme ?? "olympus-dark",
				fontSize: user.preferences?.fontSize ?? 14,
				tabSize: user.preferences?.tabSize ?? 2,
				keybindings: toKeybindingMode(user.preferences?.keybindings),
			},
		});
	}

	// 2. Migrate Workspaces + Normalize EnvVars + GitCommits + DebugStates
	for (const project of projects) {
		if (!userIdSet.has(project.ownerId)) {
			console.warn(`[Migration] Skipping project ${project.id}: missing owner ${project.ownerId}`);
			continue;
		}

		await prisma.workspace.upsert({
			where: { id: project.id },
			create: {
				id: project.id,
				name: project.name,
				description: project.description ?? "",
				ownerId: project.ownerId,
				roomCode: project.roomId,
				defaultLanguage: project.defaultLanguage ?? "typescript",
				packageManager: project.env?.packageManager ?? "npm",
				runtimeVersions: (project.env?.runtimeVersions ?? {}) as Prisma.InputJsonValue,
				dependencies: (project.env?.dependencies ?? {}) as Prisma.InputJsonValue,
				gitInitialized: Boolean(project.git?.initialized),
				gitBranch: project.git?.branch ?? "main",
				gitBranches: project.git?.branches ?? ["main"],
				gitStagedFiles: project.git?.stagedFiles ?? [],
				githubRepo: project.git?.githubRepo ?? null,
				createdAt: safeDate(project.createdAt),
				updatedAt: safeDate(project.updatedAt),
			},
			update: {
				name: project.name,
				description: project.description ?? "",
				defaultLanguage: project.defaultLanguage ?? "typescript",
				packageManager: project.env?.packageManager ?? "npm",
				runtimeVersions: (project.env?.runtimeVersions ?? {}) as Prisma.InputJsonValue,
				dependencies: (project.env?.dependencies ?? {}) as Prisma.InputJsonValue,
				gitInitialized: Boolean(project.git?.initialized),
				gitBranch: project.git?.branch ?? "main",
				gitBranches: project.git?.branches ?? ["main"],
				gitStagedFiles: project.git?.stagedFiles ?? [],
				githubRepo: project.git?.githubRepo ?? null,
			},
		});

		// Normalized Environment Variables
		const envVars = project.env?.variables ?? [];
		if (envVars.length > 0) {
			await prisma.projectEnvVar.createMany({
				data: envVars.map((v) => ({
					id: v.id,
					workspaceId: project.id,
					key: v.key,
					value: v.value,
					isSecret: Boolean(v.isSecret),
				})),
				skipDuplicates: true,
			});
		}

		// Normalized Git Commits & File Snapshots
		for (const commit of project.git?.commits ?? []) {
			const commitId = `${project.id}:${commit.hash}`;
			await prisma.gitCommitRecord.upsert({
				where: {
					workspaceId_hash: { workspaceId: project.id, hash: commit.hash },
				},
				create: {
					id: commitId,
					workspaceId: project.id,
					hash: commit.hash,
					message: commit.message,
					authorName: commit.authorName,
					authorEmail: commit.authorEmail,
					branch: commit.branch,
					committedAt: safeDate(commit.timestamp),
				},
				update: {},
			});

			if (commit.files && commit.files.length > 0) {
				await prisma.gitCommitFile.createMany({
					data: commit.files.map((f, idx) => ({
						id: `${commitId}:file:${idx}`,
						commitId,
						path: f.path,
						status: toGitFileStatus(f.status),
						content: f.content,
						prevContent: f.prevContent ?? "",
					})),
					skipDuplicates: true,
				});
			}
		}

		// Debug State
		const debug = debugStates[project.id];
		if (debug) {
			const activeErrorValue = debug.activeError
				? (debug.activeError as unknown as Prisma.InputJsonValue)
				: Prisma.DbNull;
			await prisma.debugStateRecord.upsert({
				where: { workspaceId: project.id },
				create: {
					workspaceId: project.id,
					breakpoints: debug.breakpoints as Prisma.InputJsonValue,
					watchExpressions: debug.watchExpressions as unknown as Prisma.InputJsonValue,
					activeError: activeErrorValue,
				},
				update: {
					breakpoints: debug.breakpoints as Prisma.InputJsonValue,
					watchExpressions: debug.watchExpressions as unknown as Prisma.InputJsonValue,
					activeError: activeErrorValue,
				},
			});
		}
	}

	// 3. Migrate Memberships (Bulk skipDuplicates)
	const validMemberships = memberships.filter(
		(m) => projectIdSet.has(m.projectId) && userIdSet.has(m.userId),
	);
	if (validMemberships.length > 0) {
		await prisma.workspaceMembership.createMany({
			data: validMemberships.map((m) => ({
				id: m.id,
				workspaceId: m.projectId,
				userId: m.userId,
				role: toRole(m.role),
				invitedBy: m.invitedBy,
				createdAt: safeDate(m.createdAt),
			})),
			skipDuplicates: true,
		});
	}

	// 4. Migrate Invites (Bulk skipDuplicates)
	const validInvites = invites.filter(
		(i) => projectIdSet.has(i.projectId) && userIdSet.has(i.createdBy),
	);
	if (validInvites.length > 0) {
		await prisma.workspaceInvite.createMany({
			data: validInvites.map((inv) => ({
				id: inv.id,
				workspaceId: inv.projectId,
				token: inv.token,
				email: inv.email ?? null,
				role: toRole(inv.role),
				createdBy: inv.createdBy,
				status: toInviteStatus(inv.status),
				createdAt: safeDate(inv.createdAt),
			})),
			skipDuplicates: true,
		});
	}

	// 5. Migrate FileNodes in parent-first topological order
	for (const file of files) {
		if (!projectIdSet.has(file.projectId)) continue;
		const validParentId = file.parentId && fileIdSet.has(file.parentId) ? file.parentId : null;
		const validUpdatedBy = userIdSet.has(file.updatedBy) ? file.updatedBy : null;

		await prisma.fileNode.upsert({
			where: { id: file.id },
			create: {
				id: file.id,
				workspaceId: file.projectId,
				parentId: validParentId,
				path: file.path,
				name: file.name,
				type: toFileNodeType(file.type),
				content: file.content ?? "",
				language: file.language ?? "plaintext",
				updatedById: validUpdatedBy,
				updatedAt: safeDate(file.updatedAt),
			},
			update: {
				path: file.path,
				name: file.name,
				parentId: validParentId,
				content: file.content ?? "",
				language: file.language ?? "plaintext",
				updatedById: validUpdatedBy,
			},
		});
	}

	// 6. Migrate ExecutionRuns (Bulk skipDuplicates)
	const validExecutions = executions.filter(
		(e) => projectIdSet.has(e.projectId) && userIdSet.has(e.userId),
	);
	if (validExecutions.length > 0) {
		await prisma.executionRun.createMany({
			data: validExecutions.map((ex) => ({
				id: ex.id,
				workspaceId: ex.projectId,
				userId: ex.userId,
				userName: ex.userName,
				fileId: ex.fileId ?? null,
				filePath: ex.filePath,
				language: ex.language,
				code: ex.code,
				stdin: ex.stdin ?? "",
				args: ex.args ?? [],
				stdout: ex.stdout ?? "",
				stderr: ex.stderr ?? "",
				exitCode: ex.exitCode,
				durationMs: ex.durationMs,
				status: toExecutionStatus(ex.status),
				createdAt: safeDate(ex.createdAt),
			})),
			skipDuplicates: true,
		});
	}

	console.info("[Migration] Completed JSON-to-PostgreSQL migration successfully.");
}

main()
	.catch((err) => {
		console.error("[Migration] Fatal error:", err);
		process.exitCode = 1;
	})
	.finally(async () => {
		await disconnectPrisma();
	});

