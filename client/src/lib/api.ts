import { BASE_SERVER_URL } from "./constants";

export type Role = "OWNER" | "EDITOR" | "EXECUTOR" | "VIEWER";

export interface UserPreferences {
	theme: string;
	fontSize: number;
	tabSize: number;
	keybindings: "standard" | "vim";
}

export interface PublicUser {
	id: string;
	name: string;
	email: string;
	username: string;
	avatar: string;
	preferences: UserPreferences;
	createdAt: string;
}

export interface ProjectEnvVar {
	id: string;
	key: string;
	value: string;
	isSecret: boolean;
}

export interface ProjectEnv {
	runtimeVersions: Record<string, string>;
	variables: ProjectEnvVar[];
	packageManager: string;
	dependencies: Record<string, string>;
}

export interface GitFileSnapshot {
	path: string;
	status: "added" | "modified" | "deleted";
	content: string;
	prevContent: string;
}

export interface GitCommit {
	hash: string;
	message: string;
	authorName: string;
	authorEmail: string;
	timestamp: string;
	branch: string;
	files: GitFileSnapshot[];
}

export interface GitStatus {
	initialized: boolean;
	branch: string;
	branches: string[];
	stagedFiles: string[];
	commits: GitCommit[];
	githubRepo: string | null;
	changes: {
		path: string;
		status: "added" | "modified" | "deleted";
		staged: boolean;
	}[];
}

export interface ProjectRecord {
	id: string;
	name: string;
	description: string;
	ownerId: string;
	roomId: string;
	defaultLanguage: string;
	createdAt: string;
	updatedAt: string;
	env: ProjectEnv;
	role?: Role;
	memberCount?: number;
	fileCount?: number;
}

export interface FileNode {
	id: string;
	projectId: string;
	path: string;
	name: string;
	type: "file" | "folder";
	parentId: string | null;
	content: string;
	language: string;
	updatedAt: string;
	updatedBy: string;
}

export interface ProjectMember {
	id: string;
	projectId: string;
	userId: string;
	role: Role;
	invitedBy: string;
	createdAt: string;
	user: PublicUser | null;
}

export interface ProjectInvite {
	id: string;
	projectId: string;
	token: string;
	email: string | null;
	role: Role;
	createdBy: string;
	status: "pending" | "accepted" | "revoked";
	createdAt: string;
}

export interface ExecutionRecord {
	id: string;
	projectId: string;
	userId: string;
	userName: string;
	fileId: string | null;
	filePath: string;
	language: string;
	code: string;
	stdin: string;
	args: string[];
	stdout: string;
	stderr: string;
	compileOutput?: string;
	message?: string;
	exitCode: number;
	durationMs: number;
	status: "success" | "error" | "cancelled";
	judge0Token?: string | null;
	judge0StatusId?: number;
	judge0Status?: string;
	time?: string | null;
	memory?: number | null;
	provider?: string;
	docVersion?: number;
	createdAt: string;
}

export interface DebugState {
	breakpoints: Record<string, number[]>;
	watchExpressions: { id: string; expression: string; value: string }[];
	activeError: {
		message: string;
		stack: string;
		line: number;
		filePath: string;
		timestamp: string;
	} | null;
}

export interface SuggestionItem {
	id: string;
	label: string;
	detail: string;
	insertText: string;
	kind: "snippet" | "refactor" | "fix";
}

const TOKEN_KEY = "renkei_auth_token";

export function getStoredToken(): string | null {
	if (typeof window === "undefined") return null;
	return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
	if (typeof window === "undefined") return;
	if (token) {
		localStorage.setItem(TOKEN_KEY, token);
	} else {
		localStorage.removeItem(TOKEN_KEY);
	}
}

async function request<T>(
	path: string,
	options: RequestInit = {},
): Promise<T> {
	const token = getStoredToken();
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		...(options.headers as Record<string, string> | undefined),
	};
	if (token) {
		headers.Authorization = `Bearer ${token}`;
	}

	const res = await fetch(`${BASE_SERVER_URL}${path}`, {
		...options,
		headers,
	});
	const data = (await res.json().catch(() => ({}))) as T & { error?: string };
	if (!res.ok) {
		throw new Error(data.error || `Request failed (${res.status})`);
	}
	return data;
}

export const api = {
	// Auth
	register: (body: {
		name: string;
		email: string;
		username?: string;
		password: string;
	}) =>
		request<{ user: PublicUser; token: string }>("/api/auth/register", {
			method: "POST",
			body: JSON.stringify(body),
		}),
	login: (body: { emailOrUsername: string; password: string }) =>
		request<{ user: PublicUser; token: string }>("/api/auth/login", {
			method: "POST",
			body: JSON.stringify(body),
		}),
	demoLogin: () =>
		request<{ user: PublicUser; token: string }>("/api/auth/demo", {
			method: "POST",
			body: JSON.stringify({}),
		}),
	me: () => request<{ user: PublicUser }>("/api/auth/me"),
	updateProfile: (body: {
		name?: string;
		avatar?: string;
		preferences?: Partial<UserPreferences>;
	}) =>
		request<{ user: PublicUser }>("/api/auth/profile", {
			method: "PATCH",
			body: JSON.stringify(body),
		}),

	// Projects
	listProjects: () => request<{ projects: ProjectRecord[] }>("/api/projects"),
	createProject: (body: {
		name: string;
		description?: string;
		defaultLanguage?: string;
	}) =>
		request<{ project: ProjectRecord }>("/api/projects", {
			method: "POST",
			body: JSON.stringify(body),
		}),
	getProject: (id: string) =>
		request<{
			project: ProjectRecord;
			role: Role;
			files: FileNode[];
			members: ProjectMember[];
			invites: ProjectInvite[];
			executions: ExecutionRecord[];
			debugState: DebugState;
		}>(`/api/projects/${id}`),
	updateProject: (
		id: string,
		body: { name?: string; description?: string; defaultLanguage?: string },
	) =>
		request<{ project: ProjectRecord }>(`/api/projects/${id}`, {
			method: "PATCH",
			body: JSON.stringify(body),
		}),
	duplicateProject: (id: string) =>
		request<{ project: ProjectRecord }>(`/api/projects/${id}/duplicate`, {
			method: "POST",
		}),
	deleteProject: (id: string) =>
		request<{ ok: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),

	// Files
	createFile: (
		projectId: string,
		body: {
			name: string;
			type: "file" | "folder";
			parentId: string | null;
			content?: string;
			language?: string;
		},
	) =>
		request<{ file: FileNode }>(`/api/projects/${projectId}/files`, {
			method: "POST",
			body: JSON.stringify(body),
		}),
	updateFile: (
		projectId: string,
		fileId: string,
		body: { content?: string; language?: string },
	) =>
		request<{ file: FileNode }>(`/api/projects/${projectId}/files/${fileId}`, {
			method: "PATCH",
			body: JSON.stringify(body),
		}),
	renameFile: (projectId: string, fileId: string, name: string) =>
		request<{ files: FileNode[] }>(
			`/api/projects/${projectId}/files/${fileId}/rename`,
			{
				method: "POST",
				body: JSON.stringify({ name }),
			},
		),
	moveFile: (projectId: string, fileId: string, parentId: string | null) =>
		request<{ files: FileNode[] }>(
			`/api/projects/${projectId}/files/${fileId}/move`,
			{
				method: "POST",
				body: JSON.stringify({ parentId }),
			},
		),
	deleteFile: (projectId: string, fileId: string) =>
		request<{ files: FileNode[] }>(
			`/api/projects/${projectId}/files/${fileId}`,
			{ method: "DELETE" },
		),

	// Execution (Judge0 Engine)
	executeCode: (
		projectId: string,
		body: {
			fileId?: string | null;
			filePath?: string;
			language: string;
			code: string;
			stdin?: string;
			args?: string[];
			triggeredBy?: string;
			docVersion?: number;
		},
	) =>
		request<{ execution: ExecutionRecord }>(
			`/api/projects/${projectId}/execute`,
			{
				method: "POST",
				body: JSON.stringify(body),
			},
		),
	listExecutions: (projectId: string) =>
		request<{ executions: ExecutionRecord[] }>(
			`/api/projects/${projectId}/executions`,
		),

	// Invites & Members
	getInvitePreview: (token: string) =>
		request<{
			projectId: string;
			projectName: string;
			role: Role;
			invitedName: string | null;
		}>(`/api/invites/${token}`),
	inviteCollaborator: (
		projectId: string,
		body: { emailOrUsername?: string; role?: Role },
	) =>
		request<{ invite: ProjectInvite; directAdded: boolean; invitedName: string | null }>(
			`/api/projects/${projectId}/invites`,
			{
				method: "POST",
				body: JSON.stringify(body),
			},
		),
	acceptInvite: (token: string) =>
		request<{ project: ProjectRecord; invitedName: string | null }>(
			`/api/invites/${token}/accept`,
			{
				method: "POST",
			},
		),
	updateMemberRole: (projectId: string, userId: string, role: Role) =>
		request<{ member: ProjectMember }>(
			`/api/projects/${projectId}/members/${userId}`,
			{
				method: "PATCH",
				body: JSON.stringify({ role }),
			},
		),
	removeMember: (projectId: string, userId: string) =>
		request<{ ok: boolean }>(`/api/projects/${projectId}/members/${userId}`, {
			method: "DELETE",
		}),
	revokeInvite: (projectId: string, inviteId: string) =>
		request<{ ok: boolean }>(
			`/api/projects/${projectId}/invites/${inviteId}`,
			{ method: "DELETE" },
		),

	// Git
	getGit: (projectId: string) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git`),
	initGit: (projectId: string) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/init`, {
			method: "POST",
		}),
	stageGit: (projectId: string, paths: string[]) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/stage`, {
			method: "POST",
			body: JSON.stringify({ paths }),
		}),
	unstageGit: (projectId: string, paths: string[]) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/unstage`, {
			method: "POST",
			body: JSON.stringify({ paths }),
		}),
	commitGit: (projectId: string, message: string) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/commit`, {
			method: "POST",
			body: JSON.stringify({ message }),
		}),
	createGitBranch: (projectId: string, name: string) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/branch`, {
			method: "POST",
			body: JSON.stringify({ name }),
		}),
	checkoutGitBranch: (projectId: string, name: string) =>
		request<{ git: GitStatus }>(`/api/projects/${projectId}/git/checkout`, {
			method: "POST",
			body: JSON.stringify({ name }),
		}),

	// Env
	getEnv: (projectId: string) =>
		request<{ env: ProjectEnv }>(`/api/projects/${projectId}/env`),
	updateEnv: (projectId: string, env: Partial<ProjectEnv>) =>
		request<{ env: ProjectEnv }>(`/api/projects/${projectId}/env`, {
			method: "PUT",
			body: JSON.stringify(env),
		}),

	// AI Assistant & Suggestions
	askAi: (body: {
		prompt: string;
		code: string;
		language: string;
		filePath?: string;
		selection?: string;
		mode?: "explain" | "fix" | "generate" | "chat";
	}) =>
		request<{ reply: string; codeSnippet: string | null; provider: string }>(
			"/api/ai/assist",
			{
				method: "POST",
				body: JSON.stringify(body),
			},
		),
	getSuggestions: (body: {
		code: string;
		language: string;
		lineContent?: string;
	}) =>
		request<{ suggestions: SuggestionItem[] }>("/api/ai/suggestions", {
			method: "POST",
			body: JSON.stringify(body),
		}),
};
