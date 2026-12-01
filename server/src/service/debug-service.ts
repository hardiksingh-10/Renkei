import crypto from "node:crypto";
import { store } from "../db/store.js";
import type { DebugErrorInfo, DebugState } from "../db/types.js";

function ensureDebugState(projectId: string): DebugState {
	let state = store.data.debugStates[projectId];
	if (!state) {
		state = {
			breakpoints: {},
			watchExpressions: [],
			activeError: null,
		};
		store.data.debugStates[projectId] = state;
	}
	return state;
}

export function getDebugState(projectId: string): DebugState {
	return ensureDebugState(projectId);
}

export function toggleBreakpoint(
	projectId: string,
	filePath: string,
	line: number,
): DebugState {
	const state = ensureDebugState(projectId);
	const current = new Set(state.breakpoints[filePath] ?? []);
	if (current.has(line)) {
		current.delete(line);
	} else {
		current.add(line);
	}
	state.breakpoints[filePath] = [...current].sort((a, b) => a - b);
	store.save();
	return state;
}

export function addWatchExpression(
	projectId: string,
	expression: string,
	value = "pending eval",
): DebugState {
	const state = ensureDebugState(projectId);
	const clean = expression.trim();
	if (clean) {
		state.watchExpressions.push({
			id: `w-${crypto.randomUUID().slice(0, 6)}`,
			expression: clean,
			value,
		});
		store.save();
	}
	return state;
}

export function removeWatchExpression(projectId: string, id: string): DebugState {
	const state = ensureDebugState(projectId);
	state.watchExpressions = state.watchExpressions.filter((w) => w.id !== id);
	store.save();
	return state;
}

export function setDebugError(
	projectId: string,
	errorInfo: DebugErrorInfo | null,
): DebugState {
	const state = ensureDebugState(projectId);
	state.activeError = errorInfo;
	store.save();
	return state;
}
