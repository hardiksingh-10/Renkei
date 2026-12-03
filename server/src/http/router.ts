import type { HttpRequest, HttpResponse, TemplatedApp } from "uWebSockets.js";
import { getCorsHeaders } from "../cors-config.js";
import type { ForgeProvider, Role } from "../db/types.js";
import * as aiService from "../service/ai-service.js";
import * as authService from "../service/auth-service.js";
import * as envService from "../service/env-service.js";
import * as executionService from "../service/execution-service.js";
import * as gitForgeService from "../service/git-forge-service.js";
import * as gitService from "../service/git-service.js";
import * as projectService from "../service/project-service.js";

function readJsonBody<T = Record<string, unknown>>(
	res: HttpResponse,
): Promise<T> {
	return new Promise((resolve, reject) => {
		let buffer = Buffer.alloc(0);
		res.onData((ab, isLast) => {
			const chunk = Buffer.from(ab);
			buffer = Buffer.concat([buffer, chunk]);
			if (isLast) {
				try {
					const text = buffer.toString("utf-8").trim();
					resolve((text ? JSON.parse(text) : {}) as T);
				} catch {
					reject(new Error("Invalid JSON request body."));
				}
			}
		});
		res.onAborted(() => {
			reject(new Error("Request aborted."));
		});
	});
}

function sendJson(
	res: HttpResponse,
	origin: string | undefined,
	status: number,
	data: unknown,
): void {
	const statusText =
		status === 200
			? "200 OK"
			: status === 201
				? "201 Created"
				: status === 400
					? "400 Bad Request"
					: status === 401
						? "401 Unauthorized"
						: status === 403
							? "403 Forbidden"
							: status === 404
								? "404 Not Found"
								: "500 Internal Server Error";

	res.cork(() => {
		res.writeStatus(statusText);
		const headers = getCorsHeaders(origin);
		for (const [k, v] of Object.entries(headers)) {
			res.writeHeader(k, v);
		}
		res.writeHeader("Content-Type", "application/json");
		res.end(JSON.stringify(data));
	});
}

function getAuthUserId(req: HttpRequest): string | null {
	const authHeader = req.getHeader("authorization");
	if (!authHeader?.startsWith("Bearer ")) {
		return null;
	}
	const token = authHeader.slice(7).trim();
	const payload = authService.verifyToken(token);
	return payload?.sub ?? null;
}

function handleError(
	res: HttpResponse,
	origin: string | undefined,
	err: unknown,
) {
	const message = err instanceof Error ? err.message : "Internal server error";
	const status = message.startsWith("Forbidden")
		? 403
		: message.includes("not found") || message.includes("Not found")
			? 404
			: message.includes("Unauthorized") || message.includes("Invalid credentials")
				? 401
				: 400;
	sendJson(res, origin, status, { error: message });
}

export function registerHttpRoutes(app: TemplatedApp): void {
	// CORS Preflight
	app.options("/*", (res, req) => {
		const origin = req.getHeader("origin");
		res.cork(() => {
			res.writeStatus("204 No Content");
			const headers = getCorsHeaders(origin);
			for (const [k, v] of Object.entries(headers)) {
				res.writeHeader(k, v);
			}
			res.end();
		});
	});

	// Auth routes
	app.post("/api/auth/register", (res, req) => {
		const origin = req.getHeader("origin");
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name: string;
					email: string;
					username?: string;
					password: string;
				}>(res);
				if (aborted) return;
				const result = authService.registerUser(body);
				sendJson(res, origin, 201, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/auth/login", (res, req) => {
		const origin = req.getHeader("origin");
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					emailOrUsername: string;
					password: string;
				}>(res);
				if (aborted) return;
				const result = authService.loginUser(body);
				sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/auth/demo", (res, req) => {
		const origin = req.getHeader("origin");
		try {
			const result = authService.demoLogin();
			sendJson(res, origin, 200, result);
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.get("/api/auth/me", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		const user = authService.getUserById(userId);
		if (!user) {
			sendJson(res, origin, 401, { error: "User not found" });
			return;
		}
		sendJson(res, origin, 200, { user: authService.toPublicUser(user) });
	});

	app.patch("/api/auth/profile", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name?: string;
					avatar?: string;
					preferences?: Record<string, unknown>;
				}>(res);
				if (aborted) return;
				const user = authService.updateProfile(userId, body);
				sendJson(res, origin, 200, { user });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// Projects collection
	app.get("/api/projects", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const projects = projectService.listUserProjects(userId);
			sendJson(res, origin, 200, { projects });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.post("/api/projects", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name: string;
					description?: string;
					defaultLanguage?: string;
				}>(res);
				if (aborted) return;
				const project = projectService.createProject(userId, body);
				sendJson(res, origin, 201, { project });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// Project detail & mutations
	app.get("/api/projects/:id", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const details = projectService.getProjectDetails(projectId, userId);
			sendJson(res, origin, 200, details);
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.patch("/api/projects/:id", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name?: string;
					description?: string;
					defaultLanguage?: string;
				}>(res);
				if (aborted) return;
				const project = projectService.updateProject(projectId, userId, body);
				sendJson(res, origin, 200, { project });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/duplicate", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const project = projectService.duplicateProject(projectId, userId);
			sendJson(res, origin, 201, { project });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.del("/api/projects/:id", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			projectService.deleteProject(projectId, userId);
			sendJson(res, origin, 200, { ok: true });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	// Files & folders
	app.post("/api/projects/:id/files", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name: string;
					type: "file" | "folder";
					parentId: string | null;
					content?: string;
					language?: string;
				}>(res);
				if (aborted) return;
				const file = projectService.createFileOrFolder(projectId, userId, body);
				sendJson(res, origin, 201, { file });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.patch("/api/projects/:id/files/:fileId", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const fileId = req.getParameter(1) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					content?: string;
					language?: string;
				}>(res);
				if (aborted) return;
				const file = projectService.updateFileContent(
					projectId,
					fileId,
					userId,
					body,
				);
				sendJson(res, origin, 200, { file });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/files/:fileId/rename", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const fileId = req.getParameter(1) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ name: string }>(res);
				if (aborted) return;
				const files = projectService.renameFileOrFolder(
					projectId,
					fileId,
					userId,
					body.name,
				);
				sendJson(res, origin, 200, { files });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/files/:fileId/move", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const fileId = req.getParameter(1) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ parentId: string | null }>(res);
				if (aborted) return;
				const files = projectService.moveFileOrFolder(
					projectId,
					fileId,
					userId,
					body.parentId ?? null,
				);
				sendJson(res, origin, 200, { files });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.del("/api/projects/:id/files/:fileId", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const fileId = req.getParameter(1) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const files = projectService.deleteFileOrFolder(
				projectId,
				fileId,
				userId,
			);
			sendJson(res, origin, 200, { files });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	// Direct instant execution endpoint for Sanctum / Room IDE (all 14 languages)
	app.post("/api/execute", (res, req) => {
		const origin = req.getHeader("origin");
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					language: string;
					code: string;
					stdin?: string;
					args?: string[];
				}>(res);
				if (aborted) return;
				const result = await executionService.runCodeDirectly({
					language: body.language || "javascript",
					code: body.code || "",
					stdin: body.stdin,
					args: body.args,
				});
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// Execution & history
	app.post("/api/projects/:id/execute", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		const user = authService.getUserById(userId);
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					fileId?: string | null;
					filePath?: string;
					language: string;
					code: string;
					stdin?: string;
					args?: string[];
					triggeredBy?: string;
					docVersion?: number;
				}>(res);
				if (aborted) return;
				const execution = await executionService.executeProjectCode({
					projectId,
					userId,
					userName: body.triggeredBy?.trim() || user?.name || "Developer",
					...body,
				});
				if (!aborted) sendJson(res, origin, 200, { execution });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.get("/api/projects/:id/executions", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const executions = executionService.listExecutions(projectId, userId);
			sendJson(res, origin, 200, { executions });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	// Collaboration & Invites
	app.post("/api/projects/:id/invites", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					emailOrUsername?: string;
					role?: Role;
				}>(res);
				if (aborted) return;
				const result = projectService.inviteCollaborator(
					projectId,
					userId,
					body,
				);
				sendJson(res, origin, 201, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.get("/api/invites/:token", (res, req) => {
		const origin = req.getHeader("origin");
		const token = req.getParameter(0) || "";
		try {
			const preview = projectService.getInvitePreview(token);
			sendJson(res, origin, 200, preview);
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.post("/api/invites/:token/accept", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const token = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const result = projectService.acceptInvite(token, userId);
			sendJson(res, origin, 200, result);
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.patch("/api/projects/:id/members/:userId", (res, req) => {
		const origin = req.getHeader("origin");
		const actorUserId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const targetUserId = req.getParameter(1) || "";
		if (!actorUserId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ role: Role }>(res);
				if (aborted) return;
				const member = projectService.updateMemberRole(
					projectId,
					actorUserId,
					targetUserId,
					body.role,
				);
				sendJson(res, origin, 200, { member });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.del("/api/projects/:id/members/:userId", (res, req) => {
		const origin = req.getHeader("origin");
		const actorUserId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const targetUserId = req.getParameter(1) || "";
		if (!actorUserId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			projectService.removeMember(projectId, actorUserId, targetUserId);
			sendJson(res, origin, 200, { ok: true });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.del("/api/projects/:id/invites/:inviteId", (res, req) => {
		const origin = req.getHeader("origin");
		const actorUserId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const inviteId = req.getParameter(1) || "";
		if (!actorUserId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			projectService.revokeInvite(projectId, actorUserId, inviteId);
			sendJson(res, origin, 200, { ok: true });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	// Git Version Control
	app.get("/api/projects/:id/git", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const git = gitService.getGitStatus(projectId, userId);
			sendJson(res, origin, 200, { git });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.post("/api/projects/:id/git/init", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const git = gitService.initGit(projectId, userId);
			sendJson(res, origin, 200, { git });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.post("/api/projects/:id/git/stage", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ paths: string[] }>(res);
				if (aborted) return;
				const git = gitService.stageFiles(projectId, userId, body.paths || []);
				sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/unstage", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ paths: string[] }>(res);
				if (aborted) return;
				const git = gitService.unstageFiles(
					projectId,
					userId,
					body.paths || [],
				);
				sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/commit", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ message: string }>(res);
				if (aborted) return;
				const git = gitService.commitChanges(projectId, userId, body.message);
				sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/branch", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ name: string }>(res);
				if (aborted) return;
				const git = gitService.createBranch(projectId, userId, body.name);
				sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/checkout", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ name: string }>(res);
				if (aborted) return;
				const git = gitService.switchBranch(projectId, userId, body.name);
				sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.get("/api/projects/:id/git/diff", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		const query = new URLSearchParams(req.getQuery());
		const filePath = query.get("path") || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const diff = gitService.getFileDiff(projectId, userId, filePath);
			sendJson(res, origin, 200, { diff });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.post("/api/projects/:id/git/discard", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{ path: string }>(res);
				if (aborted) return;
				const result = gitService.discardFileChanges(projectId, userId, body.path);
				sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// Git Forge Auth & Remote Sync (GitHub / GitLab / Gitea)
	app.get("/api/forge/auth", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const query = new URLSearchParams(req.getQuery());
		const provider = (query.get("provider") || "github") as ForgeProvider;
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const auth = await gitForgeService.getForgeAuthStatus(userId, provider);
				if (!aborted) sendJson(res, origin, 200, { auth });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/forge/auth", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					token: string;
					provider?: ForgeProvider;
					apiBaseUrl?: string;
				}>(res);
				if (aborted) return;
				const auth = await gitForgeService.connectForgeToken({
					userId,
					token: body.token,
					...(body.provider ? { provider: body.provider } : {}),
					...(body.apiBaseUrl ? { apiBaseUrl: body.apiBaseUrl } : {}),
				});
				if (!aborted) sendJson(res, origin, 200, { auth });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.del("/api/forge/auth", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const query = new URLSearchParams(req.getQuery());
		const provider = (query.get("provider") || "github") as ForgeProvider;
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		const auth = gitForgeService.disconnectForgeToken(userId, provider);
		sendJson(res, origin, 200, { auth });
	});

	app.get("/api/forge/repos", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const query = new URLSearchParams(req.getQuery());
		const q = query.get("q") || "";
		const provider = (query.get("provider") || "github") as ForgeProvider;
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const repositories = await gitForgeService.listForgeRepos(userId, q, provider);
				if (!aborted) sendJson(res, origin, 200, { repositories });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/forge/repos", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					name: string;
					description?: string;
					isPrivate?: boolean;
					provider?: ForgeProvider;
				}>(res);
				if (aborted) return;
				const repository = await gitForgeService.createForgeRepository({
					userId,
					name: body.name,
					...(body.description ? { description: body.description } : {}),
					...(body.isPrivate !== undefined ? { isPrivate: body.isPrivate } : {}),
					...(body.provider ? { provider: body.provider } : {}),
				});
				if (!aborted) sendJson(res, origin, 201, { repository });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.get("/api/forge/branches", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const query = new URLSearchParams(req.getQuery());
		const repo = query.get("repo") || "";
		const providerParam = query.get("provider") as ForgeProvider | null;
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const result = await gitForgeService.listForgeBranches(
					userId,
					repo,
					providerParam || undefined,
				);
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/connect", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					repoInput: string;
					branch?: string;
					providerHint?: ForgeProvider;
				}>(res);
				if (aborted) return;
				const git = await gitService.connectRemote({
					projectId,
					userId,
					repoInput: body.repoInput,
					...(body.branch ? { branch: body.branch } : {}),
					...(body.providerHint ? { providerHint: body.providerHint } : {}),
				});
				if (!aborted) sendJson(res, origin, 200, { git });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/import", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					repoInput: string;
					branch?: string;
					providerHint?: ForgeProvider;
				}>(res);
				if (aborted) return;
				const result = await gitService.importFromForge({
					projectId,
					userId,
					repoInput: body.repoInput,
					...(body.branch ? { branch: body.branch } : {}),
					...(body.providerHint ? { providerHint: body.providerHint } : {}),
				});
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/fetch", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const result = await gitService.fetchFromForge(projectId, userId);
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/pull", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const result = await gitService.pullFromForge(projectId, userId);
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/push", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					commitMessage?: string;
					branch?: string;
					repoInput?: string;
					createRepoName?: string;
					isPrivate?: boolean;
					description?: string;
					providerHint?: ForgeProvider;
				}>(res);
				if (aborted) return;
				const result = await gitService.pushToForge({
					projectId,
					userId,
					...(body.commitMessage ? { commitMessage: body.commitMessage } : {}),
					...(body.branch ? { branch: body.branch } : {}),
					...(body.repoInput ? { repoInput: body.repoInput } : {}),
					...(body.createRepoName ? { createRepoName: body.createRepoName } : {}),
					...(body.isPrivate !== undefined ? { isPrivate: body.isPrivate } : {}),
					...(body.description ? { description: body.description } : {}),
					...(body.providerHint ? { providerHint: body.providerHint } : {}),
				});
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.get("/api/projects/:id/git/prs", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const pullRequests = await gitService.listPullRequests(projectId, userId);
				if (!aborted) sendJson(res, origin, 200, { pullRequests });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/projects/:id/git/prs", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					title: string;
					body?: string;
					head?: string;
					base?: string;
				}>(res);
				if (aborted) return;
				const pullRequest = await gitService.createPullRequest({
					projectId,
					userId,
					title: body.title,
					...(body.body ? { body: body.body } : {}),
					...(body.head ? { head: body.head } : {}),
					...(body.base ? { base: body.base } : {}),
				});
				if (!aborted) sendJson(res, origin, 201, { pullRequest });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// Shared Environment
	app.get("/api/projects/:id/env", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		try {
			const env = envService.getProjectEnv(projectId, userId);
			sendJson(res, origin, 200, { env });
		} catch (err) {
			handleError(res, origin, err);
		}
	});

	app.put("/api/projects/:id/env", (res, req) => {
		const origin = req.getHeader("origin");
		const userId = getAuthUserId(req);
		const projectId = req.getParameter(0) || "";
		if (!userId) {
			sendJson(res, origin, 401, { error: "Unauthorized" });
			return;
		}
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<Record<string, unknown>>(res);
				if (aborted) return;
				const env = envService.updateProjectEnv(projectId, userId, body);
				sendJson(res, origin, 200, { env });
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	// AI Coding Assistant (Athena AI) & Inline Suggester (Oracle)
	app.post("/api/ai/assist", (res, req) => {
		const origin = req.getHeader("origin");
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					prompt: string;
					code: string;
					language: string;
					filePath?: string;
					selection?: string;
					terminalOutput?: string;
					history?: Array<{ role: "user" | "assistant"; text: string }>;
					mode?: "explain" | "fix" | "generate" | "chat";
				}>(res);
				if (aborted) return;
				const result = await aiService.askAiAssistant(body);
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});

	app.post("/api/ai/suggestions", (res, req) => {
		const origin = req.getHeader("origin");
		let aborted = false;
		res.onAborted(() => {
			aborted = true;
		});
		void (async () => {
			try {
				const body = await readJsonBody<{
					code: string;
					language: string;
					filePath?: string;
					lineContent?: string;
					cursorLine?: number;
					cursorColumn?: number;
					selection?: string;
				}>(res);
				if (aborted) return;
				const result = await aiService.generateOracleSuggestions(body);
				if (!aborted) sendJson(res, origin, 200, result);
			} catch (err) {
				if (!aborted) handleError(res, origin, err);
			}
		})();
	});
}
