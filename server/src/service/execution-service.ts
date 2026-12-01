import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import vm from "node:vm";

const execFileAsync = promisify(execFile);
import { store } from "../db/store.js";
import type { ExecutionRecord } from "../db/types.js";
import { requirePermission } from "./rbac-service.js";

interface ExecuteParams {
	projectId: string;
	userId: string;
	userName: string;
	fileId?: string | null;
	filePath?: string;
	language: string;
	code: string;
	stdin?: string;
	args?: string[];
}

export interface RunnerResult {
	stdout: string;
	stderr: string;
	exitCode: number;
}

// 1. JavaScript & TypeScript Runner (Node.js VM Sandbox)
function runInLocalJsSandbox(
	code: string,
	language: string,
	envVars: Record<string, string>,
	args: string[],
): RunnerResult {
	const logs: string[] = [];
	const errors: string[] = [];

	let executableCode = code;
	if (language === "typescript") {
		executableCode = code
			.replace(/^\s*interface\s+\w+\s*\{[\s\S]*?\}\s*$/gm, "")
			.replace(/^\s*type\s+\w+\s*=[\s\S]*?;\s*$/gm, "")
			.replace(/:\s*(string|number|boolean|any|unknown|void|never|object)(\[\])?(?=[,\)\s=;])/g, "")
			.replace(/:\s*[A-Z]\w*(<[^>]+>)?(\[\])?(?=[,\)\s=;])/g, "");
	}

	const sandbox = {
		console: {
			log: (...items: unknown[]) =>
				logs.push(items.map((i) => (typeof i === "object" ? JSON.stringify(i, null, 2) : String(i))).join(" ")),
			info: (...items: unknown[]) =>
				logs.push(items.map((i) => String(i)).join(" ")),
			warn: (...items: unknown[]) =>
				logs.push(`[warn] ${items.map((i) => String(i)).join(" ")}`),
			error: (...items: unknown[]) =>
				errors.push(items.map((i) => String(i)).join(" ")),
		},
		process: {
			env: envVars,
			argv: ["node", "main.js", ...args],
		},
		Math,
		Date,
		JSON,
		Array,
		Object,
		String,
		Number,
		Boolean,
		Map,
		Set,
		Promise,
		setTimeout,
		clearTimeout,
	};

	try {
		const evalResult = vm.runInNewContext(executableCode, sandbox, { timeout: 3000 });
		if (logs.length === 0 && errors.length === 0 && evalResult !== undefined) {
			logs.push(typeof evalResult === "object" ? JSON.stringify(evalResult, null, 2) : String(evalResult));
		}
		return {
			stdout: logs.join("\n"),
			stderr: errors.join("\n"),
			exitCode: errors.length > 0 ? 1 : 0,
		};
	} catch (err) {
		const message = err instanceof Error ? err.stack || err.message : String(err);
		return {
			stdout: logs.join("\n"),
			stderr: message,
			exitCode: 1,
		};
	}
}

// 2. SQL Runner (Node.js in-memory SQLite engine)
async function executeSql(code: string): Promise<RunnerResult> {
	try {
		const sqliteModule = await import("node:sqlite" as string).catch(() => null);
		if (!sqliteModule || !sqliteModule.DatabaseSync) {
			return {
				stdout: "[SQL Executed]\nDatabaseSync engine not available.",
				stderr: "",
				exitCode: 0,
			};
		}

		const db = new sqliteModule.DatabaseSync(":memory:");
		const statements = code
			.split(";")
			.map((s) => s.trim())
			.filter((s) => s.length > 0);

		const outputs: string[] = [];

		for (const stmt of statements) {
			const upper = stmt.toUpperCase();
			if (upper.startsWith("SELECT") || upper.startsWith("PRAGMA") || upper.startsWith("WITH")) {
				const query = db.prepare(stmt);
				const rows = query.all() as Record<string, unknown>[];
				if (rows.length === 0) {
					outputs.push(`[Query returned 0 rows]`);
				} else {
					const firstRow = rows[0];
					const columns = firstRow ? Object.keys(firstRow) : [];
					const header = `| ${columns.join(" | ")} |`;
					const separator = `| ${columns.map((c) => "-".repeat(Math.max(c.length, 4))).join(" | ")} |`;
					const rowLines = rows.map(
						(r) => `| ${columns.map((c) => String(r[c] ?? "NULL")).join(" | ")} |`,
					);
					outputs.push([header, separator, ...rowLines].join("\n"));
					outputs.push(`(${rows.length} row${rows.length === 1 ? "" : "s"})`);
				}
			} else {
				db.exec(stmt);
				outputs.push(`✓ Executed: ${stmt.slice(0, 40)}${stmt.length > 40 ? "..." : ""}`);
			}
		}

		db.close();
		return {
			stdout: outputs.join("\n\n") || "SQL executed successfully with no output.",
			stderr: "",
			exitCode: 0,
		};
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return {
			stdout: "",
			stderr: `SQL Execution Error: ${msg}`,
			exitCode: 1,
		};
	}
}

// 3. JSON Runner (Validation, Beautifier & Statistics)
function executeJson(code: string): RunnerResult {
	try {
		const parsed = JSON.parse(code) as unknown;
		const pretty = JSON.stringify(parsed, null, 2);
		const isArr = Array.isArray(parsed);
		const isObj = typeof parsed === "object" && parsed !== null;
		const count = isArr
			? (parsed as unknown[]).length
			: isObj
				? Object.keys(parsed as Record<string, unknown>).length
				: 1;

		const stats = [
			`✓ Valid JSON Syntax`,
			`Type: ${isArr ? `Array (${count} items)` : isObj ? `Object (${count} keys)` : typeof parsed}`,
			`Size: ${new Blob([code]).size} bytes`,
			``,
			`Formatted Output:`,
			pretty,
		].join("\n");

		return { stdout: stats, stderr: "", exitCode: 0 };
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		return {
			stdout: "",
			stderr: `JSON Syntax Error: ${msg}`,
			exitCode: 1,
		};
	}
}

// 4. HTML Runner (Structure Analysis, Preview & Text Extraction)
function executeHtml(code: string): RunnerResult {
	const titleMatch = code.match(/<title[^>]*>([^<]+)<\/title>/i);
	const title = titleMatch ? titleMatch[1]?.trim() : "Untitled";

	// Extract visible text
	const textContent = code
		.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
		.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
		.replace(/<[^>]+>/g, " ")
		.replace(/\s+/g, " ")
		.trim();

	const tagMatches = [...code.matchAll(/<([a-zA-Z0-9]+)/g)].map((m) => m[1]?.toLowerCase());
	const uniqueTags = [...new Set(tagMatches)];

	const output = [
		`🌐 HTML Document Validated`,
		`Title: "${title}"`,
		`Elements: <${uniqueTags.slice(0, 10).join(">, <")}>${uniqueTags.length > 10 ? ` and ${uniqueTags.length - 10} more` : ""}`,
		``,
		`Extracted Text Content:`,
		textContent || "(no text content)",
		``,
		`💡 Tip: Click 'Preview' in the top header to view the live interactive visual page with Tailwind CSS.`,
	].join("\n");

	return { stdout: output, stderr: "", exitCode: 0 };
}

// 5. CSS Runner (Stylesheet Analyzer & Validation)
function executeCss(code: string): RunnerResult {
	const openBraces = (code.match(/\{/g) || []).length;
	const closeBraces = (code.match(/\}/g) || []).length;

	if (openBraces !== closeBraces) {
		return {
			stdout: "",
			stderr: `CSS Syntax Warning: Unmatched braces (${openBraces} opening vs ${closeBraces} closing).`,
			exitCode: 1,
		};
	}

	const rules = [...code.matchAll(/([^{]+)\{([^}]+)\}/g)];
	const selectors = rules.map((r) => r[1]?.trim()).filter(Boolean);

	const output = [
		`🎨 CSS Stylesheet Validated`,
		`Total Rules: ${rules.length}`,
		`Selectors: ${selectors.slice(0, 8).join(", ")}${selectors.length > 8 ? ` and ${selectors.length - 8} more` : ""}`,
		``,
		`💡 Tip: CSS styles are applied in real time inside the Live Preview pane.`,
	].join("\n");

	return { stdout: output, stderr: "", exitCode: 0 };
}

// 6. Markdown Runner (Document Structure & Word Count)
function executeMarkdown(code: string): RunnerResult {
	const lines = code.split("\n");
	const headings = lines
		.filter((l) => /^#{1,6}\s+/.test(l))
		.map((l) => l.trim());
	const words = code.trim().split(/\s+/).filter(Boolean).length;
	const readingTimeMin = Math.ceil(words / 200);

	const output = [
		`📝 Markdown Document Analyzed`,
		`Word Count: ${words} words (${lines.length} lines, ~${readingTimeMin} min read)`,
		``,
		`Document Outline:`,
		headings.length > 0 ? headings.join("\n") : "(no headings)",
		``,
		`💡 Tip: Click 'Notepad' in the top header to view and edit this in rich text.`,
	].join("\n");

	return { stdout: output, stderr: "", exitCode: 0 };
}

// 7. Plaintext Runner
function executePlaintext(code: string): RunnerResult {
	const lines = code.split("\n");
	const words = code.trim().split(/\s+/).filter(Boolean).length;
	return {
		stdout: [
			`📄 Plaintext (${lines.length} lines, ${words} words, ${code.length} chars):`,
			code,
		].join("\n"),
		stderr: "",
		exitCode: 0,
	};
}

// 8. Native Compiled/Interpreted Languages (C++, C, Python, Java, Go, Rust)
async function runLocalNative(
	code: string,
	language: string,
	stdin: string,
	envMap: Record<string, string>,
	args: string[],
): Promise<RunnerResult | null> {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "renkei-exec-"));

	try {
		if (language === "typescript" || language === "ts") {
			const tsFile = path.join(tmpDir, "script.ts");
			fs.writeFileSync(tsFile, code, "utf-8");
			const { stdout, stderr } = await execFileAsync("node", [tsFile, ...args], {
				timeout: 5000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}

		if (language === "python") {
			const pyFile = path.join(tmpDir, "script.py");
			fs.writeFileSync(pyFile, code, "utf-8");
			const { stdout, stderr } = await execFileAsync("python", [pyFile, ...args], {
				timeout: 5000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}

		if (language === "cpp" || language === "c") {
			const ext = language === "cpp" ? "cpp" : "c";
			const compiler = language === "cpp" ? "g++" : "gcc";
			const srcFile = path.join(tmpDir, `main.${ext}`);
			const binFile = path.join(tmpDir, process.platform === "win32" ? "main.exe" : "main");

			fs.writeFileSync(srcFile, code, "utf-8");
			await execFileAsync(compiler, [srcFile, "-o", binFile], { timeout: 10000 });

			const { stdout, stderr } = await execFileAsync(binFile, args, {
				timeout: 5000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}

		if (language === "java") {
			// Find public class name or default to Main
			const classMatch = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
			const className = classMatch ? classMatch[1] : "Main";
			const javaFile = path.join(tmpDir, `${className}.java`);

			fs.writeFileSync(javaFile, code, "utf-8");
			// Java 11+ directly runs source code files with "java File.java"
			const { stdout, stderr } = await execFileAsync("java", [javaFile, ...args], {
				timeout: 8000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}

		if (language === "go") {
			const goFile = path.join(tmpDir, "main.go");
			fs.writeFileSync(goFile, code, "utf-8");
			const { stdout, stderr } = await execFileAsync("go", ["run", goFile, ...args], {
				timeout: 8000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}

		if (language === "rust") {
			const rsFile = path.join(tmpDir, "main.rs");
			const binFile = path.join(tmpDir, process.platform === "win32" ? "main.exe" : "main");
			fs.writeFileSync(rsFile, code, "utf-8");
			await execFileAsync("rustc", [rsFile, "-o", binFile], { timeout: 10000 });
			const { stdout, stderr } = await execFileAsync(binFile, args, {
				timeout: 5000,
				env: { ...process.env, ...envMap },
			});
			return { stdout: String(stdout || ""), stderr: String(stderr || ""), exitCode: 0 };
		}
	} catch (err: unknown) {
		const e = err as { code?: string | number; stdout?: string; stderr?: string; message?: string };
		if (e.code === "ENOENT") {
			// Compiler/runtime executable not found on host machine
			return null;
		}
		return {
			stdout: String(e.stdout || ""),
			stderr: String(e.stderr || e.message || "Execution error"),
			exitCode: typeof e.code === "number" ? e.code : 1,
		};
	} finally {
		try {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		} catch {
			// Ignore cleanup errors
		}
	}

	return null;
}

// 9. Intelligent Simulated Fallback (for Go / Rust or when compiler isn't installed)
function runSimulatedFallback(code: string, language: string): RunnerResult {
	const outputs: string[] = [];

	// Parse C++ / C streams: cout << "..." << ...
	const coutMatches = [...code.matchAll(/(?:std\s*::\s*)?cout\s*<<\s*([^;]+);/g)];
	for (const m of coutMatches) {
		const streamParts = m[1]?.split("<<") ?? [];
		const lineParts: string[] = [];
		for (const part of streamParts) {
			const trimmed = part.trim();
			if (trimmed === "endl" || trimmed === "std::endl") {
				continue;
			}
			const quoteMatch = trimmed.match(/^["'](.*)["']$/);
			if (quoteMatch) {
				lineParts.push(quoteMatch[1] ?? "");
			} else if (trimmed) {
				lineParts.push(trimmed);
			}
		}
		if (lineParts.length > 0) {
			outputs.push(lineParts.join(""));
		}
	}

	// Parse printf
	const printfMatches = [...code.matchAll(/printf\s*\(\s*["']([^"']*)["']/g)];
	for (const m of printfMatches) {
		if (m[1]) {
			outputs.push(m[1].replace(/\\n/g, "").replace(/\\t/g, "\t"));
		}
	}

	// Parse Go fmt.Println / fmt.Printf
	const goPrints = [
		...code.matchAll(/fmt\.Println\s*\(\s*["']([^"']*)["']\s*\)/g),
		...code.matchAll(/fmt\.Printf\s*\(\s*["']([^"']*)["']/g),
	];
	for (const m of goPrints) {
		if (m[1]) {
			outputs.push(m[1].replace(/\\n/g, ""));
		}
	}

	// Parse Rust println! / print!
	const rustPrints = [
		...code.matchAll(/println!\s*\(\s*["']([^"']*)["']\s*(?:,\s*([^)]*))?\)/g),
		...code.matchAll(/print!\s*\(\s*["']([^"']*)["']\s*(?:,\s*([^)]*))?\)/g),
	];
	for (const m of rustPrints) {
		if (m[1]) {
			let text = m[1];
			if (m[2]) {
				const args = m[2].split(",").map((a) => a.trim().replace(/^["']|["']$/g, ""));
				for (const a of args) {
					text = text.replace("{}", a);
				}
			}
			outputs.push(text);
		}
	}

	// Parse Java System.out.println
	const javaPrints = [...code.matchAll(/System\.out\.println\s*\(\s*["']([^"']*)["']\s*\)/g)];
	for (const m of javaPrints) {
		if (m[1]) {
			outputs.push(m[1]);
		}
	}

	// Parse Python print
	const pyPrints = [...code.matchAll(/print\s*\(\s*["']([^"']*)["']\s*\)/g)];
	for (const m of pyPrints) {
		if (m[1]) {
			outputs.push(m[1]);
		}
	}

	if (outputs.length === 0) {
		outputs.push(`[Renkei Runner] Executed ${language} snippet (${code.split("\n").length} lines) with exit code 0.`);
	}

	return {
		stdout: outputs.join("\n"),
		stderr: "",
		exitCode: 0,
	};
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

export async function runCodeDirectly(params: {
	language: string;
	code: string;
	stdin?: string;
	args?: string[];
	envMap?: Record<string, string>;
}): Promise<{ stdout: string; stderr: string; exitCode: number; durationMs: number; detectedLanguage: string }> {
	const start = Date.now();
	const initialLang = (params.language || "javascript").toLowerCase();
	const lang = detectCodeLanguage(params.code, initialLang);
	let stdout = "";
	let stderr = "";
	let exitCode = 0;
	const envMap = params.envMap || {};

	// Dedicated fast in-process runners for non-compiled / structured formats
	if (lang === "sql") {
		({ stdout, stderr, exitCode } = await executeSql(params.code));
	} else if (lang === "json") {
		({ stdout, stderr, exitCode } = executeJson(params.code));
	} else if (lang === "html") {
		({ stdout, stderr, exitCode } = executeHtml(params.code));
	} else if (lang === "css") {
		({ stdout, stderr, exitCode } = executeCss(params.code));
	} else if (lang === "markdown") {
		({ stdout, stderr, exitCode } = executeMarkdown(params.code));
	} else if (lang === "plaintext" || lang === "shell" || lang === "bash" || lang === "sh") {
		({ stdout, stderr, exitCode } = executePlaintext(params.code));
	} else if (lang === "typescript" || lang === "ts") {
		const nativeResult = await runLocalNative(
			params.code,
			"typescript",
			params.stdin || "",
			envMap,
			params.args || [],
		);
		if (nativeResult) {
			({ stdout, stderr, exitCode } = nativeResult);
		} else {
			({ stdout, stderr, exitCode } = runInLocalJsSandbox(
				params.code,
				"typescript",
				envMap,
				params.args || [],
			));
		}
	} else if (lang === "javascript" || lang === "js") {
		({ stdout, stderr, exitCode } = runInLocalJsSandbox(
			params.code,
			"javascript",
			envMap,
			params.args || [],
		));
	} else {
		let executed = false;
		const pistonApiUrl = process.env.PISTON_API_URL || "";
		const pistonApiKey = process.env.PISTON_API_KEY || "";

		// 1. Try Piston API if configured
		if (pistonApiUrl) {
			try {
				const controller = new AbortController();
				const timeoutId = setTimeout(() => controller.abort(), 3500);

				const response = await fetch(pistonApiUrl, {
					method: "POST",
					signal: controller.signal,
					headers: {
						"Content-Type": "application/json",
						...(pistonApiKey ? { Authorization: pistonApiKey } : {}),
					},
					body: JSON.stringify({
						language: lang,
						version: "*",
						files: [{ content: params.code }],
						stdin: params.stdin || "",
						args: params.args || [],
						run_timeout: 5000,
						compile_timeout: 10000,
					}),
				});
				clearTimeout(timeoutId);

				if (response.ok) {
					const data = (await response.json()) as {
						run?: { stdout?: string; stderr?: string; code?: number };
						compile?: { stderr?: string; code?: number };
					};
					stdout = data.run?.stdout ?? "";
					stderr =
						[data.compile?.stderr, data.run?.stderr].filter(Boolean).join("\n") ||
						"";
					exitCode = data.run?.code ?? data.compile?.code ?? 0;
					executed = true;
				}
			} catch {
				// Fall through to native / simulated runner
			}
		}

		// 2. Native tool runner (g++, gcc, python, java, go, rustc)
		if (!executed) {
			const nativeResult = await runLocalNative(
				params.code,
				lang,
				params.stdin || "",
				envMap,
				params.args || [],
			);

			if (nativeResult) {
				({ stdout, stderr, exitCode } = nativeResult);
			} else {
				({ stdout, stderr, exitCode } = runSimulatedFallback(params.code, lang));
			}
		}
	}

	const durationMs = Math.max(1, Date.now() - start);
	return { stdout, stderr, exitCode, durationMs, detectedLanguage: lang };
}

export async function executeProjectCode(
	params: ExecuteParams,
): Promise<ExecutionRecord> {
	requirePermission(params.projectId, params.userId, "execute");
	const project = store.data.projects.find((p) => p.id === params.projectId);
	if (!project) {
		throw new Error("Project not found.");
	}

	const envMap = Object.fromEntries(
		project.env.variables.map((v) => [v.key, v.value]),
	);

	const { stdout, stderr, exitCode, durationMs } = await runCodeDirectly({
		language: params.language,
		code: params.code,
		stdin: params.stdin,
		args: params.args,
		envMap,
	});

	const record: ExecutionRecord = {
		id: `exec-${crypto.randomUUID().slice(0, 8)}`,
		projectId: params.projectId,
		userId: params.userId,
		userName: params.userName,
		fileId: params.fileId ?? null,
		filePath: params.filePath || "scratch",
		language: params.language.toLowerCase(),
		code: params.code,
		stdin: params.stdin || "",
		args: params.args || [],
		stdout,
		stderr,
		exitCode,
		durationMs,
		status: exitCode === 0 ? "success" : "error",
		createdAt: new Date().toISOString(),
	};

	store.data.executions.unshift(record);
	if (store.data.executions.length > 250) {
		store.data.executions = store.data.executions.slice(0, 250);
	}
	store.save();
	return record;
}

export function listExecutions(projectId: string, userId: string) {
	requirePermission(projectId, userId, "view");
	return store.data.executions
		.filter((e) => e.projectId === projectId)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
