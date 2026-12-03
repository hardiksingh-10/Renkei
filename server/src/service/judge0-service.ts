/**
 * Judge0 Code Execution Service for RENKEI.
 * Supports both:
 *  - Self-Hosted Judge0 CE (`JUDGE0_BASE_URL`, optional `JUDGE0_AUTH_TOKEN`)
 *  - Judge0 RapidAPI (`JUDGE0_RAPIDAPI_KEY` / `X_RAPIDAPI_KEY`, `JUDGE0_RAPIDAPI_HOST`)
 *
 * Uses Base64-encoded `source_code` & `stdin` (`?base64_encoded=true`) and polls
 * submission tokens asynchronously until `status.id > 2`.
 */

export interface Judge0Config {
	configured: boolean;
	provider: "judge0-ce" | "judge0-rapidapi";
	baseUrl: string;
	headers: Record<string, string>;
	cpuTimeLimit: number;
	wallTimeLimit: number;
	memoryLimit: number;
	pollIntervalMs: number;
	timeoutMs: number;
}

export interface Judge0SubmissionRequest {
	language: string;
	code: string;
	stdin?: string | undefined;
	args?: string[] | undefined;
}

export interface Judge0ExecutionResult {
	provider: "judge0-ce" | "judge0-rapidapi";
	token: string | null;
	languageId: number;
	statusId: number;
	statusDescription: string;
	stdout: string;
	stderr: string;
	compileOutput: string;
	message: string;
	time: string | null;
	memory: number | null;
	exitCode: number;
	durationMs: number;
}

interface Judge0RawSubmission {
	token?: string | null;
	stdout?: string | null;
	stderr?: string | null;
	compile_output?: string | null;
	message?: string | null;
	time?: string | number | null;
	memory?: number | null;
	exit_code?: number | null;
	exit_signal?: number | null;
	status?: {
		id?: number;
		description?: string;
	} | null;
}

/**
 * Standard Judge0 CE Language IDs
 */
export const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
	python: 71,
	py: 71,
	python3: 71,
	cpp: 54,
	"c++": 54,
	c: 50,
	java: 62,
	javascript: 63,
	js: 63,
	node: 63,
	typescript: 74,
	ts: 74,
	rust: 73,
	rs: 73,
	go: 60,
	golang: 60,
	sql: 82,
	bash: 46,
	shell: 46,
	sh: 46,
};

export const JUDGE0_STATUS_DESCRIPTIONS: Record<number, string> = {
	1: "In Queue",
	2: "Processing",
	3: "Accepted",
	4: "Wrong Answer",
	5: "Time Limit Exceeded",
	6: "Compilation Error",
	7: "Runtime Error (SIGSEGV)",
	8: "Runtime Error (SIGXFSZ)",
	9: "Runtime Error (SIGFPE)",
	10: "Runtime Error (SIGABRT)",
	11: "Runtime Error (NZEC)",
	12: "Runtime Error (Other)",
	13: "Internal Error",
	14: "Exec Format Error",
};

export function encodeBase64Utf8(text: string): string {
	return Buffer.from(text, "utf-8").toString("base64");
}

export function decodeBase64Utf8(encoded: string | null | undefined): string {
	if (!encoded) return "";
	const normalized = encoded.replace(/[\r\n]+/g, "").trim();
	if (!normalized) return "";
	try {
		return Buffer.from(normalized, "base64").toString("utf-8");
	} catch {
		return encoded;
	}
}

export function resolveJudge0LanguageId(language: string): number | null {
	const key = language.toLowerCase().trim();
	return JUDGE0_LANGUAGE_IDS[key] ?? null;
}

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
	if (!raw) return fallback;
	const parsed = Number(raw);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getJudge0Config(): Judge0Config {
	const rapidApiKey =
		process.env.JUDGE0_RAPIDAPI_KEY ||
		process.env.X_RAPIDAPI_KEY ||
		process.env.RAPIDAPI_KEY ||
		"";
	const rapidApiHost =
		process.env.JUDGE0_RAPIDAPI_HOST ||
		process.env.X_RAPIDAPI_HOST ||
		"judge0-ce.p.rapidapi.com";
	const rawBaseUrl = (process.env.JUDGE0_BASE_URL || "").trim().replace(/\/+$/, "");
	const authToken = (process.env.JUDGE0_AUTH_TOKEN || "").trim();
	const authUser = (process.env.JUDGE0_AUTH_USER || "").trim();

	const useRapidApi = Boolean(
		rapidApiKey && (!rawBaseUrl || rawBaseUrl.includes("rapidapi.com")),
	);
	const baseUrl = useRapidApi
		? rawBaseUrl || `https://${rapidApiHost}`
		: rawBaseUrl;

	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};

	if (useRapidApi && rapidApiKey) {
		headers["X-RapidAPI-Key"] = rapidApiKey;
		headers["X-RapidAPI-Host"] = rapidApiHost;
	}
	if (authToken) {
		headers["X-Auth-Token"] = authToken;
	}
	if (authUser) {
		headers["X-Auth-User"] = authUser;
	}

	return {
		configured: Boolean(baseUrl),
		provider: useRapidApi ? "judge0-rapidapi" : "judge0-ce",
		baseUrl,
		headers,
		cpuTimeLimit: parsePositiveNumber(process.env.JUDGE0_CPU_TIME_LIMIT, 5),
		wallTimeLimit: parsePositiveNumber(process.env.JUDGE0_WALL_TIME_LIMIT, 10),
		memoryLimit: parsePositiveNumber(process.env.JUDGE0_MEMORY_LIMIT, 128000),
		pollIntervalMs: parsePositiveNumber(process.env.JUDGE0_POLL_INTERVAL_MS, 250),
		timeoutMs: parsePositiveNumber(process.env.JUDGE0_TIMEOUT_MS, 12000),
	};
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeJudge0Result(
	raw: Judge0RawSubmission,
	token: string | null,
	languageId: number,
	provider: "judge0-ce" | "judge0-rapidapi",
	startedAt: number,
): Judge0ExecutionResult {
	const statusId = raw.status?.id ?? 3;
	const statusDescription =
		raw.status?.description ||
		JUDGE0_STATUS_DESCRIPTIONS[statusId] ||
		(statusId === 3 ? "Accepted" : "Error");

	const stdout = decodeBase64Utf8(raw.stdout);
	const stderr = decodeBase64Utf8(raw.stderr);
	const compileOutput = decodeBase64Utf8(raw.compile_output);
	const message = decodeBase64Utf8(raw.message);

	const combinedError = [compileOutput, stderr, message]
		.filter((part) => part.trim().length > 0)
		.join("\n");

	const exitCode =
		typeof raw.exit_code === "number"
			? raw.exit_code
			: statusId === 3
				? 0
				: 1;

	const time =
		raw.time !== null && raw.time !== undefined && String(raw.time).trim() !== ""
			? String(raw.time)
			: null;

	const memory =
		typeof raw.memory === "number" && Number.isFinite(raw.memory)
			? raw.memory
			: null;

	return {
		provider,
		token,
		languageId,
		statusId,
		statusDescription,
		stdout,
		stderr: combinedError && !stderr ? combinedError : stderr,
		compileOutput,
		message,
		time,
		memory,
		exitCode: statusId === 3 ? 0 : exitCode === 0 ? 1 : exitCode,
		durationMs: Math.max(1, Date.now() - startedAt),
	};
}

/**
 * Submits code to Judge0 (`base64_encoded=true`), polls token until `status.id > 2`,
 * and returns decoded UTF-8 stdout, stderr, compile_output, status, time, and memory.
 * Returns `null` if Judge0 is unconfigured or unreachable so callers can cleanly fall back.
 */
export async function executeWithJudge0(
	input: Judge0SubmissionRequest,
): Promise<Judge0ExecutionResult | null> {
	const config = getJudge0Config();
	if (!config.configured) return null;

	const languageId = resolveJudge0LanguageId(input.language);
	if (!languageId) return null;

	const startedAt = Date.now();
	const fields =
		"token,stdout,stderr,compile_output,message,time,memory,status,exit_code,exit_signal";
	const submitUrl = `${config.baseUrl}/submissions?base64_encoded=true&wait=false&fields=${fields}`;

	const payload: Record<string, unknown> = {
		language_id: languageId,
		source_code: encodeBase64Utf8(input.code),
		cpu_time_limit: config.cpuTimeLimit,
		wall_time_limit: config.wallTimeLimit,
		memory_limit: config.memoryLimit,
	};

	if (input.stdin && input.stdin.length > 0) {
		payload.stdin = encodeBase64Utf8(input.stdin);
	}
	if (input.args && input.args.length > 0) {
		payload.command_line_arguments = input.args.join(" ");
	}

	const submitController = new AbortController();
	const submitTimeout = setTimeout(() => submitController.abort(), 9000);

	let initial: Judge0RawSubmission;
	try {
		const submitRes = await fetch(submitUrl, {
			method: "POST",
			signal: submitController.signal,
			headers: config.headers,
			body: JSON.stringify(payload),
		});
		clearTimeout(submitTimeout);

		if (!submitRes.ok) {
			return null;
		}
		initial = (await submitRes.json()) as Judge0RawSubmission;
	} catch {
		clearTimeout(submitTimeout);
		return null;
	}

	const token = initial.token ?? null;
	if (initial.status?.id && initial.status.id > 2) {
		return normalizeJudge0Result(
			initial,
			token,
			languageId,
			config.provider,
			startedAt,
		);
	}

	if (!token) {
		return null;
	}

	const pollUrl = `${config.baseUrl}/submissions/${encodeURIComponent(token)}?base64_encoded=true&fields=${fields}`;
	const deadline = startedAt + config.timeoutMs;

	while (Date.now() < deadline) {
		await sleep(config.pollIntervalMs);

		const pollController = new AbortController();
		const pollTimer = setTimeout(() => pollController.abort(), 4000);
		try {
			const pollRes = await fetch(pollUrl, {
				method: "GET",
				signal: pollController.signal,
				headers: config.headers,
			});
			clearTimeout(pollTimer);

			if (!pollRes.ok) {
				continue;
			}
			const current = (await pollRes.json()) as Judge0RawSubmission;
			const statusId = current.status?.id ?? 1;
			if (statusId > 2) {
				return normalizeJudge0Result(
					current,
					token,
					languageId,
					config.provider,
					startedAt,
				);
			}
		} catch {
			clearTimeout(pollTimer);
			// Continue polling until timeout
		}
	}

	// Polling exceeded deadline — report Judge0 Time Limit Exceeded / Timeout cleanly
	return {
		provider: config.provider,
		token,
		languageId,
		statusId: 5,
		statusDescription: "Time Limit Exceeded",
		stdout: "",
		stderr: `Judge0 submission (${token}) did not complete within ${config.timeoutMs}ms.`,
		compileOutput: "",
		message: "Judge0 polling timeout",
		time: (config.timeoutMs / 1000).toFixed(3),
		memory: null,
		exitCode: 124,
		durationMs: Date.now() - startedAt,
	};
}

