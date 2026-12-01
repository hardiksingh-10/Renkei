import { store } from "../db/store.js";
import type { Role } from "../db/types.js";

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

export function getMemberRole(projectId: string, userId: string): Role | null {
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		return null;
	}
	if (project.ownerId === userId) {
		return "OWNER";
	}
	const membership = store.data.memberships.find(
		(m) => m.projectId === projectId && m.userId === userId,
	);
	return membership ? membership.role : null;
}

export function hasPermission(role: Role | null, permission: Permission): boolean {
	if (!role) {
		return false;
	}
	return ROLE_PERMISSIONS[role].has(permission);
}

export function requirePermission(
	projectId: string,
	userId: string,
	permission: Permission,
): Role {
	const role = getMemberRole(projectId, userId);
	if (!hasPermission(role, permission)) {
		throw new Error(
			`Forbidden: requires '${permission}' permission (current role: ${role ?? "NONE"}).`,
		);
	}
	return role as Role;
}
