import type { Server, Socket } from "socket.io";
import type { HttpRequest, HttpResponse, TemplatedApp } from "uWebSockets.js";
import { writeBehind, registerGracefulShutdownHooks } from "../db/write-behind.js";
import { renkeiRepo } from "../repositories/renkei-repository.js";
import * as authService from "../service/auth-service.js";
import { WorkspaceServiceMsg, RoomServiceMsg } from "../types/message.js";
import type { Cursor, EditOp } from "../types/operation.js";

interface SocketPeerContext {
	userId: string;
	displayName: string;
	workspaceId: string;
}

const peerRegistry = new Map<string, SocketPeerContext>();

export function registerOptimizedCollabHandlers(io: Server): void {
	registerGracefulShutdownHooks(async () => {
		await io.close();
	});

	io.on("connection", (socket: Socket) => {
		socket.on(
			WorkspaceServiceMsg.JOIN_PROJECT,
			async ({ projectId, token }: { projectId: string; token: string }) => {
				try {
					const payload = authService.verifyToken(token);
					if (!payload) {
						socket.emit(WorkspaceServiceMsg.PERMISSION_DENIED, "Authentication required.");
						return;
					}

					const [{ workspace, role, fileTree }, user] = await Promise.all([
						renkeiRepo.getWorkspaceBootstrap(projectId, payload.sub),
						renkeiRepo.getPublicUser(payload.sub),
					]);

					const displayName = user?.name ?? payload.username;
					const roomChannel = `project:${projectId}`;

					await socket.join(roomChannel);
					peerRegistry.set(socket.id, {
						userId: payload.sub,
						displayName,
						workspaceId: projectId,
					});

					writeBehind.setEphemeralPresence(roomChannel, {
						socketId: socket.id,
						userId: payload.sub,
						displayName,
						fileId: fileTree[0]?.id ?? null,
						cursor: [1, 1],
						pointer: null,
						lastSeenAt: Date.now(),
					});

					socket.emit(WorkspaceServiceMsg.JOIN_PROJECT, {
						projectId: workspace.id,
						role,
						fileTree,
						sharedNote: workspace.sharedNote,
					});

					socket.to(roomChannel).emit(RoomServiceMsg.SYNC_USERS, {
						peers: writeBehind.getEphemeralPeers(roomChannel),
					});
				} catch (err) {
					const msg = err instanceof Error ? err.message : "Failed to join workspace";
					socket.emit(WorkspaceServiceMsg.PERMISSION_DENIED, msg);
				}
			},
		);

		socket.on(
			WorkspaceServiceMsg.FILE_EDIT,
			async ({
				projectId,
				fileId,
				op,
				content,
			}: {
				projectId: string;
				fileId: string;
				op: EditOp;
				content?: string;
			}) => {
				const ctx = peerRegistry.get(socket.id);
				if (!ctx || ctx.workspaceId !== projectId) return;

				try {
					await renkeiRepo.requirePermission(projectId, ctx.userId, "edit");
				} catch (err) {
					socket.emit(
						WorkspaceServiceMsg.PERMISSION_DENIED,
						err instanceof Error ? err.message : "Edit forbidden",
					);
					return;
				}

				socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.FILE_EDIT, {
					fileId,
					op,
					userId: ctx.userId,
				});

				if (content !== undefined) {
					renkeiRepo.bufferFileEdit({
						workspaceId: projectId,
						fileId,
						content,
						updatedById: ctx.userId,
					});
				}
			},
		);

		socket.on(
			WorkspaceServiceMsg.FILE_CURSOR,
			({
				projectId,
				fileId,
				cursor,
			}: {
				projectId: string;
				fileId: string;
				cursor: Cursor;
			}) => {
				const ctx = peerRegistry.get(socket.id);
				if (!ctx) return;

				writeBehind.updateEphemeralCursor(
					`project:${projectId}`,
					socket.id,
					fileId,
					cursor,
				);

				socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.FILE_CURSOR, {
					userId: ctx.userId,
					fileId,
					cursor,
				});
			},
		);

		socket.on(RoomServiceMsg.UPDATE_MD, (note: string) => {
			const ctx = peerRegistry.get(socket.id);
			if (!ctx) return;
			socket.to(`project:${ctx.workspaceId}`).emit(RoomServiceMsg.UPDATE_MD, note);
			renkeiRepo.bufferNoteEdit(ctx.workspaceId, note);
		});

		const handleDisconnect = async () => {
			const ctx = peerRegistry.get(socket.id);
			if (!ctx) return;
			peerRegistry.delete(socket.id);

			const roomChannel = `project:${ctx.workspaceId}`;
			const remainingPeers = writeBehind.removeEphemeralPresence(roomChannel, socket.id);

			socket.to(roomChannel).emit(RoomServiceMsg.SYNC_USERS, {
				peers: writeBehind.getEphemeralPeers(roomChannel),
			});

			if (remainingPeers === 0) {
				await writeBehind.flushWorkspace(ctx.workspaceId);
			}
		};

		socket.on(RoomServiceMsg.LEAVE, () => {
			void handleDisconnect();
		});
		socket.on("disconnecting", () => {
			void handleDisconnect();
		});
	});
}

export function registerOptimizedApiRoutes(app: TemplatedApp): void {
	app.get("/api/v2/projects/:projectId/executions", (res: HttpResponse, req: HttpRequest) => {
		const projectId = req.getParameter(0) ?? "";
		const limitParam = Number(req.getQuery("limit")) || 25;
		const cursorCreatedAt = req.getQuery("cursorCreatedAt");
		const cursorId = req.getQuery("cursorId");
		const authHeader = req.getHeader("authorization");
		const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
		const payload = authService.verifyToken(token);

		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});

		void (async () => {
			try {
				if (!payload) {
					if (!aborted) {
						res.cork(() => {
							res.writeStatus("401 Unauthorized").end(JSON.stringify({ error: "Unauthorized" }));
						});
					}
					return;
				}

				const result = await renkeiRepo.listExecutionHistory({
					workspaceId: projectId,
					userId: payload.sub,
					limit: limitParam,
					cursor:
						cursorCreatedAt && cursorId
							? { createdAt: cursorCreatedAt, id: cursorId }
							: undefined,
				});

				if (!aborted) {
					res.cork(() => {
						res.writeHeader("Content-Type", "application/json");
						res.end(JSON.stringify(result));
					});
				}
			} catch (err) {
				if (!aborted) {
					const msg = err instanceof Error ? err.message : "Error";
					res.cork(() => {
						res.writeStatus(msg.startsWith("Forbidden") ? "403 Forbidden" : "400 Bad Request")
							.end(JSON.stringify({ error: msg }));
					});
				}
			}
		})();
	});
}

