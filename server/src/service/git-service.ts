import crypto from "node:crypto";
import { store } from "../db/store.js";
import type {
	FileNode,
	ForgeProvider,
	GitCommit,
	GitFileSnapshot,
	GitForgeConnection,
	ProjectGit,
} from "../db/types.js";
import { getUserById } from "./auth-service.js";
import * as forgeService from "./git-forge-service.js";
import { inferLanguageFromFilename } from "./project-service.js";
import { requirePermission } from "./rbac-service.js";

export interface GitChangeEntry {
	path: string;
	oldPath?: string;
	status: "added" | "modified" | "deleted" | "renamed";
	staged: boolean;
}

export interface GitDiffLine {
	type: "context" | "add" | "del";
	text: string;
	oldLine?: number;
	newLine?: number;
}

function resolveProjectForge(git: ProjectGit): GitForgeConnection | null {
	if (git.forge) return git.forge;
	if (git.githubRepo) {
		try {
			return forgeService.parseForgeTarget(git.githubRepo, "github");
		} catch {
			return null;
		}
	}
	return null;
}

function getLatestBranchSnapshot(
	commits: GitCommit[],
	branch: string,
): Map<string, string> {
	const map = new Map<string, string>();
	const branchCommits = commits
		.filter((c) => c.branch === branch)
		.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

	for (const commit of branchCommits) {
		for (const f of commit.files) {
			if (f.status === "deleted") {
				map.delete(f.path);
			} else if (f.status === "renamed") {
				if (f.oldPath) map.delete(f.oldPath);
				map.set(f.path, f.content);
			} else {
				map.set(f.path, f.content);
			}
		}
	}
	return map;
}

function computeChanges(
	projectId: string,
	git: ProjectGit,
): { changes: GitChangeEntry[]; snapshot: Map<string, string>; currentMap: Map<string, string> } {
	const currentFiles = store.data.files.filter(
		(f) => f.projectId === projectId && f.type === "file",
	);
	const currentMap = new Map(currentFiles.map((f) => [f.path, f.content]));
	const snapshot = getLatestBranchSnapshot(git.commits, git.branch);

	const rawAdded: Array<{ path: string; content: string }> = [];
	const rawDeleted: Array<{ path: string; prevContent: string }> = [];
	const modified: GitChangeEntry[] = [];

	for (const file of currentFiles) {
		const prev = snapshot.get(file.path);
		if (prev === undefined) {
			rawAdded.push({ path: file.path, content: file.content });
		} else if (prev !== file.content) {
			modified.push({
				path: file.path,
				status: "modified",
				staged: git.stagedFiles.includes(file.path),
			});
		}
	}

	for (const [prevPath, prevContent] of snapshot) {
		if (!currentMap.has(prevPath)) {
			rawDeleted.push({ path: prevPath, prevContent });
		}
	}

	// Detect renames when an added file shares identical non-empty content or basename with a deleted file
	const matchedAdded = new Set<string>();
	const matchedDeleted = new Set<string>();
	const renamed: GitChangeEntry[] = [];

	for (const addItem of rawAdded) {
		const addBase = addItem.path.split("/").pop() || addItem.path;
		const match = rawDeleted.find((delItem) => {
			if (matchedDeleted.has(delItem.path)) return false;
			if (addItem.content.trim() && addItem.content === delItem.prevContent) return true;
			const delBase = delItem.path.split("/").pop() || delItem.path;
			return addBase === delBase && addItem.path !== delItem.path;
		});
		if (match) {
			matchedAdded.add(addItem.path);
			matchedDeleted.add(match.path);
			renamed.push({
				path: addItem.path,
				oldPath: match.path,
				status: "renamed",
				staged: git.stagedFiles.includes(addItem.path),
			});
		}
	}

	const changes: GitChangeEntry[] = [
		...modified,
		...renamed,
		...rawAdded
			.filter((a) => !matchedAdded.has(a.path))
			.map((a) => ({
				path: a.path,
				status: "added" as const,
				staged: git.stagedFiles.includes(a.path),
			})),
		...rawDeleted
			.filter((d) => !matchedDeleted.has(d.path))
			.map((d) => ({
				path: d.path,
				status: "deleted" as const,
				staged: git.stagedFiles.includes(d.path),
			})),
	].sort((a, b) => a.path.localeCompare(b.path));

	return { changes, snapshot, currentMap };
}

function computeAheadCount(git: ProjectGit): number {
	const branchCommits = git.commits.filter((c) => c.branch === git.branch);
	if (git.forge || git.githubRepo) {
		return branchCommits.filter((c) => !c.remoteSynced).length;
	}
	return 0;
}

export function getGitStatus(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const forge = resolveProjectForge(project.git);
	if (forge && !project.git.forge) {
		project.git.forge = forge;
	}

	const { changes } = computeChanges(projectId, project.git);
	const ahead = computeAheadCount(project.git);
	const behind = project.git.behind ?? 0;

	return {
		...project.git,
		forge,
		ahead,
		behind,
		remoteHeadSha: project.git.remoteHeadSha ?? null,
		lastFetchedAt: project.git.lastFetchedAt ?? null,
		changes,
		commits: [...project.git.commits].sort((a, b) =>
			b.timestamp.localeCompare(a.timestamp),
		),
	};
}

export function initGit(projectId: string, userId: string) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	project.git.initialized = true;
	if (!project.git.branches.includes(project.git.branch || "main")) {
		project.git.branches.push(project.git.branch || "main");
	}
	store.save();
	return getGitStatus(projectId, userId);
}

export function stageFiles(
	projectId: string,
	userId: string,
	paths: string[],
) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	const { changes } = computeChanges(projectId, project.git);
	const targetPaths =
		paths.includes("*") ? changes.map((c) => c.path) : paths;

	const staged = new Set(project.git.stagedFiles);
	for (const p of targetPaths) {
		staged.add(p);
	}
	project.git.stagedFiles = [...staged];
	store.save();
	return getGitStatus(projectId, userId);
}

export function unstageFiles(
	projectId: string,
	userId: string,
	paths: string[],
) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	if (paths.includes("*")) {
		project.git.stagedFiles = [];
	} else {
		const removeSet = new Set(paths);
		project.git.stagedFiles = project.git.stagedFiles.filter(
			(p) => !removeSet.has(p),
		);
	}
	store.save();
	return getGitStatus(projectId, userId);
}

export function getFileDiff(
	projectId: string,
	userId: string,
	filePath: string,
): {
	path: string;
	oldContent: string;
	newContent: string;
	lines: GitDiffLine[];
} {
	requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const { changes, snapshot, currentMap } = computeChanges(projectId, project.git);
	const change = changes.find((c) => c.path === filePath);
	const oldPath = change?.oldPath || filePath;
	const oldContent = snapshot.get(oldPath) ?? "";
	const newContent = currentMap.get(filePath) ?? "";

	const oldLines = oldContent ? oldContent.split("\n") : [];
	const newLines = newContent ? newContent.split("\n") : [];
	const lines: GitDiffLine[] = [];

	const maxLen = Math.max(oldLines.length, newLines.length);
	let oIdx = 0;
	let nIdx = 0;
	while (oIdx < oldLines.length || nIdx < newLines.length) {
		const oLine = oldLines[oIdx];
		const nLine = newLines[nIdx];
		if (oLine === nLine && oLine !== undefined) {
			lines.push({
				type: "context",
				text: oLine,
				oldLine: oIdx + 1,
				newLine: nIdx + 1,
			});
			oIdx += 1;
			nIdx += 1;
		} else {
			if (oLine !== undefined) {
				lines.push({ type: "del", text: oLine, oldLine: oIdx + 1 });
				oIdx += 1;
			}
			if (nLine !== undefined) {
				lines.push({ type: "add", text: nLine, newLine: nIdx + 1 });
				nIdx += 1;
			}
		}
		if (lines.length >= Math.max(300, maxLen * 2)) break;
	}

	return { path: filePath, oldContent, newContent, lines };
}

function ensureFolderHierarchy(
	projectId: string,
	dirParts: string[],
	userId: string,
): string | null {
	let parentId: string | null = null;
	let currentPath = "";
	for (const segment of dirParts) {
		currentPath = currentPath ? `${currentPath}/${segment}` : segment;
		let folder = store.data.files.find(
			(f) => f.projectId === projectId && f.path === currentPath && f.type === "folder",
		);
		if (!folder) {
			folder = {
				id: `file-${crypto.randomUUID().slice(0, 8)}`,
				projectId,
				path: currentPath,
				name: segment,
				type: "folder",
				parentId,
				content: "",
				language: "plaintext",
				updatedAt: new Date().toISOString(),
				updatedBy: userId,
			};
			store.data.files.push(folder);
		}
		parentId = folder.id;
	}
	return parentId;
}

export function discardFileChanges(
	projectId: string,
	userId: string,
	filePath: string,
) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const { changes, snapshot } = computeChanges(projectId, project.git);
	const change = changes.find((c) => c.path === filePath);
	if (!change) {
		return { git: getGitStatus(projectId, userId), files: listProjectFilesSorted(projectId) };
	}

	const now = new Date().toISOString();
	if (change.status === "added") {
		store.data.files = store.data.files.filter(
			(f) => !(f.projectId === projectId && f.path === filePath),
		);
	} else if (change.status === "modified") {
		const prev = snapshot.get(filePath) ?? "";
		const file = store.data.files.find(
			(f) => f.projectId === projectId && f.path === filePath && f.type === "file",
		);
		if (file) {
			file.content = prev;
			file.updatedAt = now;
			file.updatedBy = userId;
		}
	} else if (change.status === "deleted") {
		const prev = snapshot.get(filePath) ?? "";
		const parts = filePath.split("/");
		const name = parts.pop() || filePath;
		const parentId = ensureFolderHierarchy(projectId, parts, userId);
		store.data.files.push({
			id: `file-${crypto.randomUUID().slice(0, 8)}`,
			projectId,
			path: filePath,
			name,
			type: "file",
			parentId,
			content: prev,
			language: inferLanguageFromFilename(name),
			updatedAt: now,
			updatedBy: userId,
		});
	} else if (change.status === "renamed" && change.oldPath) {
		store.data.files = store.data.files.filter(
			(f) => !(f.projectId === projectId && f.path === filePath),
		);
		const prev = snapshot.get(change.oldPath) ?? "";
		const parts = change.oldPath.split("/");
		const name = parts.pop() || change.oldPath;
		const parentId = ensureFolderHierarchy(projectId, parts, userId);
		store.data.files.push({
			id: `file-${crypto.randomUUID().slice(0, 8)}`,
			projectId,
			path: change.oldPath,
			name,
			type: "file",
			parentId,
			content: prev,
			language: inferLanguageFromFilename(name),
			updatedAt: now,
			updatedBy: userId,
		});
	}

	project.git.stagedFiles = project.git.stagedFiles.filter((p) => p !== filePath);
	store.save();
	return {
		git: getGitStatus(projectId, userId),
		files: listProjectFilesSorted(projectId),
	};
}

export function commitChanges(
	projectId: string,
	userId: string,
	message: string,
) {
	requirePermission(projectId, userId, "manageGit");
	const cleanMsg = message.trim();
	if (!cleanMsg) {
		throw new Error("Commit message is required.");
	}
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const { changes, snapshot, currentMap } = computeChanges(projectId, project.git);
	const targets =
		project.git.stagedFiles.length > 0
			? changes.filter((c) => c.staged)
			: changes;

	if (targets.length === 0) {
		throw new Error("No changes staged or modified to commit.");
	}

	const files: GitFileSnapshot[] = targets.map((t) => ({
		path: t.path,
		...(t.oldPath ? { oldPath: t.oldPath } : {}),
		status: t.status,
		content: currentMap.get(t.path) ?? "",
		prevContent: snapshot.get(t.oldPath || t.path) ?? "",
	}));

	const author = getUserById(userId);
	const commit: GitCommit = {
		hash: crypto.randomBytes(4).toString("hex").slice(0, 7),
		message: cleanMsg,
		authorName: author?.name || "Developer",
		authorEmail: author?.email || "dev@renkei.dev",
		timestamp: new Date().toISOString(),
		branch: project.git.branch,
		remoteSynced: false,
		files,
	};

	project.git.initialized = true;
	project.git.commits.push(commit);
	const committedSet = new Set(targets.map((t) => t.path));
	project.git.stagedFiles = project.git.stagedFiles.filter(
		(p) => !committedSet.has(p),
	);
	store.save();

	return getGitStatus(projectId, userId);
}

export function createBranch(
	projectId: string,
	userId: string,
	branchName: string,
) {
	requirePermission(projectId, userId, "manageGit");
	const clean = branchName.trim().replace(/\s+/g, "-");
	if (!clean) {
		throw new Error("Branch name is required.");
	}
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	project.git.initialized = true;
	if (!project.git.branches.includes(clean)) {
		project.git.branches.push(clean);
	}

	// Copy current branch commit history reference point if new branch has no commits yet
	const existingBranchCommits = project.git.commits.filter((c) => c.branch === clean);
	if (existingBranchCommits.length === 0) {
		const currentSnapshot = getLatestBranchSnapshot(project.git.commits, project.git.branch);
		if (currentSnapshot.size > 0) {
			const author = getUserById(userId);
			project.git.commits.push({
				hash: crypto.randomBytes(4).toString("hex").slice(0, 7),
				message: `chore: branch '${clean}' created from '${project.git.branch}'`,
				authorName: author?.name || "Developer",
				authorEmail: author?.email || "dev@renkei.dev",
				timestamp: new Date().toISOString(),
				branch: clean,
				remoteSynced: false,
				files: Array.from(currentSnapshot.entries()).map(([p, content]) => ({
					path: p,
					status: "added",
					content,
					prevContent: "",
				})),
			});
		}
	}

	project.git.branch = clean;
	store.save();
	return getGitStatus(projectId, userId);
}

export function switchBranch(
	projectId: string,
	userId: string,
	branchName: string,
) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	if (!project.git.branches.includes(branchName)) {
		throw new Error(`Branch '${branchName}' does not exist.`);
	}
	project.git.branch = branchName;
	project.git.stagedFiles = [];
	store.save();
	return getGitStatus(projectId, userId);
}

function listProjectFilesSorted(projectId: string): FileNode[] {
	return store.data.files
		.filter((f) => f.projectId === projectId)
		.sort((a, b) => {
			if (a.type !== b.type) {
				return a.type === "folder" ? -1 : 1;
			}
			return a.path.localeCompare(b.path);
		});
}

function pickEntryFile(files: FileNode[]): FileNode | null {
	const fileOnly = files.filter((f) => f.type === "file");
	const priority = [
		"README.md",
		"readme.md",
		"src/main.ts",
		"src/index.ts",
		"main.py",
		"main.cpp",
		"index.js",
		"index.html",
	];
	for (const p of priority) {
		const found = fileOnly.find((f) => f.path.toLowerCase() === p.toLowerCase());
		if (found) return found;
	}
	return fileOnly[0] ?? null;
}

export async function connectRemote(params: {
	projectId: string;
	userId: string;
	repoInput: string;
	branch?: string;
	providerHint?: ForgeProvider;
}) {
	requirePermission(params.projectId, params.userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === params.projectId);
	if (!project) throw new Error("Project not found.");

	const info = await forgeService.listForgeBranches(
		params.userId,
		params.repoInput,
		params.providerHint,
	);
	const branch = params.branch?.trim() || info.defaultBranch || "main";

	project.git.initialized = true;
	project.git.forge = info.forge;
	project.git.githubRepo = info.forge.fullName;
	project.git.branch = branch;
	project.git.branches = Array.from(new Set([branch, ...info.branches]));
	project.git.lastFetchedAt = new Date().toISOString();
	store.save();

	return getGitStatus(params.projectId, params.userId);
}

export async function importFromForge(params: {
	projectId: string;
	userId: string;
	repoInput: string;
	branch?: string;
	providerHint?: ForgeProvider;
}) {
	requirePermission(params.projectId, params.userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === params.projectId);
	if (!project) throw new Error("Project not found.");

	const cloned = await forgeService.cloneForgeRepository({
		userId: params.userId,
		repoInput: params.repoInput,
		...(params.branch ? { branch: params.branch } : {}),
		...(params.providerHint ? { providerHint: params.providerHint } : {}),
	});

	// Replace workspace file tree with cloned repository files
	store.data.files = store.data.files.filter((f) => f.projectId !== params.projectId);
	const now = new Date().toISOString();

	for (const entry of cloned.files) {
		const parts = entry.path.split("/");
		const name = parts.pop() || entry.path;
		const parentId = ensureFolderHierarchy(params.projectId, parts, params.userId);
		store.data.files.push({
			id: `file-${crypto.randomUUID().slice(0, 8)}`,
			projectId: params.projectId,
			path: entry.path,
			name,
			type: "file",
			parentId,
			content: entry.content,
			language: inferLanguageFromFilename(name),
			updatedAt: now,
			updatedBy: params.userId,
		});
	}

	const commitHash = (cloned.remoteHeadSha || crypto.randomBytes(4).toString("hex")).slice(0, 7);
	const baselineCommit: GitCommit = {
		hash: commitHash,
		message: cloned.latestCommitMessage,
		authorName: cloned.latestCommitAuthor,
		authorEmail: cloned.latestCommitEmail,
		timestamp: cloned.latestCommitDate,
		branch: cloned.branch,
		remoteSynced: true,
		remoteUrl: cloned.remoteHeadSha
			? `${cloned.forge.webBaseUrl}/commit/${cloned.remoteHeadSha}`
			: cloned.forge.webBaseUrl,
		files: cloned.files.map((f) => ({
			path: f.path,
			status: "added",
			content: f.content,
			prevContent: "",
		})),
	};

	project.git = {
		initialized: true,
		branch: cloned.branch,
		branches: cloned.branches,
		stagedFiles: [],
		commits: [baselineCommit],
		githubRepo: cloned.forge.fullName,
		forge: cloned.forge,
		remoteHeadSha: cloned.remoteHeadSha,
		ahead: 0,
		behind: 0,
		lastFetchedAt: now,
	};
	project.updatedAt = now;
	store.save();

	const sortedFiles = listProjectFilesSorted(params.projectId);
	const entryFile = pickEntryFile(sortedFiles);

	return {
		git: getGitStatus(params.projectId, params.userId),
		files: sortedFiles,
		importedCount: cloned.files.length,
		entryFileId: entryFile?.id ?? null,
	};
}

export async function fetchFromForge(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) throw new Error("Project not found.");

	const forge = resolveProjectForge(project.git);
	if (!forge) {
		throw new Error("No remote Git Forge repository is linked to this workspace.");
	}

	const remoteCommits = await forgeService.fetchRemoteCommits({
		userId,
		forge,
		branch: project.git.branch,
	});
	const latestRemoteSha = remoteCommits[0]?.sha || null;
	const knownIdx = project.git.remoteHeadSha
		? remoteCommits.findIndex((c) => c.sha === project.git.remoteHeadSha)
		: -1;

	const behind =
		!latestRemoteSha
			? 0
			: project.git.remoteHeadSha === latestRemoteSha
				? 0
				: knownIdx > 0
					? knownIdx
					: remoteCommits.length > 0
						? 1
						: 0;

	project.git.forge = forge;
	project.git.behind = behind;
	project.git.lastFetchedAt = new Date().toISOString();
	store.save();

	return {
		git: getGitStatus(projectId, userId),
		behind,
		latestRemoteSha,
	};
}

export async function pullFromForge(projectId: string, userId: string) {
	requirePermission(projectId, userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) throw new Error("Project not found.");

	const forge = resolveProjectForge(project.git);
	if (!forge) {
		throw new Error("No remote Git Forge repository is linked to this workspace.");
	}

	const { changes } = computeChanges(projectId, project.git);
	if (changes.length > 0) {
		throw new Error(
			"You have uncommitted local changes. Commit or discard changes before pulling from remote.",
		);
	}

	const cloned = await forgeService.cloneForgeRepository({
		userId,
		repoInput: forge.remoteUrl,
		branch: project.git.branch,
		providerHint: forge.provider,
	});

	store.data.files = store.data.files.filter((f) => f.projectId !== projectId);
	const now = new Date().toISOString();
	for (const entry of cloned.files) {
		const parts = entry.path.split("/");
		const name = parts.pop() || entry.path;
		const parentId = ensureFolderHierarchy(projectId, parts, userId);
		store.data.files.push({
			id: `file-${crypto.randomUUID().slice(0, 8)}`,
			projectId,
			path: entry.path,
			name,
			type: "file",
			parentId,
			content: entry.content,
			language: inferLanguageFromFilename(name),
			updatedAt: now,
			updatedBy: userId,
		});
	}

	if (cloned.remoteHeadSha && cloned.remoteHeadSha !== project.git.remoteHeadSha) {
		project.git.commits.push({
			hash: cloned.remoteHeadSha.slice(0, 7),
			message: cloned.latestCommitMessage,
			authorName: cloned.latestCommitAuthor,
			authorEmail: cloned.latestCommitEmail,
			timestamp: cloned.latestCommitDate,
			branch: cloned.branch,
			remoteSynced: true,
			remoteUrl: `${forge.webBaseUrl}/commit/${cloned.remoteHeadSha}`,
			files: cloned.files.map((f) => ({
				path: f.path,
				status: "added",
				content: f.content,
				prevContent: "",
			})),
		});
	}

	project.git.forge = forge;
	project.git.remoteHeadSha = cloned.remoteHeadSha;
	project.git.branches = Array.from(new Set([...project.git.branches, ...cloned.branches]));
	project.git.behind = 0;
	project.git.lastFetchedAt = now;
	store.save();

	return {
		git: getGitStatus(projectId, userId),
		files: listProjectFilesSorted(projectId),
		updatedCount: cloned.files.length,
		commitSha: cloned.remoteHeadSha,
	};
}

export async function pushToForge(params: {
	projectId: string;
	userId: string;
	commitMessage?: string;
	branch?: string;
	repoInput?: string;
	createRepoName?: string;
	isPrivate?: boolean;
	description?: string;
	providerHint?: ForgeProvider;
}) {
	requirePermission(params.projectId, params.userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === params.projectId);
	if (!project) throw new Error("Project not found.");

	let forge = resolveProjectForge(project.git);
	if (params.createRepoName?.trim()) {
		const created = await forgeService.createForgeRepository({
			userId: params.userId,
			name: params.createRepoName.trim(),
			...(params.description ? { description: params.description } : {}),
			...(params.isPrivate !== undefined ? { isPrivate: params.isPrivate } : {}),
			...(params.providerHint ? { provider: params.providerHint } : {}),
		});
		forge = forgeService.parseForgeTarget(created.htmlUrl, created.provider);
		project.git.forge = forge;
		project.git.githubRepo = created.fullName;
	} else if (params.repoInput?.trim()) {
		forge = forgeService.parseForgeTarget(
			params.repoInput.trim(),
			params.providerHint,
		);
		project.git.forge = forge;
		project.git.githubRepo = forge.fullName;
	}

	if (!forge) {
		throw new Error(
			"No remote repository linked. Select an existing GitHub repository or create a new one before pushing.",
		);
	}

	const targetBranch = params.branch?.trim() || project.git.branch || "main";
	if (targetBranch !== project.git.branch) {
		if (!project.git.branches.includes(targetBranch)) {
			project.git.branches.push(targetBranch);
		}
		project.git.branch = targetBranch;
	}

	const { changes } = computeChanges(params.projectId, project.git);
	if (changes.length > 0) {
		const msg = params.commitMessage?.trim();
		if (!msg) {
			throw new Error("Please enter a commit message for your uncommitted changes before pushing.");
		}
		commitChanges(params.projectId, params.userId, msg);
	}

	const workspaceFiles = store.data.files
		.filter((f) => f.projectId === params.projectId && f.type === "file")
		.map((f) => ({ path: f.path, content: f.content }));

	const latestLocalCommit = [...project.git.commits]
		.filter((c) => c.branch === targetBranch)
		.sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];

	const effectiveCommitMessage =
		params.commitMessage?.trim() ||
		latestLocalCommit?.message ||
		`feat(workspace): push ${project.name} from Renkei`;

	const pushed = await forgeService.pushSnapshotToForge({
		userId: params.userId,
		forge,
		branch: targetBranch,
		commitMessage: effectiveCommitMessage,
		expectedRemoteHeadSha: project.git.remoteHeadSha ?? null,
		files: workspaceFiles,
	});

	for (const c of project.git.commits) {
		if (c.branch === targetBranch) {
			c.remoteSynced = true;
		}
	}
	if (latestLocalCommit) {
		latestLocalCommit.hash = pushed.commitSha.slice(0, 7);
		latestLocalCommit.remoteUrl = pushed.commitUrl;
	} else {
		const author = getUserById(params.userId);
		project.git.commits.push({
			hash: pushed.commitSha.slice(0, 7),
			message: effectiveCommitMessage,
			authorName: author?.name || "Developer",
			authorEmail: author?.email || "dev@renkei.dev",
			timestamp: new Date().toISOString(),
			branch: targetBranch,
			remoteSynced: true,
			remoteUrl: pushed.commitUrl,
			files: workspaceFiles.map((f) => ({
				path: f.path,
				status: "added",
				content: f.content,
				prevContent: "",
			})),
		});
	}

	project.git.initialized = true;
	project.git.forge = forge;
	project.git.githubRepo = forge.fullName;
	project.git.remoteHeadSha = pushed.commitSha;
	project.git.ahead = 0;
	project.git.behind = 0;
	project.git.lastFetchedAt = new Date().toISOString();
	store.save();

	return {
		git: getGitStatus(params.projectId, params.userId),
		commitSha: pushed.commitSha,
		commitUrl: pushed.commitUrl,
		branch: targetBranch,
		repoFullName: forge.fullName,
	};
}

export async function listPullRequests(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) throw new Error("Project not found.");
	const forge = resolveProjectForge(project.git);
	if (!forge) return [];
	return forgeService.listForgePullRequests(userId, forge);
}

export async function createPullRequest(params: {
	projectId: string;
	userId: string;
	title: string;
	body?: string;
	head?: string;
	base?: string;
}) {
	requirePermission(params.projectId, params.userId, "manageGit");
	const project = store.data.projects.find((p) => p.id === params.projectId);
	if (!project) throw new Error("Project not found.");
	const forge = resolveProjectForge(project.git);
	if (!forge) {
		throw new Error("Connect a GitHub or Git Forge repository first.");
	}
	return forgeService.createForgePullRequest({
		userId: params.userId,
		forge,
		title: params.title,
		...(params.body ? { body: params.body } : {}),
		head: params.head?.trim() || project.git.branch,
		base: params.base?.trim() || "main",
	});
}
