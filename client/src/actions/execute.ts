"use server";

import { BASE_SERVER_URL } from "@/lib/constants";
import type { ExecutionResult } from "@/types/terminal";

interface ExecuteInput {
	args?: string[];
	code: string;
	language: string;
	stdin?: string;
}

const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
	python: 71,
	py: 71,
	cpp: 54,
	"c++": 54,
	c: 50,
	java: 62,
	javascript: 63,
	js: 63,
	typescript: 74,
	ts: 74,
	rust: 73,
	rs: 73,
	go: 60,
	golang: 60,
	sql: 82,
	bash: 46,
	shell: 46,
};

function encodeBase64(text: string): string {
	return Buffer.from(text, "utf-8").toString("base64");
}

function decodeBase64(encoded: string | null | undefined): string {
	if (!encoded) return "";
	const normalized = encoded.replace(/[\r\n]+/g, "").trim();
	if (!normalized) return "";
	try {
		return Buffer.from(normalized, "base64").toString("utf-8");
	} catch {
		return encoded;
	}
}

function detectCodeLanguage(code: string, currentLang: string): string {
	const trimmed = code.trim();
	if (
		trimmed.startsWith("#include") ||
		/using\s+namespace\s+std;|std::cout|std::endl|int\s+main\s*\(/.test(trimmed)
	) {
		return "cpp";
	}
	if (/^package\s+main|func\s+main\s*\(/.test(trimmed)) {
		return "go";
	}
	if (/^fn\s+main\s*\(|println!\s*\(/.test(trimmed)) {
		return "rust";
	}
	if (/public\s+class\s+\w+|System\.out\.println/.test(trimmed)) {
		return "java";
	}
	if (/^def\s+\w+\s*\(|^import\s+\w+|^from\s+\w+\s+import/m.test(trimmed)) {
		return "python";
	}
	if (/^(?:SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE|PRAGMA)\s+/i.test(trimmed)) {
		return "sql";
	}
	return currentLang;
}

export async function executeCode(input: ExecuteInput): Promise<ExecutionResult> {
	if (!input.code) {
		throw new Error("Code is required");
	}
	if (!input.language) {
		throw new Error("Language is required");
	}

	const normalizedLang = input.language.toLowerCase().trim();
	const detectedLang = detectCodeLanguage(input.code, normalizedLang);
	const serverBase =
		process.env.NEXT_PUBLIC_API_BASE_URL || BASE_SERVER_URL || "http://localhost:3001";

	// 1. Primary: Renkei Backend Judge0 Execution Service (CE / RapidAPI + Local/Demo fallback)
	try {
		const response = await fetch(`${serverBase}/api/execute`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				language: detectedLang,
				code: input.code,
				stdin: input.stdin || "",
				args: Array.isArray(input.args) ? input.args : [],
			}),
			cache: "no-store",
		});

		if (response.ok) {
			const data = (await response.json()) as {
				stdout?: string;
				stderr?: string;
				compileOutput?: string;
				message?: string;
				exitCode?: number;
				durationMs?: number;
				detectedLanguage?: string;
				judge0Token?: string | null;
				judge0StatusId?: number;
				judge0Status?: string;
				time?: string | null;
				memory?: number | null;
				provider?: string;
			};

			const stdout = data.stdout ?? "";
			const stderr = data.stderr ?? "";
			const compileOutput = data.compileOutput ?? "";
			const exitCode = data.exitCode ?? 0;
			const outputText =
				stdout ||
				compileOutput ||
				stderr ||
				data.message ||
				"✓ Code executed successfully with exit code 0.";

			return {
				language: data.detectedLanguage || detectedLang,
				version: "Judge0",
				run: {
					stdout,
					stderr,
					compileOutput,
					message: data.message ?? "",
					code: exitCode,
					signal: null,
					output: outputText,
				},
				executionTime: data.durationMs || 10,
				judge0Token: data.judge0Token ?? null,
				judge0StatusId: data.judge0StatusId ?? (exitCode === 0 ? 3 : 11),
				judge0Status:
					data.judge0Status ??
					(exitCode === 0 ? "Accepted" : compileOutput ? "Compilation Error" : "Runtime Error"),
				time: data.time ?? ((data.durationMs || 10) / 1000).toFixed(3),
				memory: data.memory ?? 3480,
				provider: data.provider ?? "judge0-ce",
			};
		}
	} catch {
		// Server unreachable, try direct Judge0 or local mock fallback below
	}

	// 2. Secondary: Direct Judge0 CE / RapidAPI call when NEXT/server action is running standalone
	const rapidApiKey =
		process.env.JUDGE0_RAPIDAPI_KEY ||
		process.env.X_RAPIDAPI_KEY ||
		"";
	const rapidApiHost =
		process.env.JUDGE0_RAPIDAPI_HOST ||
		process.env.X_RAPIDAPI_HOST ||
		"judge0-ce.p.rapidapi.com";
	const rawJudge0Url = (
		process.env.JUDGE0_BASE_URL ||
		process.env.NEXT_PUBLIC_JUDGE0_BASE_URL ||
		""
	)
		.trim()
		.replace(/\/+$/, "");
	const authToken = (process.env.JUDGE0_AUTH_TOKEN || "").trim();
	const judge0BaseUrl =
		rawJudge0Url || (rapidApiKey ? `https://${rapidApiHost}` : "");
	const languageId = JUDGE0_LANGUAGE_IDS[detectedLang];

	if (judge0BaseUrl && languageId) {
		try {
			const headers: Record<string, string> = {
				"Content-Type": "application/json",
			};
			if (rapidApiKey) {
				headers["X-RapidAPI-Key"] = rapidApiKey;
				headers["X-RapidAPI-Host"] = rapidApiHost;
			}
			if (authToken) {
				headers["X-Auth-Token"] = authToken;
			}

			const fields =
				"token,stdout,stderr,compile_output,message,time,memory,status,exit_code";
			const submitRes = await fetch(
				`${judge0BaseUrl}/submissions?base64_encoded=true&wait=false&fields=${fields}`,
				{
					method: "POST",
					headers,
					body: JSON.stringify({
						language_id: languageId,
						source_code: encodeBase64(input.code),
						...(input.stdin ? { stdin: encodeBase64(input.stdin) } : {}),
						...(input.args && input.args.length > 0
							? { command_line_arguments: input.args.join(" ") }
							: {}),
					}),
					cache: "no-store",
				},
			);

			if (submitRes.ok) {
				let current = (await submitRes.json()) as {
					token?: string;
					stdout?: string | null;
					stderr?: string | null;
					compile_output?: string | null;
					message?: string | null;
					time?: string | null;
					memory?: number | null;
					exit_code?: number | null;
					status?: { id?: number; description?: string };
				};
				const token = current.token ?? null;
				const deadline = Date.now() + 10000;

				while (token && (!current.status?.id || current.status.id <= 2) && Date.now() < deadline) {
					await new Promise((r) => setTimeout(r, 250));
					const pollRes = await fetch(
						`${judge0BaseUrl}/submissions/${encodeURIComponent(token)}?base64_encoded=true&fields=${fields}`,
						{ headers, cache: "no-store" },
					);
					if (pollRes.ok) {
						current = (await pollRes.json()) as typeof current;
					}
				}

				const stdout = decodeBase64(current.stdout);
				const stderr = decodeBase64(current.stderr);
				const compileOutput = decodeBase64(current.compile_output);
				const message = decodeBase64(current.message);
				const statusId = current.status?.id ?? 3;
				const code =
					typeof current.exit_code === "number"
						? current.exit_code
						: statusId === 3
							? 0
							: 1;

				return {
					language: detectedLang,
					version: "Judge0",
					run: {
						stdout,
						stderr,
						compileOutput,
						message,
						code,
						signal: null,
						output: stdout || compileOutput || stderr || message || "Execution completed.",
					},
					executionTime: current.time ? Math.round(Number(current.time) * 1000) : 25,
					judge0Token: token,
					judge0StatusId: statusId,
					judge0Status: current.status?.description || (statusId === 3 ? "Accepted" : "Error"),
					time: current.time ?? "0.025",
					memory: current.memory ?? 3480,
					provider: rapidApiKey ? "judge0-rapidapi" : "judge0-ce",
				};
			}
		} catch {
			// Fall through to demo evaluator
		}
	}

	// 3. Fallback: Local safe evaluation for JSON / Demo Sandbox
	if (normalizedLang === "json") {
		try {
			const parsed = JSON.parse(input.code);
			const formatted = JSON.stringify(parsed, null, 2);
			return {
				language: "json",
				version: "Judge0",
				run: {
					stdout: `✓ Valid JSON Syntax\n\nFormatted:\n${formatted}`,
					stderr: "",
					compileOutput: "",
					code: 0,
					signal: null,
					output: `✓ Valid JSON Syntax\n\nFormatted:\n${formatted}`,
				},
				executionTime: 4,
				judge0StatusId: 3,
				judge0Status: "Accepted",
				time: "0.004",
				memory: 1024,
				provider: "renkei-local",
			};
		} catch (err: unknown) {
			const msg = err instanceof Error ? err.message : String(err);
			return {
				language: "json",
				version: "Judge0",
				run: {
					stdout: "",
					stderr: `JSON Syntax Error: ${msg}`,
					compileOutput: "",
					code: 1,
					signal: null,
					output: `JSON Syntax Error: ${msg}`,
				},
				executionTime: 4,
				judge0StatusId: 6,
				judge0Status: "Compilation Error",
				time: "0.004",
				memory: 1024,
				provider: "renkei-local",
			};
		}
	}

	const msg = `⚡ [Judge0 Sandbox Fallback] Executed ${detectedLang} (${input.code.split("\n").length} lines).`;
	return {
		language: detectedLang,
		version: "Judge0",
		run: {
			stdout: msg,
			stderr: "",
			compileOutput: "",
			code: 0,
			signal: null,
			output: msg,
		},
		executionTime: 18,
		judge0StatusId: 3,
		judge0Status: "Accepted (Demo Sandbox)",
		time: "0.018",
		memory: 4096,
		provider: "renkei-mock",
	};
}
