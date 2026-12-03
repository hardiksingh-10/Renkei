/**
 * Shared UI helpers for Judge0 execution status badges, resource metrics, and language metadata.
 */

export interface Judge0BadgeInfo {
	label: string;
	badgeClass: string;
	dotColor: string;
}

export const JUDGE0_LANGUAGES = [
	{ id: "python", label: "Python 3", judge0Id: 71 },
	{ id: "cpp", label: "C++ (GCC)", judge0Id: 54 },
	{ id: "c", label: "C (GCC)", judge0Id: 50 },
	{ id: "java", label: "Java (OpenJDK)", judge0Id: 62 },
	{ id: "javascript", label: "JavaScript (Node)", judge0Id: 63 },
	{ id: "typescript", label: "TypeScript", judge0Id: 74 },
	{ id: "rust", label: "Rust", judge0Id: 73 },
	{ id: "go", label: "Go", judge0Id: 60 },
	{ id: "sql", label: "SQL", judge0Id: 82 },
	{ id: "html", label: "HTML", judge0Id: null },
	{ id: "css", label: "CSS", judge0Id: null },
	{ id: "json", label: "JSON", judge0Id: null },
	{ id: "markdown", label: "Markdown", judge0Id: null },
	{ id: "shell", label: "Shell", judge0Id: 46 },
	{ id: "yaml", label: "YAML", judge0Id: null },
	{ id: "plaintext", label: "Plaintext", judge0Id: null },
] as const;

export function inferLanguageFromFilename(
	filename: string,
	storedLanguage?: string,
): string {
	const ext = (filename || "").split(".").pop()?.toLowerCase() ?? "";
	const extMap: Record<string, string> = {
		js: "javascript",
		jsx: "javascript",
		mjs: "javascript",
		cjs: "javascript",
		ts: "typescript",
		tsx: "typescript",
		py: "python",
		c: "c",
		h: "c",
		cpp: "cpp",
		cc: "cpp",
		cxx: "cpp",
		hpp: "cpp",
		java: "java",
		go: "go",
		rs: "rust",
		html: "html",
		htm: "html",
		css: "css",
		scss: "css",
		json: "json",
		md: "markdown",
		markdown: "markdown",
		sql: "sql",
		sh: "shell",
		bash: "shell",
		yaml: "yaml",
		yml: "yaml",
		txt: "plaintext",
	};
	const detected = extMap[ext];
	if (detected) return detected;
	return storedLanguage && storedLanguage.trim() ? storedLanguage : "plaintext";
}

export function getJudge0StatusBadge(params: {
	statusId?: number;
	statusDescription?: string;
	exitCode?: number;
	isRunning?: boolean;
}): Judge0BadgeInfo {
	if (params.isRunning) {
		return {
			label: "Compiling & Running",
			badgeClass: "border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]",
			dotColor: "#38BDF8",
		};
	}

	const desc = (params.statusDescription || "").trim();
	const id = params.statusId;

	if (id === 1 || desc === "In Queue" || desc === "Queued") {
		return {
			label: desc || "In Queue",
			badgeClass: "border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]",
			dotColor: "#38BDF8",
		};
	}

	if (id === 2 || desc === "Processing") {
		return {
			label: "Compiling & Running",
			badgeClass: "border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]",
			dotColor: "#38BDF8",
		};
	}

	if (id === 6 || /compil/i.test(desc)) {
		return {
			label: desc || "Compilation Error",
			badgeClass: "border-[#F97316]/50 bg-[#F97316]/15 text-[#F97316]",
			dotColor: "#F97316",
		};
	}

	if (id === 5 || /time limit/i.test(desc)) {
		return {
			label: desc || "Time Limit Exceeded",
			badgeClass: "border-[#F0CE68]/50 bg-[#D4AF37]/20 text-[#F0CE68]",
			dotColor: "#F0CE68",
		};
	}

	if (id === 3 || (id === undefined && (params.exitCode ?? 0) === 0 && !/error|fail/i.test(desc))) {
		return {
			label: desc || "Accepted",
			badgeClass: "border-[#34D399]/45 bg-[#34D399]/15 text-[#34D399]",
			dotColor: "#34D399",
		};
	}

	return {
		label: desc || "Runtime Error",
		badgeClass: "border-red-500/50 bg-red-500/15 text-red-400",
		dotColor: "#F87171",
	};
}

export function formatJudge0TimeSeconds(
	time?: string | null,
	durationMs?: number,
): string {
	if (time !== null && time !== undefined && String(time).trim() !== "") {
		const num = Number(time);
		if (Number.isFinite(num)) {
			return `${num.toFixed(3)}s`;
		}
		return `${time}s`;
	}
	if (typeof durationMs === "number" && Number.isFinite(durationMs)) {
		return `${(durationMs / 1000).toFixed(3)}s`;
	}
	return "0.000s";
}

export function formatJudge0MemoryKb(memory?: number | null): string {
	if (typeof memory === "number" && Number.isFinite(memory) && memory > 0) {
		return `${Math.round(memory).toLocaleString("en-US")} KB`;
	}
	return "—";
}

