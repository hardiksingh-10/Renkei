import crypto from "node:crypto";
import { store } from "../db/store.js";
import type {
	FileNode,
	ProjectInvite,
	ProjectMember,
	ProjectRecord,
	Role,
} from "../db/types.js";
import { generateRoomID } from "../utils/generate-room-id.js";
import { toPublicUser } from "./auth-service.js";
import { getMemberRole, requirePermission } from "./rbac-service.js";

const LANG_EXTENSIONS: Record<string, { ext: string; starter: string }> = {
	javascript: {
		ext: "js",
		starter: `// Renkei JavaScript Workspace\nconsole.log("Hello from Renkei!");\n`,
	},
	typescript: {
		ext: "ts",
		starter: `// Renkei TypeScript Workspace\nconst greeting: string = "Hello from Renkei!";\nconsole.log(greeting);\n`,
	},
	python: {
		ext: "py",
		starter: `# Renkei Python Workspace\nprint("Hello from Renkei!")\n`,
	},
	cpp: {
		ext: "cpp",
		starter: `#include <iostream>\nint main() {\n  std::cout << "Hello from Renkei!" << std::endl;\n  return 0;\n}\n`,
	},
	c: {
		ext: "c",
		starter: `#include <stdio.h>\nint main() {\n  printf("Hello from Renkei!\\n");\n  return 0;\n}\n`,
	},
	java: {
		ext: "java",
		starter: `public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello from Renkei!");\n  }\n}\n`,
	},
	go: {
		ext: "go",
		starter: `package main\nimport "fmt"\nfunc main() {\n  fmt.Println("Hello from Renkei!")\n}\n`,
	},
	html: {
		ext: "html",
		starter: `<!DOCTYPE html>\n<html>\n<body>\n  <h1>Hello from Renkei!</h1>\n</body>\n</html>\n`,
	},
};

export function inferLanguageFromFilename(filename: string): string {
	const ext = filename.split(".").pop()?.toLowerCase() ?? "";
	const map: Record<string, string> = {
		js: "javascript",
		jsx: "javascript",
		mjs: "javascript",
		ts: "typescript",
		tsx: "typescript",
		py: "python",
		c: "c",
		h: "c",
		cpp: "cpp",
		cc: "cpp",
		hpp: "cpp",
		java: "java",
		go: "go",
		rs: "rust",
		html: "html",
		htm: "html",
		css: "css",
		scss: "scss",
		json: "json",
		md: "markdown",
		sql: "sql",
		sh: "shell",
		yaml: "yaml",
		yml: "yaml",
	};
	return map[ext] || "plaintext";
}

function buildPath(projectId: string, parentId: string | null, name: string): string {
	if (!parentId) {
		return name;
	}
	const parent = store.data.files.find(
		(f) => f.projectId === projectId && f.id === parentId,
	);
	return parent ? `${parent.path}/${name}` : name;
}

function updateDescendantPaths(projectId: string, folderId: string, oldPrefix: string, newPrefix: string): void {
	for (const file of store.data.files) {
		if (file.projectId === projectId && file.id !== folderId && file.path.startsWith(`${oldPrefix}/`)) {
			file.path = `${newPrefix}${file.path.slice(oldPrefix.length)}`;
		}
	}
}

export function listUserProjects(userId: string) {
	const memberProjectIds = new Set(
		store.data.memberships
			.filter((m) => m.userId === userId)
			.map((m) => m.projectId),
	);

	return store.data.projects
		.filter((p) => p.ownerId === userId || memberProjectIds.has(p.id))
		.map((p) => {
			const role = getMemberRole(p.id, userId) ?? "VIEWER";
			const memberCount = store.data.memberships.filter(
				(m) => m.projectId === p.id,
			).length;
			const fileCount = store.data.files.filter(
				(f) => f.projectId === p.id && f.type === "file",
			).length;
			return {
				...p,
				role,
				memberCount: Math.max(memberCount, 1),
				fileCount,
			};
		})
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getProjectDetails(projectId: string, userId: string) {
	const role = requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const files = store.data.files
		.filter((f) => f.projectId === projectId)
		.sort((a, b) => {
			if (a.type !== b.type) {
				return a.type === "folder" ? -1 : 1;
			}
			return a.path.localeCompare(b.path);
		});

	const members = store.data.memberships
		.filter((m) => m.projectId === projectId)
		.map((m) => {
			const u = store.data.users.find((usr) => usr.id === m.userId);
			return {
				...m,
				user: u ? toPublicUser(u) : null,
			};
		});

	const invites =
		role === "OWNER"
			? store.data.invites.filter((i) => i.projectId === projectId)
			: [];

	const executions = store.data.executions
		.filter((e) => e.projectId === projectId)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
		.slice(0, 50);

	const debugState = store.data.debugStates[projectId] ?? {
		breakpoints: {},
		watchExpressions: [],
		activeError: null,
	};

	// Mask secret env vars for non-owners
	const sanitizedEnv = {
		...project.env,
		variables: project.env.variables.map((v) => ({
			...v,
			value: v.isSecret && role !== "OWNER" ? "••••••••" : v.value,
		})),
	};

	return {
		project: { ...project, env: sanitizedEnv },
		role,
		files,
		members,
		invites,
		executions,
		debugState,
	};
}

export function getProjectByRoomId(roomId: string): ProjectRecord | undefined {
	return store.data.projects.find(
		(p) => p.roomId.toUpperCase() === roomId.toUpperCase(),
	);
}

export function createProject(
	userId: string,
	input: { name: string; description?: string; defaultLanguage?: string },
) {
	const name = input.name.trim();
	if (!name) {
		throw new Error("Project name is required.");
	}
	const defaultLanguage = input.defaultLanguage || "typescript";
	const now = new Date().toISOString();
	const projectId = `proj-${crypto.randomUUID().slice(0, 8)}`;

	let roomId = generateRoomID();
	while (store.data.projects.some((p) => p.roomId === roomId)) {
		roomId = generateRoomID();
	}

	const template = LANG_EXTENSIONS[defaultLanguage] ?? {
		ext: "txt",
		starter: `// ${name}\n`,
	};
	const entryFileName = `main.${template.ext}`;

	const owner = store.data.users.find((u) => u.id === userId);

	const project: ProjectRecord = {
		id: projectId,
		name,
		description: input.description?.trim() || "Collaborative Renkei workspace",
		ownerId: userId,
		roomId,
		defaultLanguage,
		createdAt: now,
		updatedAt: now,
		env: {
			runtimeVersions: {
				node: "20.x",
				python: "3.12",
				typescript: "5.7",
				go: "1.22",
			},
			variables: [
				{
					id: `env-${crypto.randomUUID().slice(0, 6)}`,
					key: "APP_ENV",
					value: "development",
					isSecret: false,
				},
			],
			packageManager: "npm",
			dependencies: {},
		},
		git: {
			initialized: true,
			branch: "main",
			branches: ["main"],
			stagedFiles: [],
			githubRepo: null,
			commits: [
				{
					hash: crypto.randomBytes(4).toString("hex").slice(0, 7),
					message: `chore: create ${name}`,
					authorName: owner?.name || "Developer",
					authorEmail: owner?.email || "dev@renkei.dev",
					timestamp: now,
					branch: "main",
					files: [
						{
							path: entryFileName,
							status: "added",
							content: template.starter,
							prevContent: "",
						},
					],
				},
			],
		},
	};

	const mainFile: FileNode = {
		id: `file-${crypto.randomUUID().slice(0, 8)}`,
		projectId,
		path: entryFileName,
		name: entryFileName,
		type: "file",
		parentId: null,
		content: template.starter,
		language: defaultLanguage,
		updatedAt: now,
		updatedBy: userId,
	};

	const readmeFile: FileNode = {
		id: `file-${crypto.randomUUID().slice(0, 8)}`,
		projectId,
		path: "README.md",
		name: "README.md",
		type: "file",
		parentId: null,
		content: `# ${name}\n\n${project.description}\n`,
		language: "markdown",
		updatedAt: now,
		updatedBy: userId,
	};

	const membership: ProjectMember = {
		id: `mem-${crypto.randomUUID().slice(0, 8)}`,
		projectId,
		userId,
		role: "OWNER",
		invitedBy: userId,
		createdAt: now,
	};

	store.data.projects.push(project);
	store.data.files.push(mainFile, readmeFile);
	store.data.memberships.push(membership);
	store.data.debugStates[projectId] = {
		breakpoints: {},
		watchExpressions: [],
		activeError: null,
	};
	store.save();

	return { ...project, role: "OWNER" as Role, memberCount: 1, fileCount: 2 };
}

export function updateProject(
	projectId: string,
	userId: string,
	updates: { name?: string; description?: string; defaultLanguage?: string },
) {
	requirePermission(projectId, userId, "manageProject");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	if (updates.name?.trim()) {
		project.name = updates.name.trim();
	}
	if (updates.description !== undefined) {
		project.description = updates.description.trim();
	}
	if (updates.defaultLanguage) {
		project.defaultLanguage = updates.defaultLanguage;
	}
	project.updatedAt = new Date().toISOString();
	store.save();
	return project;
}

export function duplicateProject(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	const source = store.data.projects.find((p) => p.id === projectId);
	if (!source) {
		throw new Error("Project not found.");
	}

	const now = new Date().toISOString();
	const newProjectId = `proj-${crypto.randomUUID().slice(0, 8)}`;
	let roomId = generateRoomID();
	while (store.data.projects.some((p) => p.roomId === roomId)) {
		roomId = generateRoomID();
	}

	const cloned: ProjectRecord = {
		...structuredClone(source),
		id: newProjectId,
		name: `${source.name} (Copy)`,
		ownerId: userId,
		roomId,
		createdAt: now,
		updatedAt: now,
	};

	const sourceFiles = store.data.files.filter((f) => f.projectId === projectId);
	const idMap = new Map<string, string>();
	for (const f of sourceFiles) {
		idMap.set(f.id, `file-${crypto.randomUUID().slice(0, 8)}`);
	}
	for (const f of sourceFiles) {
		const newId = idMap.get(f.id) as string;
		store.data.files.push({
			...f,
			id: newId,
			projectId: newProjectId,
			parentId: f.parentId ? (idMap.get(f.parentId) ?? null) : null,
			updatedAt: now,
			updatedBy: userId,
		});
	}

	store.data.projects.push(cloned);
	store.data.memberships.push({
		id: `mem-${crypto.randomUUID().slice(0, 8)}`,
		projectId: newProjectId,
		userId,
		role: "OWNER",
		invitedBy: userId,
		createdAt: now,
	});
	store.data.debugStates[newProjectId] = {
		breakpoints: {},
		watchExpressions: [],
		activeError: null,
	};
	store.save();

	return cloned;
}

export function deleteProject(projectId: string, userId: string) {
	requirePermission(projectId, userId, "manageProject");
	store.data.projects = store.data.projects.filter((p) => p.id !== projectId);
	store.data.files = store.data.files.filter((f) => f.projectId !== projectId);
	store.data.memberships = store.data.memberships.filter(
		(m) => m.projectId !== projectId,
	);
	store.data.invites = store.data.invites.filter(
		(i) => i.projectId !== projectId,
	);
	store.data.executions = store.data.executions.filter(
		(e) => e.projectId !== projectId,
	);
	delete store.data.debugStates[projectId];
	store.save();
}

export function createFileOrFolder(
	projectId: string,
	userId: string,
	input: {
		name: string;
		type: "file" | "folder";
		parentId: string | null;
		content?: string;
		language?: string;
	},
): FileNode {
	requirePermission(projectId, userId, "edit");
	const name = input.name.trim();
	if (!name || name.includes("/") || name.includes("\\")) {
		throw new Error("Invalid file or folder name.");
	}

	const filePath = buildPath(projectId, input.parentId, name);
	const duplicate = store.data.files.find(
		(f) => f.projectId === projectId && f.path === filePath,
	);
	if (duplicate) {
		throw new Error(`'${filePath}' already exists.`);
	}

	const now = new Date().toISOString();
	const node: FileNode = {
		id: `${input.type === "folder" ? "folder" : "file"}-${crypto.randomUUID().slice(0, 8)}`,
		projectId,
		path: filePath,
		name,
		type: input.type,
		parentId: input.parentId,
		content: input.type === "file" ? (input.content ?? "") : "",
		language:
			input.type === "file"
				? input.language || inferLanguageFromFilename(name)
				: "plaintext",
		updatedAt: now,
		updatedBy: userId,
	};

	store.data.files.push(node);
	const project = store.data.projects.find((p) => p.id === projectId);
	if (project) {
		project.updatedAt = now;
	}
	store.save();
	return node;
}

export function updateFileContent(
	projectId: string,
	fileId: string,
	userId: string,
	updates: { content?: string; language?: string },
): FileNode {
	requirePermission(projectId, userId, "edit");
	const file = store.data.files.find(
		(f) => f.projectId === projectId && f.id === fileId,
	);
	if (!file || file.type !== "file") {
		throw new Error("File not found.");
	}
	if (updates.content !== undefined) {
		file.content = updates.content;
	}
	if (updates.language !== undefined) {
		file.language = updates.language;
	}
	file.updatedAt = new Date().toISOString();
	file.updatedBy = userId;
	const project = store.data.projects.find((p) => p.id === projectId);
	if (project) {
		project.updatedAt = file.updatedAt;
	}
	store.save();
	return file;
}

export function renameFileOrFolder(
	projectId: string,
	fileId: string,
	userId: string,
	newName: string,
): FileNode[] {
	requirePermission(projectId, userId, "edit");
	const cleanName = newName.trim();
	if (!cleanName || cleanName.includes("/") || cleanName.includes("\\")) {
		throw new Error("Invalid name.");
	}
	const node = store.data.files.find(
		(f) => f.projectId === projectId && f.id === fileId,
	);
	if (!node) {
		throw new Error("Item not found.");
	}

	const oldPath = node.path;
	const newPath = buildPath(projectId, node.parentId, cleanName);
	if (
		store.data.files.some(
			(f) =>
				f.projectId === projectId && f.id !== fileId && f.path === newPath,
		)
	) {
		throw new Error(`'${newPath}' already exists.`);
	}

	node.name = cleanName;
	node.path = newPath;
	if (node.type === "file") {
		node.language = inferLanguageFromFilename(cleanName);
	} else {
		updateDescendantPaths(projectId, node.id, oldPath, newPath);
	}
	node.updatedAt = new Date().toISOString();
	node.updatedBy = userId;
	store.save();
	return store.data.files.filter((f) => f.projectId === projectId);
}

export function moveFileOrFolder(
	projectId: string,
	fileId: string,
	userId: string,
	newParentId: string | null,
): FileNode[] {
	requirePermission(projectId, userId, "edit");
	const node = store.data.files.find(
		(f) => f.projectId === projectId && f.id === fileId,
	);
	if (!node) {
		throw new Error("Item not found.");
	}
	if (newParentId === fileId) {
		throw new Error("Cannot move a folder into itself.");
	}
	if (newParentId) {
		const targetParent = store.data.files.find(
			(f) =>
				f.projectId === projectId &&
				f.id === newParentId &&
				f.type === "folder",
		);
		if (!targetParent) {
			throw new Error("Destination folder not found.");
		}
		if (
			node.type === "folder" &&
			targetParent.path.startsWith(`${node.path}/`)
		) {
			throw new Error("Cannot move a folder into its own descendant.");
		}
	}

	const oldPath = node.path;
	const newPath = buildPath(projectId, newParentId, node.name);
	if (
		store.data.files.some(
			(f) =>
				f.projectId === projectId && f.id !== fileId && f.path === newPath,
		)
	) {
		throw new Error(`'${newPath}' already exists in destination.`);
	}

	node.parentId = newParentId;
	node.path = newPath;
	if (node.type === "folder") {
		updateDescendantPaths(projectId, node.id, oldPath, newPath);
	}
	node.updatedAt = new Date().toISOString();
	node.updatedBy = userId;
	store.save();
	return store.data.files.filter((f) => f.projectId === projectId);
}

export function deleteFileOrFolder(
	projectId: string,
	fileId: string,
	userId: string,
): FileNode[] {
	requirePermission(projectId, userId, "edit");
	const node = store.data.files.find(
		(f) => f.projectId === projectId && f.id === fileId,
	);
	if (!node) {
		throw new Error("Item not found.");
	}

	if (node.type === "folder") {
		store.data.files = store.data.files.filter(
			(f) =>
				!(
					f.projectId === projectId &&
					(f.id === fileId || f.path.startsWith(`${node.path}/`))
				),
		);
	} else {
		store.data.files = store.data.files.filter(
			(f) => !(f.projectId === projectId && f.id === fileId),
		);
	}
	store.save();
	return store.data.files.filter((f) => f.projectId === projectId);
}

export function deriveInvitedDisplayName(raw?: string | null): string | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed) return null;
	if (trimmed.includes("@")) {
		const prefix = trimmed.split("@")[0]?.replace(/[._-]+/g, " ").trim();
		return prefix
			? prefix.replace(/\b\w/g, (ch) => ch.toUpperCase())
			: trimmed;
	}
	return trimmed.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getInvitePreview(token: string) {
	const invite = store.data.invites.find((i) => i.token === token);
	if (!invite || invite.status === "revoked") {
		throw new Error("Invite link is invalid or has been revoked.");
	}
	const project = store.data.projects.find((p) => p.id === invite.projectId);
	if (!project) {
		throw new Error("Project no longer exists.");
	}
	return {
		projectId: project.id,
		projectName: project.name,
		role: invite.role,
		invitedName: deriveInvitedDisplayName(invite.email),
	};
}

export function inviteCollaborator(
	projectId: string,
	actorUserId: string,
	input: { emailOrUsername?: string; role?: Role },
): { invite: ProjectInvite; directAdded: boolean; invitedName: string | null } {
	requirePermission(projectId, actorUserId, "manageMembers");
	const role: Role = input.role || "EDITOR";
	const rawIdentifier = input.emailOrUsername?.trim() || null;
	const identifier = rawIdentifier?.toLowerCase() || null;
	const invitedName = deriveInvitedDisplayName(rawIdentifier);

	if (identifier) {
		const targetUser = store.data.users.find(
			(u) =>
				u.email.toLowerCase() === identifier ||
				u.username.toLowerCase() === identifier ||
				u.name.toLowerCase() === identifier,
		);
		if (targetUser) {
			const existingMember = store.data.memberships.find(
				(m) => m.projectId === projectId && m.userId === targetUser.id,
			);
			if (existingMember) {
				existingMember.role = role;
			} else {
				store.data.memberships.push({
					id: `mem-${crypto.randomUUID().slice(0, 8)}`,
					projectId,
					userId: targetUser.id,
					role,
					invitedBy: actorUserId,
					createdAt: new Date().toISOString(),
				});
			}
			const invite: ProjectInvite = {
				id: `inv-${crypto.randomUUID().slice(0, 8)}`,
				projectId,
				token: crypto.randomBytes(12).toString("hex"),
				email: targetUser.name || targetUser.email,
				role,
				createdBy: actorUserId,
				status: "accepted",
				createdAt: new Date().toISOString(),
			};
			store.data.invites.push(invite);
			store.save();
			return { invite, directAdded: true, invitedName: targetUser.name };
		}
	}

	const invite: ProjectInvite = {
		id: `inv-${crypto.randomUUID().slice(0, 8)}`,
		projectId,
		token: crypto.randomBytes(12).toString("hex"),
		email: rawIdentifier,
		role,
		createdBy: actorUserId,
		status: "pending",
		createdAt: new Date().toISOString(),
	};
	store.data.invites.push(invite);
	store.save();
	return { invite, directAdded: false, invitedName };
}

export function acceptInvite(token: string, userId: string) {
	const invite = store.data.invites.find((i) => i.token === token);
	if (!invite || invite.status === "revoked") {
		throw new Error("Invite link is invalid or has been revoked.");
	}
	const project = store.data.projects.find((p) => p.id === invite.projectId);
	if (!project) {
		throw new Error("Project no longer exists.");
	}

	const existing = store.data.memberships.find(
		(m) => m.projectId === invite.projectId && m.userId === userId,
	);
	if (!existing && project.ownerId !== userId) {
		store.data.memberships.push({
			id: `mem-${crypto.randomUUID().slice(0, 8)}`,
			projectId: invite.projectId,
			userId,
			role: invite.role,
			invitedBy: invite.createdBy,
			createdAt: new Date().toISOString(),
		});
	}
	invite.status = "accepted";
	store.save();
	return {
		project,
		invitedName: deriveInvitedDisplayName(invite.email),
	};
}

export function updateMemberRole(
	projectId: string,
	actorUserId: string,
	targetUserId: string,
	role: Role,
) {
	requirePermission(projectId, actorUserId, "manageMembers");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (project?.ownerId === targetUserId) {
		throw new Error("Cannot change the project owner's role.");
	}
	const membership = store.data.memberships.find(
		(m) => m.projectId === projectId && m.userId === targetUserId,
	);
	if (!membership) {
		throw new Error("Member not found.");
	}
	membership.role = role;
	store.save();
	return membership;
}

export function removeMember(
	projectId: string,
	actorUserId: string,
	targetUserId: string,
) {
	requirePermission(projectId, actorUserId, "manageMembers");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (project?.ownerId === targetUserId) {
		throw new Error("Cannot remove the project owner.");
	}
	store.data.memberships = store.data.memberships.filter(
		(m) => !(m.projectId === projectId && m.userId === targetUserId),
	);
	store.save();
}

export function revokeInvite(
	projectId: string,
	actorUserId: string,
	inviteId: string,
) {
	requirePermission(projectId, actorUserId, "manageMembers");
	const invite = store.data.invites.find(
		(i) => i.projectId === projectId && i.id === inviteId,
	);
	if (invite) {
		invite.status = "revoked";
		store.save();
	}
}
