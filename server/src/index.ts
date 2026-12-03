/**
 * Socket.IO & HTTP server entry point for Renkei.
 * Features:
 * - WebSocket server setup & real-time workspace sync
 * - REST API endpoints via uWebSockets.js
 * - RBAC permission enforcement
 * - CORS configuration
 */

try {
	process.loadEnvFile?.();
} catch {
	// .env file is optional
}

import type { SignalData } from "simple-peer";
import { Server } from "socket.io";
import { App } from "uWebSockets.js";
import {
	ALLOWED_ORIGINS,
	getCorsHeaders,
	isVercelDeployment,
} from "./cors-config.js";
import type { DebugErrorInfo } from "./db/types.js";
import { renkeiCache } from "./db/cache.js";
import { queryTelemetry } from "./db/prisma.js";
import { registerGracefulShutdownHooks, writeBehind } from "./db/write-behind.js";
import { registerHttpRoutes } from "./http/router.js";
import { registerOptimizedApiRoutes } from "./realtime/collab-handlers.js";
import * as authService from "./service/auth-service.js";
import * as codeService from "./service/code-service.js";
import * as debugService from "./service/debug-service.js";
import * as pointerService from "./service/pointer-service.js";
import * as projectService from "./service/project-service.js";
import * as rbacService from "./service/rbac-service.js";
import * as roomService from "./service/room-service.js";
import * as scrollService from "./service/scroll-service.js";
import * as userService from "./service/user-service.js";
import * as webRTCService from "./service/webrtc-service.js";
import {
	CodeServiceMsg,
	PointerServiceMsg,
	RoomServiceMsg,
	ScrollServiceMsg,
	StreamServiceMsg,
	WorkspaceServiceMsg,
} from "./types/message.js";
import type { Cursor, EditOp } from "./types/operation.js";
import type { Pointer } from "./types/pointer.js";
import type { Scroll } from "./types/scroll.js";
import type {
	ClientToServerEvents,
	ServerToClientEvents,
} from "./types/socket-events.js";
import type { ExecutionResult } from "./types/terminal.js";

const PORT = Number(process.env.PORT) || 3001;

const app = App();

const io = new Server<ClientToServerEvents, ServerToClientEvents>({
	cors: {
		origin: (origin, callback) => {
			if (process.env.NODE_ENV === "development") {
				callback(null, true);
				return;
			}

			if (
				!origin ||
				ALLOWED_ORIGINS.includes(origin as (typeof ALLOWED_ORIGINS)[number]) ||
				isVercelDeployment(origin)
			) {
				callback(null, true);
			} else {
				callback(new Error("Origin not allowed"));
			}
		},
		methods: ["GET", "POST"],
		credentials: true,
	},
	transports: ["websocket", "polling"],
	maxHttpBufferSize: 5e6,
	connectionStateRecovery: {
		maxDisconnectionDuration: 2 * 60 * 1000,
		skipMiddlewares: true,
	},
});

io.attachApp(app);
io.engine.on("connection", (rawSocket) => {
	rawSocket.request = null;
});

// Register REST API routes
registerHttpRoutes(app);
registerOptimizedApiRoutes(app);
registerGracefulShutdownHooks(async () => {
	await io.close();
});

app.get("/api/db/telemetry", (res, req) => {
	const origin = req.getHeader("origin");
	const headers = getCorsHeaders(origin);
	for (const [key, value] of Object.entries(headers)) {
		res.writeHeader(key, value);
	}
	res.writeHeader("Content-Type", "application/json");
	res.end(
		JSON.stringify({
			prismaQueries: queryTelemetry.snapshot(),
			cache: renkeiCache.stats(),
			writeBehind: writeBehind.getStats(),
		}),
	);
});

app.listen(PORT, (token) => {
	if (!token) {
		console.warn(`Port ${PORT} is already in use`);
	}
	console.log(`renkei-server listening on port: ${PORT}`);
});

app.get("/", (res, req) => {
	const origin = req.getHeader("origin");
	const headers = getCorsHeaders(origin);

	for (const [key, value] of Object.entries(headers)) {
		res.writeHeader(key, value);
	}
	res.writeHeader("Content-Type", "text/plain");

	res.end(
		`Hello from renkei-server! Go to ${process.env.CLIENT_URL || "http://localhost:3000"} to start coding.`,
	);
});

app.get("/api/status", (res, req) => {
	const origin = req.getHeader("origin");
	const headers = getCorsHeaders(origin);

	for (const [key, value] of Object.entries(headers)) {
		res.writeHeader(key, value);
	}

	res.writeHeader("Content-Type", "application/json");

	res.end(
		JSON.stringify({
			status: "online",
			app: "renkei",
			uptime: Math.floor(process.uptime()),
			users: io.engine.clientsCount,
		}),
	);
});

// Track authenticated user per socket for RBAC enforcement
const socketAuthUser = new Map<
	string,
	{ userId: string; name: string; projectId: string }
>();

io.on("connection", (socket) => {
	socket.on("ping", () => socket.emit("pong"));
	socket.on(RoomServiceMsg.CREATE, async (name: string) =>
		roomService.create(socket, name),
	);
	socket.on(RoomServiceMsg.JOIN, async (roomID: string, name: string) =>
		roomService.join(socket, io, roomID, name),
	);
	socket.on(RoomServiceMsg.LEAVE, async () => roomService.leave(socket, io));
	socket.on(RoomServiceMsg.TERMINATE, async () =>
		roomService.terminate(socket, io),
	);
	socket.on(RoomServiceMsg.SYNC_USERS, async () =>
		roomService.getUsersInRoom(socket, io),
	);
	socket.on(CodeServiceMsg.SYNC_CODE, async () =>
		codeService.syncCode(socket, io),
	);
	socket.on(CodeServiceMsg.UPDATE_CODE, async (op: EditOp) =>
		codeService.updateCode(socket, op),
	);
	socket.on(CodeServiceMsg.UPDATE_CURSOR, async (cursor: Cursor) =>
		userService.updateCursor(socket, cursor),
	);
	socket.on(CodeServiceMsg.SYNC_LANG, async () =>
		codeService.syncLang(socket, io),
	);
	socket.on(CodeServiceMsg.UPDATE_LANG, async (langID: string) =>
		codeService.updateLang(socket, langID),
	);
	socket.on(ScrollServiceMsg.UPDATE_SCROLL, async (scroll: Scroll) =>
		scrollService.updateScroll(socket, scroll),
	);
	socket.on(RoomServiceMsg.SYNC_MD, () => {
		roomService.syncNote(socket, io);
	});
	socket.on(RoomServiceMsg.UPDATE_MD, async (note: string) =>
		roomService.updateNote(socket, note),
	);
	socket.on(CodeServiceMsg.EXEC, async (isExecuting: boolean) =>
		roomService.updateExecuting(socket, isExecuting),
	);
	socket.on(CodeServiceMsg.UPDATE_TERM, async (data: ExecutionResult) =>
		roomService.updateTerminal(socket, data),
	);
	socket.on(StreamServiceMsg.STREAM_READY, () =>
		webRTCService.onStreamReady(socket),
	);
	socket.on(
		StreamServiceMsg.SIGNAL,
		(data: { signal: SignalData; targetUserID: string }) =>
			webRTCService.handleSignal(socket, data),
	);
	socket.on(StreamServiceMsg.CAMERA_OFF, () =>
		webRTCService.onCameraOff(socket),
	);
	socket.on(StreamServiceMsg.MIC_STATE, (micOn: boolean) =>
		webRTCService.handleMicState(socket, micOn),
	);
	socket.on(StreamServiceMsg.SPEAKER_STATE, (speakersOn: boolean) =>
		webRTCService.handleSpeakerState(socket, speakersOn),
	);
	socket.on(StreamServiceMsg.SPEAKING_STATE, (speaking: boolean) => {
		const room = roomService.getUserRoom(socket);
		const customId = userService.getCustomId(socket.id);
		if (room && customId) {
			socket
				.to(room)
				.emit(StreamServiceMsg.SPEAKING_STATE, { userID: customId, speaking });
		}
	});
	socket.on(PointerServiceMsg.POINTER, (pointer: Pointer) =>
		pointerService.updatePointer(socket, pointer),
	);

	// Renkei Workspace Events (Project Rooms + Multi-file + Debug + Git + Env + RBAC)
	socket.on(
		WorkspaceServiceMsg.JOIN_PROJECT,
		async ({
			projectId,
			token,
			displayName: requestedDisplayName,
		}: {
			projectId: string;
			token: string;
			displayName?: string;
		}) => {
			const payload = authService.verifyToken(token);
			if (!payload) {
				socket.emit(
					WorkspaceServiceMsg.PERMISSION_DENIED,
					"Authentication required to join workspace.",
				);
				return;
			}
			const role = rbacService.getMemberRole(projectId, payload.sub);
			if (!role) {
				socket.emit(
					WorkspaceServiceMsg.PERMISSION_DENIED,
					"You do not have access to this workspace.",
				);
				return;
			}
			const user = authService.getUserById(payload.sub);
			const displayName =
				requestedDisplayName?.trim() || user?.name || payload.username;
			const roomChannel = `project:${projectId}`;

			const customId = userService.connect(socket, displayName);
			await socket.join(roomChannel);
			socketAuthUser.set(socket.id, {
				userId: payload.sub,
				name: displayName,
				projectId,
			});

			socket.emit(WorkspaceServiceMsg.JOIN_PROJECT, {
				projectId,
				customId,
				role,
			});

			// Clear cached user list so every peer immediately receives newly joined displayName
			roomService.cleanupRoomCache(roomChannel);
			const roomUsers = roomService.getUsersInRoom(socket, io, roomChannel);
			io.to(roomChannel).emit(RoomServiceMsg.SYNC_USERS, roomUsers);
		},
	);

	socket.on(WorkspaceServiceMsg.FILE_TREE_UPDATED, (projectId: string) => {
		socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.FILE_TREE_UPDATED);
	});

	socket.on(
		WorkspaceServiceMsg.FILE_EDIT,
		({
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
			const auth = socketAuthUser.get(socket.id);
			if (!auth) return;
			const role = rbacService.getMemberRole(projectId, auth.userId);
			if (!rbacService.hasPermission(role, "edit")) {
				socket.emit(
					WorkspaceServiceMsg.PERMISSION_DENIED,
					"View-only or Executor role cannot edit files.",
				);
				return;
			}
			socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.FILE_EDIT, {
				fileId,
				op,
				userId: auth.userId,
			});
			if (content !== undefined) {
				try {
					projectService.updateFileContent(projectId, fileId, auth.userId, {
						content,
					});
				} catch {
					// Ignore transient edit errors
				}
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
			const customId = userService.getCustomId(socket.id);
			if (!customId) return;
			const auth = socketAuthUser.get(socket.id);
			const userName = auth?.name || userService.getUsername(socket.id) || "Member";
			socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.FILE_CURSOR, {
				customId,
				userName,
				fileId,
				cursor,
			});
		},
	);

	socket.on(
		WorkspaceServiceMsg.DEBUG_UPDATED,
		({
			projectId,
			action,
			filePath,
			line,
			expression,
			watchId,
			errorInfo,
		}) => {
			const auth = socketAuthUser.get(socket.id);
			if (!auth) return;
			let state = debugService.getDebugState(projectId);
			if (action === "toggleBreakpoint" && filePath && line !== undefined) {
				state = debugService.toggleBreakpoint(projectId, filePath, line);
			} else if (action === "addWatch" && expression) {
				state = debugService.addWatchExpression(projectId, expression);
			} else if (action === "removeWatch" && watchId) {
				state = debugService.removeWatchExpression(projectId, watchId);
			} else if (action === "setError") {
				state = debugService.setDebugError(
					projectId,
					(errorInfo as DebugErrorInfo | null) ?? null,
				);
			}
			io.to(`project:${projectId}`).emit(
				WorkspaceServiceMsg.DEBUG_UPDATED,
				state,
			);
		},
	);

	socket.on(WorkspaceServiceMsg.GIT_UPDATED, (projectId: string) => {
		socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.GIT_UPDATED);
	});

	socket.on(WorkspaceServiceMsg.ENV_UPDATED, (projectId: string) => {
		socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.ENV_UPDATED);
	});

	socket.on(
		WorkspaceServiceMsg.EXECUTION_ADDED,
		({ projectId, execution }: { projectId: string; execution: unknown }) => {
			socket
				.to(`project:${projectId}`)
				.emit(WorkspaceServiceMsg.EXECUTION_ADDED, execution);
		},
	);

	socket.on(WorkspaceServiceMsg.MEMBERS_UPDATED, (projectId: string) => {
		socket.to(`project:${projectId}`).emit(WorkspaceServiceMsg.MEMBERS_UPDATED);
	});

	socket.on("disconnecting", () => {
		socketAuthUser.delete(socket.id);
		roomService.leave(socket, io);
	});
});
