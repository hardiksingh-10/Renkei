export type Role = "OWNER" | "EDITOR" | "EXECUTOR" | "VIEWER";

export interface UserPreferences {
	theme: string;
	fontSize: number;
	tabSize: number;
	keybindings: "standard" | "vim";
}

export interface UserRecord {
	id: string;
	name: string;
	email: string;
	username: string;
	passwordHash: string;
	avatar: string;
	preferences: UserPreferences;
	createdAt: string;
}

export type PublicUser = Omit<UserRecord, "passwordHash">;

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

export type ForgeProvider = "github" | "gitlab" | "gitea" | "custom";

export interface GitForgeConnection {
	provider: ForgeProvider;
	remoteUrl: string;
	apiBaseUrl: string;
	webBaseUrl: string;
	owner: string;
	repo: string;
	fullName: string;
}

export interface GitFileSnapshot {
	path: string;
	status: "added" | "modified" | "deleted" | "renamed";
	oldPath?: string;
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
	remoteSynced?: boolean;
	remoteUrl?: string;
	files: GitFileSnapshot[];
}

export interface ProjectGit {
	initialized: boolean;
	branch: string;
	branches: string[];
	stagedFiles: string[];
	commits: GitCommit[];
	githubRepo: string | null;
	forge?: GitForgeConnection | null;
	remoteHeadSha?: string | null;
	ahead?: number;
	behind?: number;
	lastFetchedAt?: string | null;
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
	git: ProjectGit;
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

export interface WatchExpression {
	id: string;
	expression: string;
	value: string;
}

export interface DebugErrorInfo {
	message: string;
	stack: string;
	line: number;
	filePath: string;
	timestamp: string;
}

export interface DebugState {
	breakpoints: Record<string, number[]>;
	watchExpressions: WatchExpression[];
	activeError: DebugErrorInfo | null;
}

export interface RenkeiDatabase {
	users: UserRecord[];
	projects: ProjectRecord[];
	files: FileNode[];
	memberships: ProjectMember[];
	invites: ProjectInvite[];
	executions: ExecutionRecord[];
	debugStates: Record<string, DebugState>;
}
