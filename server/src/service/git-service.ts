import crypto from "node:crypto";
import { store } from "../db/store.js";
import type { GitCommit, GitFileSnapshot } from "../db/types.js";
import { getUserById } from "./auth-service.js";
import { requirePermission } from "./rbac-service.js";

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
			} else {
				map.set(f.path, f.content);
			}
		}
	}
	return map;
}

export function getGitStatus(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const currentFiles = store.data.files.filter(
		(f) => f.projectId === projectId && f.type === "file",
	);
	const snapshot = getLatestBranchSnapshot(
		project.git.commits,
		project.git.branch,
	);

	const changes: { path: string; status: "added" | "modified" | "deleted"; staged: boolean }[] = [];
	const currentPaths = new Set<string>();

	for (const file of currentFiles) {
		currentPaths.add(file.path);
		const prev = snapshot.get(file.path);
		if (prev === undefined) {
			changes.push({
				path: file.path,
				status: "added",
				staged: project.git.stagedFiles.includes(file.path),
			});
		} else if (prev !== file.content) {
			changes.push({
				path: file.path,
				status: "modified",
				staged: project.git.stagedFiles.includes(file.path),
			});
		}
	}

	for (const [prevPath] of snapshot) {
		if (!currentPaths.has(prevPath)) {
			changes.push({
				path: prevPath,
				status: "deleted",
				staged: project.git.stagedFiles.includes(prevPath),
			});
		}
	}

	return {
		...project.git,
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
	if (!project.git.branches.includes("main")) {
		project.git.branches.push("main");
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
	const staged = new Set(project.git.stagedFiles);
	for (const p of paths) {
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
	const removeSet = new Set(paths);
	project.git.stagedFiles = project.git.stagedFiles.filter(
		(p) => !removeSet.has(p),
	);
	store.save();
	return getGitStatus(projectId, userId);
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

	const status = getGitStatus(projectId, userId);
	const targets =
		project.git.stagedFiles.length > 0
			? status.changes.filter((c) => c.staged)
			: status.changes;

	if (targets.length === 0) {
		throw new Error("No changes to commit.");
	}

	const snapshot = getLatestBranchSnapshot(
		project.git.commits,
		project.git.branch,
	);
	const currentFiles = store.data.files.filter(
		(f) => f.projectId === projectId && f.type === "file",
	);
	const currentMap = new Map(currentFiles.map((f) => [f.path, f.content]));

	const files: GitFileSnapshot[] = targets.map((t) => ({
		path: t.path,
		status: t.status,
		content: currentMap.get(t.path) ?? "",
		prevContent: snapshot.get(t.path) ?? "",
	}));

	const author = getUserById(userId);
	const commit: GitCommit = {
		hash: crypto.randomBytes(4).toString("hex").slice(0, 7),
		message: cleanMsg,
		authorName: author?.name || "Developer",
		authorEmail: author?.email || "dev@renkei.dev",
		timestamp: new Date().toISOString(),
		branch: project.git.branch,
		files,
	};

	project.git.commits.push(commit);
	project.git.stagedFiles = [];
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
	if (!project.git.branches.includes(clean)) {
		project.git.branches.push(clean);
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
	store.save();
	return getGitStatus(projectId, userId);
}
