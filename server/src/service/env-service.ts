import crypto from "node:crypto";
import { store } from "../db/store.js";
import type { ProjectEnv } from "../db/types.js";
import { requirePermission } from "./rbac-service.js";

export function getProjectEnv(projectId: string, userId: string): ProjectEnv {
	const role = requirePermission(projectId, userId, "view");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}
	return {
		...project.env,
		variables: project.env.variables.map((v) => ({
			...v,
			value: v.isSecret && role !== "OWNER" ? "••••••••" : v.value,
		})),
	};
}

export function updateProjectEnv(
	projectId: string,
	userId: string,
	updates: Partial<ProjectEnv>,
): ProjectEnv {
	requirePermission(projectId, userId, "manageEnv");
	const project = store.data.projects.find((p) => p.id === projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	if (updates.runtimeVersions) {
		project.env.runtimeVersions = {
			...project.env.runtimeVersions,
			...updates.runtimeVersions,
		};
	}
	if (updates.packageManager) {
		project.env.packageManager = updates.packageManager;
	}
	if (updates.dependencies) {
		project.env.dependencies = updates.dependencies;
	}
	if (updates.variables) {
		const existingById = new Map(project.env.variables.map((v) => [v.id, v]));
		project.env.variables = updates.variables
			.filter((v) => v.key.trim())
			.map((v) => {
				const prev = existingById.get(v.id);
				return {
					id: v.id || `env-${crypto.randomUUID().slice(0, 6)}`,
					key: v.key.trim(),
					value: v.value === "••••••••" && prev ? prev.value : v.value,
					isSecret: Boolean(v.isSecret),
				};
			});
	}

	project.updatedAt = new Date().toISOString();
	store.save();
	return project.env;
}
