import type { ExecutionStatus, Prisma, Role } from "@prisma/client";
import { BatchLoader, renkeiCache } from "../db/cache.js";
import { prisma } from "../db/prisma.js";
import { writeBehind } from "../db/write-behind.js";

export type Permission =
	| "view"
	| "edit"
	| "execute"
	| "manageGit"
	| "manageEnv"
	| "manageMembers"
	| "manageProject";

const ROLE_PERMISSIONS: Record<Role, Set<Permission>> = {
	OWNER: new Set([
		"view",
		"edit",
		"execute",
		"manageGit",
		"manageEnv",
		"manageMembers",
		"manageProject",
	]),
	EDITOR: new Set(["view", "edit", "execute", "manageGit"]),
	EXECUTOR: new Set(["view", "execute"]),
	VIEWER: new Set(["view"]),
};

export interface PublicUserDTO {
	id: string;
	name: string;
	email: string;
	username: string;
	avatar: string;
	theme: string;
	fontSize: number;
	tabSize: number;
	keybindings: string;
	createdAt: Date;
}

export interface FileTreeNodeDTO {
	id: string;
	workspaceId: string;
	parentId: string | null;
	path: string;
	name: string;
	type: "FILE" | "FOLDER";
	language: string;
	version: number;
	updatedAt: Date;
	updatedById: string | null;
}

export interface FileContentDTO {
	id: string;
	workspaceId: string;
	path: string;
	content: string;
	language: string;
	version: number;
	updatedAt: Date;
}

export interface PaginatedExecutionsDTO {
	items: {
		id: string;
		userId: string;
		userName: string;
		filePath: string;
		language: string;
		exitCode: number;
		durationMs: number;
		status: ExecutionStatus;
		createdAt: Date;
		stdout: string;
		stderr: string;
	}[];
	nextCursor: { createdAt: string; id: string } | null;
}

const publicUserBatchLoader = new BatchLoader<string, PublicUserDTO | null>(
	async (userIds) => {
		const rows = await prisma.user.findMany({
			where: { id: { in: [...userIds] } },
			select: {
				id: true,
				name: true,
				email: true,
				username: true,
				avatar: true,
				theme: true,
				fontSize: true,
				tabSize: true,
				keybindings: true,
				createdAt: true,
			},
		});
		const map = new Map<string, PublicUserDTO | null>();
		for (const row of rows) {
			map.set(row.id, row);
			renkeiCache.set(`userPublic:${row.id}`, row);
		}
		return map;
	},
	() => null,
);

const rbacMembershipBatchLoader = new BatchLoader<string, Role | null>(
	async (compositeKeys) => {
		const pairs = compositeKeys
			.map((k) => {
				const [workspaceId, userId] = k.split(":");
				return workspaceId && userId ? { workspaceId, userId } : null;
			})
			.filter((x): x is { workspaceId: string; userId: string } => x !== null);

		const map = new Map<string, Role | null>();
		if (pairs.length === 0) return map;

		const rows = await prisma.workspaceMembership.findMany({
			where: { OR: pairs },
			select: { workspaceId: true, userId: true, role: true },
		});

		for (const row of rows) {
			const key = `${row.workspaceId}:${row.userId}`;
			map.set(key, row.role);
			renkeiCache.set(`rbac:${key}`, row.role, 30_000);
		}
		return map;
	},
	() => null,
);

export class RenkeiRepository {
	async getMemberRole(workspaceId: string, userId: string): Promise<Role | null> {
		const cacheKey = `rbac:${workspaceId}:${userId}`;
		return renkeiCache.getOrLoad<Role | null>(
			cacheKey,
			async () => {
				const ws = await prisma.workspace.findUnique({
					where: { id: workspaceId },
					select: {
						ownerId: true,
						memberships: {
							where: { userId },
							select: { role: true },
							take: 1,
						},
					},
				});

				if (!ws) return null;
				if (ws.ownerId === userId) return "OWNER";
				return ws.memberships[0]?.role ?? null;
			},
			{ ttlMs: 30_000 },
		);
	}

	async getMemberRoleBatched(workspaceId: string, userId: string): Promise<Role | null> {
		const cacheKey = `rbac:${workspaceId}:${userId}`;
		const cached = renkeiCache.lru.get<Role | null>(cacheKey);
		if (cached !== undefined) return cached;
		return rbacMembershipBatchLoader.load(`${workspaceId}:${userId}`);
	}

	async requirePermission(
		workspaceId: string,
		userId: string,
		permission: Permission,
	): Promise<Role> {
		const role = await this.getMemberRole(workspaceId, userId);
		if (!role || !ROLE_PERMISSIONS[role].has(permission)) {
			throw new Error(
				`Forbidden: requires '${permission}' permission (current role: ${role ?? "NONE"}).`,
			);
		}
		return role;
	}

	invalidateRbac(workspaceId: string, userId?: string): void {
		if (userId) {
			renkeiCache.invalidate(`rbac:${workspaceId}:${userId}`);
		} else {
			renkeiCache.invalidateByPrefix(`rbac:${workspaceId}:`);
		}
	}

	async getPublicUser(userId: string): Promise<PublicUserDTO | null> {
		return renkeiCache.getOrLoad<PublicUserDTO | null>(
			`userPublic:${userId}`,
			() => publicUserBatchLoader.load(userId),
			{ skipCacheNull: true },
		);
	}

	async getPublicUsersBatch(userIds: string[]): Promise<PublicUserDTO[]> {
		const results = await Promise.all(userIds.map((id) => this.getPublicUser(id)));
		return results.filter((u): u is PublicUserDTO => u !== null);
	}

	async getWorkspaceBootstrap(workspaceId: string, userId: string) {
		const role = await this.requirePermission(workspaceId, userId, "view");

		const [workspace, fileTree] = await Promise.all([
			renkeiCache.getOrLoad(`workspace:${workspaceId}`, () =>
				prisma.workspace.findUnique({
					where: { id: workspaceId },
					select: {
						id: true,
						name: true,
						description: true,
						ownerId: true,
						roomCode: true,
						defaultLanguage: true,
						sharedNote: true,
						packageManager: true,
						runtimeVersions: true,
						dependencies: true,
						gitInitialized: true,
						gitBranch: true,
						gitBranches: true,
						gitStagedFiles: true,
						githubRepo: true,
						version: true,
						updatedAt: true,
					},
				}),
			),
			renkeiCache.getOrLoad<FileTreeNodeDTO[]>(`fileTree:${workspaceId}`, () =>
				prisma.fileNode.findMany({
					where: { workspaceId },
					select: {
						id: true,
						workspaceId: true,
						parentId: true,
						path: true,
						name: true,
						type: true,
						language: true,
						version: true,
						updatedAt: true,
						updatedById: true,
					},
					orderBy: [{ type: "asc" }, { path: "asc" }],
				}),
			),
		]);

		if (!workspace) {
			throw new Error("Workspace not found.");
		}

		return { workspace, role, fileTree };
	}

	async getFileContent(workspaceId: string, fileId: string): Promise<FileContentDTO | null> {
		const pending = writeBehind.getPendingFileContent(workspaceId, fileId);
		const dbRecord = await renkeiCache.getOrLoad<FileContentDTO | null>(
			`fileContent:${fileId}`,
			() =>
				prisma.fileNode.findFirst({
					where: { id: fileId, workspaceId },
					select: {
						id: true,
						workspaceId: true,
						path: true,
						content: true,
						language: true,
						version: true,
						updatedAt: true,
					},
				}),
			{ skipCacheNull: true },
		);

		if (!dbRecord) return null;
		if (pending) {
			return {
				...dbRecord,
				content: pending.content,
				version: pending.version,
			};
		}
		return dbRecord;
	}

	bufferFileEdit(params: {
		workspaceId: string;
		fileId: string;
		content: string;
		updatedById: string;
		baseVersion?: number | undefined;
	}): { version: number; mutationCount: number } {
		const entry = writeBehind.enqueueFileEdit(params);
		return { version: entry.version, mutationCount: entry.mutationCount };
	}

	bufferNoteEdit(workspaceId: string, sharedNote: string, baseVersion?: number): void {
		writeBehind.enqueueWorkspaceNoteEdit({ workspaceId, sharedNote, baseVersion });
	}

	async checkpointFile(workspaceId: string, fileId: string): Promise<number> {
		return writeBehind.flushKeys([`file:${workspaceId}:${fileId}`]);
	}

	async getOrInitInstantRoom(roomCode: string, defaultCode: string) {
		return renkeiCache.getOrLoad(`instantRoom:${roomCode}`, () =>
			prisma.instantRoom.upsert({
				where: { roomCode },
				create: {
					id: `room-${roomCode.toLowerCase()}`,
					roomCode,
					code: defaultCode,
					language: "python",
					sharedNote: "",
					activePeers: 1,
				},
				update: {
					activePeers: { increment: 1 },
				},
				select: {
					id: true,
					roomCode: true,
					code: true,
					language: true,
					sharedNote: true,
					version: true,
				},
			}),
		);
	}

	async listExecutionHistory(params: {
		workspaceId: string;
		userId: string;
		limit?: number | undefined;
		cursor?: { createdAt: string; id: string } | undefined;
	}): Promise<PaginatedExecutionsDTO> {
		await this.requirePermission(params.workspaceId, params.userId, "view");
		const take = Math.min(Math.max(params.limit ?? 25, 1), 100);

		const where: Prisma.ExecutionRunWhereInput = {
			workspaceId: params.workspaceId,
		};

		if (params.cursor) {
			const cursorDate = new Date(params.cursor.createdAt);
			where.OR = [
				{ createdAt: { lt: cursorDate } },
				{ createdAt: cursorDate, id: { lt: params.cursor.id } },
			];
		}

		const rows = await prisma.executionRun.findMany({
			where,
			take: take + 1,
			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			select: {
				id: true,
				userId: true,
				userName: true,
				filePath: true,
				language: true,
				exitCode: true,
				durationMs: true,
				status: true,
				createdAt: true,
				stdout: true,
				stderr: true,
			},
		});

		const hasMore = rows.length > take;
		const items = hasMore ? rows.slice(0, take) : rows;
		const lastItem = items[items.length - 1];

		return {
			items,
			nextCursor:
				hasMore && lastItem
					? { createdAt: lastItem.createdAt.toISOString(), id: lastItem.id }
					: null,
		};
	}

	async recordExecutionRun(input: {
		id: string;
		workspaceId: string;
		userId: string;
		userName: string;
		fileId?: string | null | undefined;
		filePath: string;
		language: string;
		code: string;
		stdin: string;
		args: string[];
		stdout: string;
		stderr: string;
		exitCode: number;
		durationMs: number;
		status: ExecutionStatus;
	}) {
		const [execution] = await prisma.$transaction([
			prisma.executionRun.create({
				data: {
					id: input.id,
					workspaceId: input.workspaceId,
					userId: input.userId,
					userName: input.userName,
					fileId: input.fileId ?? null,
					filePath: input.filePath,
					language: input.language,
					code: input.code,
					stdin: input.stdin,
					args: input.args,
					stdout: input.stdout,
					stderr: input.stderr,
					exitCode: input.exitCode,
					durationMs: input.durationMs,
					status: input.status,
				},
				select: {
					id: true,
					workspaceId: true,
					userId: true,
					userName: true,
					filePath: true,
					language: true,
					stdout: true,
					stderr: true,
					exitCode: true,
					durationMs: true,
					status: true,
					createdAt: true,
				},
			}),
			prisma.sessionEvent.create({
				data: {
					id: `evt-${input.id}`,
					workspaceId: input.workspaceId,
					userId: input.userId,
					eventType: "EXECUTION",
					summary: `Executed ${input.filePath} (${input.language}) -> exit ${input.exitCode}`,
				},
			}),
		]);

		return execution;
	}

	async updateMemberRole(params: {
		workspaceId: string;
		actorUserId: string;
		targetUserId: string;
		newRole: Role;
	}): Promise<void> {
		await this.requirePermission(params.workspaceId, params.actorUserId, "manageMembers");

		await prisma.$transaction([
			prisma.workspaceMembership.update({
				where: {
					workspaceId_userId: {
						workspaceId: params.workspaceId,
						userId: params.targetUserId,
					},
				},
				data: { role: params.newRole },
			}),
			prisma.sessionEvent.create({
				data: {
					id: `evt-role-${Date.now()}-${params.targetUserId.slice(0, 6)}`,
					workspaceId: params.workspaceId,
					userId: params.actorUserId,
					eventType: "ROLE_CHANGE",
					summary: `Updated role for ${params.targetUserId} -> ${params.newRole}`,
				},
			}),
		]);

		this.invalidateRbac(params.workspaceId, params.targetUserId);
	}
}

export const renkeiRepo = new RenkeiRepository();

