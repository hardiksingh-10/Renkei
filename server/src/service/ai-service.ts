export interface ChatHistoryTurn {
	role: "user" | "assistant";
	text: string;
}

export interface AssistantRequest {
	prompt: string;
	code: string;
	language: string;
	filePath?: string | undefined;
	selection?: string | undefined;
	terminalOutput?: string | undefined;
	history?: ChatHistoryTurn[] | undefined;
	mode?: "explain" | "fix" | "generate" | "chat" | undefined;
}

export interface SuggestionRequest {
	code: string;
	language: string;
	filePath?: string | undefined;
	lineContent?: string | undefined;
	cursorLine?: number | undefined;
	cursorColumn?: number | undefined;
	selection?: string | undefined;
}

export interface SuggestionItem {
	id: string;
	label: string;
	detail: string;
	insertText: string;
	kind: "snippet" | "refactor" | "fix";
	language?: string;
}

function getGeminiConfig(): { apiKey: string; models: string[] } {
	const apiKey = (process.env.GEMINI_API_KEY || "").trim();
	const configured = (process.env.GEMINI_MODEL || "").trim();
	const defaults = [
		"gemini-flash-lite-latest",
		"gemini-flash-latest",
		"gemini-2.5-flash-lite",
		"gemini-3.8-flash",
	];
	const models = configured
		? Array.from(new Set([configured, ...defaults]))
		: defaults;
	return { apiKey, models };
}

async function callGemini(params: {
	systemInstruction: string;
	contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
	temperature?: number;
	responseMimeType?: string;
}): Promise<{ text: string; model: string } | null> {
	const { apiKey, models } = getGeminiConfig();
	if (!apiKey) return null;

	for (const model of models) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 15000);
		try {
			const res = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
				{
					method: "POST",
					signal: controller.signal,
					headers: {
						"Content-Type": "application/json",
						"X-goog-api-key": apiKey,
					},
					body: JSON.stringify({
						systemInstruction: {
							parts: [{ text: params.systemInstruction }],
						},
						contents: params.contents,
						generationConfig: {
							temperature: params.temperature ?? 0.3,
							...(params.responseMimeType
								? { responseMimeType: params.responseMimeType }
								: {}),
						},
					}),
				},
			);
			clearTimeout(timer);
			if (!res.ok) {
				if (res.status === 404 || res.status === 429 || res.status === 503) {
					continue; // Try next available Gemini model on deprecation or transient spike
				}
				return null;
			}
			const data = (await res.json()) as {
				candidates?: Array<{
					content?: { parts?: Array<{ text?: string }> };
				}>;
			};
			const text = data.candidates?.[0]?.content?.parts
				?.map((p) => p.text || "")
				.join("")
				.trim();
			if (text) {
				return { text, model };
			}
		} catch {
			clearTimeout(timer);
			// Try next model or fall back cleanly
		}
	}
	return null;
}

function buildDeterministicReply(req: AssistantRequest): {
	reply: string;
	codeSnippet: string | null;
	provider: string;
} {
	const target = req.selection?.trim() || req.code.trim();
	const lines = target ? target.split("\n") : [];
	const lang = (req.language || "plaintext").toLowerCase();
	const promptLower = req.prompt.toLowerCase();

	if (req.mode === "explain" || promptLower.includes("explain")) {
		const funcs = [
			...target.matchAll(
				/(?:function\s+(\w+)|def\s+(\w+)|func\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?\()/g,
			),
		]
			.map((m) => m[1] || m[2] || m[3] || m[4])
			.filter(Boolean);
		const imports = lines.filter((l) =>
			/^\s*(import|from|require|#include|using)/.test(l),
		).length;

		return {
			provider: "renkei-local-fallback",
			reply: [
				`### Athena Analysis (\`${req.filePath || lang}\`)`,
				`- **Language:** \`${lang}\` (${lines.length} lines)`,
				imports > 0 ? `- **Includes/Imports:** ${imports} statement(s)` : null,
				funcs.length > 0
					? `- **Detected symbols:** ${funcs.map((f) => `\`${f}\``).join(", ")}`
					: "- **Structure:** Script / block",
				"",
				"_Tip: Add `GEMINI_API_KEY` in `server/.env` to enable live Gemini conversational responses._",
			]
				.filter(Boolean)
				.join("\n"),
			codeSnippet: null,
		};
	}

	if (
		req.mode === "fix" ||
		promptLower.includes("fix") ||
		promptLower.includes("debug") ||
		promptLower.includes("error")
	) {
		const issues: string[] = [];
		if (req.terminalOutput?.trim()) {
			issues.push(`Latest output/error context:\n> ${req.terminalOutput.trim().split("\n")[0]}`);
		}
		if (target.includes("==") && !target.includes("===") && (lang === "javascript" || lang === "typescript")) {
			issues.push("Use strict equality (`===`) instead of loose equality (`==`).");
		}
		if (issues.length === 0) {
			issues.push(`Reviewed \`${req.filePath || "active file"}\` (${lang}). Set \`GEMINI_API_KEY\` in \`server/.env\` for full AI root-cause debugging.`);
		}

		return {
			provider: "renkei-local-fallback",
			reply: `### Diagnostics & Suggestions\n${issues.map((i) => `- ${i}`).join("\n")}`,
			codeSnippet: null,
		};
	}

	return {
		provider: "renkei-local-fallback",
		reply: `I can help with **${req.filePath || "your file"}** (\`${lang}\`). Note: \`GEMINI_API_KEY\` is not set in \`server/.env\`, so Athena AI is currently in offline fallback mode. Add your Gemini API key in \`server/.env\` and restart the backend for live multi-turn Gemini answers.`,
		codeSnippet: null,
	};
}

/**
 * Athena AI — Multi-turn Conversational AI Chatbot powered by Gemini API.
 */
export async function askAiAssistant(req: AssistantRequest): Promise<{
	reply: string;
	codeSnippet: string | null;
	provider: string;
}> {
	const lang = (req.language || "plaintext").toLowerCase();
	const systemInstruction = [
		"You are Athena AI, an expert software engineering chatbot inside the Renkei collaborative cloud IDE.",
		"Answer concisely, accurately, and helpfully. When providing code, use fenced code blocks tagged with the user's active file language unless they explicitly ask for another language.",
		`Active file: ${req.filePath || "untitled"}`,
		`Active language: ${lang}`,
		req.selection ? `Selected code:\n\`\`\`${lang}\n${req.selection.slice(0, 1500)}\n\`\`\`` : "",
		req.terminalOutput ? `Latest terminal/execution output:\n\`\`\`\n${req.terminalOutput.slice(0, 1200)}\n\`\`\`` : "",
		req.code ? `Current file content (truncated):\n\`\`\`${lang}\n${req.code.slice(0, 4000)}\n\`\`\`` : "",
	]
		.filter(Boolean)
		.join("\n\n");

	const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
	if (Array.isArray(req.history)) {
		for (const turn of req.history.slice(-12)) {
			if (!turn.text?.trim()) continue;
			contents.push({
				role: turn.role === "assistant" ? "model" : "user",
				parts: [{ text: turn.text }],
			});
		}
	}
	contents.push({
		role: "user",
		parts: [{ text: req.prompt }],
	});

	const gemini = await callGemini({
		systemInstruction,
		contents,
		temperature: 0.35,
	});

	if (gemini) {
		const codeMatch = gemini.text.match(/```[\w+-]*\n([\s\S]*?)```/);
		return {
			reply: gemini.text,
			codeSnippet: codeMatch?.[1]?.trim() || null,
			provider: `gemini (${gemini.model})`,
		};
	}

	const openAiKey = process.env.OPENAI_API_KEY;
	if (openAiKey) {
		try {
			const res = await fetch("https://api.openai.com/v1/chat/completions", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${openAiKey}`,
				},
				body: JSON.stringify({
					model: process.env.OPENAI_MODEL || "gpt-4o-mini",
					messages: [
						{ role: "system", content: systemInstruction },
						...(req.history?.slice(-10).map((t) => ({
							role: t.role,
							content: t.text,
						})) ?? []),
						{ role: "user", content: req.prompt },
					],
					temperature: 0.3,
				}),
			});
			if (res.ok) {
				const data = (await res.json()) as {
					choices?: Array<{ message?: { content?: string } }>;
				};
				const content = data.choices?.[0]?.message?.content;
				if (content) {
					const codeMatch = content.match(/```[\w+-]*\n([\s\S]*?)```/);
					return {
						reply: content,
						codeSnippet: codeMatch?.[1]?.trim() || null,
						provider: "openai",
					};
				}
			}
		} catch {
			// Fall through to deterministic fallback
		}
	}

	return buildDeterministicReply(req);
}

function getFallbackOracleSuggestions(input: SuggestionRequest): SuggestionItem[] {
	const lang = (input.language || "plaintext").toLowerCase();

	switch (lang) {
		case "cpp":
		case "c++":
			return [
				{
					id: "cpp-fast-io",
					label: "Fast C++ I/O & vector helper",
					detail: "Sync stdio off + safe bounds helper for C++",
					kind: "snippet",
					language: lang,
					insertText: `std::ios_base::sync_with_stdio(false);\nstd::cin.tie(nullptr);`,
				},
				{
					id: "cpp-try-catch",
					label: "std::exception try/catch guard",
					detail: "Catch standard runtime exceptions safely in C++",
					kind: "refactor",
					language: lang,
					insertText: `try {\n  // TODO: operation\n} catch (const std::exception& ex) {\n  std::cerr << "Error: " << ex.what() << std::endl;\n}`,
				},
			];
		case "c":
			return [
				{
					id: "c-safe-scanf",
					label: "Checked scanf / fgets input",
					detail: "Validate stdin return count safely in C",
					kind: "fix",
					language: lang,
					insertText: `if (scanf("%d", &val) != 1) {\n  fprintf(stderr, "Invalid input\\n");\n  return 1;\n}`,
				},
				{
					id: "c-loop",
					label: "Indexed C for-loop",
					detail: "Standard size_t iteration pattern",
					kind: "snippet",
					language: lang,
					insertText: `for (size_t i = 0; i < n; ++i) {\n  printf("%zu\\n", i);\n}`,
				},
			];
		case "java":
			return [
				{
					id: "java-scanner",
					label: "BufferedReader input helper",
					detail: "Fast line reading in Java with try-with-resources",
					kind: "snippet",
					language: lang,
					insertText: `try (var reader = new java.io.BufferedReader(new java.io.InputStreamReader(System.in))) {\n  String line = reader.readLine();\n  System.out.println(line);\n}`,
				},
				{
					id: "java-try",
					label: "Checked exception handler",
					detail: "Standard Java try/catch error logging",
					kind: "refactor",
					language: lang,
					insertText: `try {\n  // operation\n} catch (Exception e) {\n  System.err.println("Error: " + e.getMessage());\n}`,
				},
			];
		case "python":
		case "py":
			return [
				{
					id: "py-main",
					label: "Python __main__ entrypoint",
					detail: "Standard typed main() entrypoint guard",
					kind: "snippet",
					language: "python",
					insertText: `def main() -> None:\n    pass\n\n\nif __name__ == "__main__":\n    main()`,
				},
				{
					id: "py-try",
					label: "Try / Except error guard",
					detail: "Structured Python exception handling",
					kind: "refactor",
					language: "python",
					insertText: `try:\n    pass\nexcept Exception as exc:\n    print(f"Error: {exc}")`,
				},
			];
		case "rust":
			return [
				{
					id: "rs-stdin",
					label: "Read stdin lines safely",
					detail: "Idiomatic Rust stdin reader returning Result",
					kind: "snippet",
					language: "rust",
					insertText: `let mut input = String::new();\nstd::io::stdin().read_line(&mut input).expect("Failed to read line");\nprintln!("{}", input.trim());`,
				},
				{
					id: "rs-match",
					label: "Result match guard",
					detail: "Explicit Ok/Err pattern handling in Rust",
					kind: "refactor",
					language: "rust",
					insertText: `match result {\n    Ok(val) => println!("{:?}", val),\n    Err(err) => eprintln!("Error: {}", err),\n}`,
				},
			];
		case "go":
			return [
				{
					id: "go-err",
					label: "Idiomatic Go error check",
					detail: "Return or log non-nil error early",
					kind: "fix",
					language: "go",
					insertText: `if err != nil {\n\tlog.Printf("error: %v", err)\n\treturn\n}`,
				},
				{
					id: "go-scanner",
					label: "bufio.NewScanner loop",
					detail: "Read stdin line-by-line in Go",
					kind: "snippet",
					language: "go",
					insertText: `scanner := bufio.NewScanner(os.Stdin)\nfor scanner.Scan() {\n\tfmt.Println(scanner.Text())\n}`,
				},
			];
		case "markdown":
			return [
				{
					id: "md-section",
					label: "Markdown Architecture Section",
					detail: "Clean heading, bullet points & fenced block",
					kind: "snippet",
					language: "markdown",
					insertText: `## Overview\n\n- **Goal:** ...\n- **Usage:** \`\`\`bash\nnpm run dev\n\`\`\``,
				},
			];
		case "typescript":
		case "javascript":
			return [
				{
					id: "js-try-catch",
					label: "Async try/catch boundary",
					detail: "Safe error handling for async operations",
					kind: "refactor",
					language: lang,
					insertText: `try {\n  // async work\n} catch (error) {\n  console.error("Operation failed:", error);\n}`,
				},
				{
					id: "js-fetch-json",
					label: "Typed fetch helper",
					detail: "HTTP status guard before parsing JSON",
					kind: "snippet",
					language: lang,
					insertText: `const res = await fetch(url);\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();`,
				},
			];
		default:
			return [
				{
					id: "lang-note",
					label: `Clean ${lang} block`,
					detail: `Idiomatic template for ${input.filePath || lang}`,
					kind: "snippet",
					language: lang,
					insertText:
						lang === "html"
							? `<section class="container">\n  <h2>Section</h2>\n</section>`
							: lang === "css"
								? `.container {\n  display: flex;\n  gap: 1rem;\n}`
								: lang === "sql"
									? `SELECT id, name\nFROM items\nORDER BY created_at DESC\nLIMIT 20;`
									: `// ${input.filePath || lang} snippet`,
				},
			];
	}
}

/**
 * Oracle — Inline Code Suggestion Engine strictly matching the active file's language.
 */
export async function generateOracleSuggestions(input: SuggestionRequest): Promise<{
	suggestions: SuggestionItem[];
	language: string;
	provider: string;
}> {
	const lang = (input.language || "plaintext").toLowerCase();
	const lines = (input.code || "").split("\n");
	const cursorIdx = Math.max(0, (input.cursorLine ?? 1) - 1);
	const windowStart = Math.max(0, cursorIdx - 20);
	const windowEnd = Math.min(lines.length, cursorIdx + 20);
	const surrounding = lines.slice(windowStart, windowEnd).join("\n");

	const systemInstruction = [
		"You are Oracle, an inline code completion & refactoring engine inside Renkei IDE.",
		`STRICT RULE: All generated \`insertText\` code MUST be valid, idiomatic ${lang} ONLY (matching file "${input.filePath || "untitled"}"). Never output another programming language.`,
		"Return a JSON array of 2 to 4 concise suggestions. Each object MUST have keys:",
		`- "id": short string`,
		`- "label": short 3-6 word title`,
		`- "detail": 1 concise sentence explaining what the code does`,
		`- "kind": one of "snippet" | "refactor" | "fix"`,
		`- "insertText": clean ${lang} code ready to insert at the cursor (no markdown backticks).`,
	].join("\n");

	const userPrompt = [
		`Active file: ${input.filePath || "untitled"}`,
		`Language: ${lang}`,
		`Cursor line ${input.cursorLine ?? 1}, column ${input.cursorColumn ?? 1}`,
		input.lineContent ? `Current line: ${input.lineContent}` : "",
		input.selection ? `Selected code:\n${input.selection}` : "",
		`Surrounding code:\n${surrounding || input.code.slice(0, 2500)}`,
	]
		.filter(Boolean)
		.join("\n\n");

	const gemini = await callGemini({
		systemInstruction,
		contents: [{ role: "user", parts: [{ text: userPrompt }] }],
		temperature: 0.2,
		responseMimeType: "application/json",
	});

	if (gemini) {
		try {
			const cleaned = gemini.text
				.replace(/^```json\s*/i, "")
				.replace(/^```\s*/i, "")
				.replace(/```$/i, "")
				.trim();
			const parsed = JSON.parse(cleaned) as Array<Partial<SuggestionItem>>;
			if (Array.isArray(parsed) && parsed.length > 0) {
				const items: SuggestionItem[] = parsed
					.filter((item) => item && item.label && item.insertText)
					.slice(0, 4)
					.map((item, idx) => ({
						id: String(item.id || `oracle-${idx + 1}`),
						label: String(item.label),
						detail: String(item.detail || `Idiomatic ${lang} suggestion`),
						insertText: String(item.insertText),
						kind:
							item.kind === "fix" || item.kind === "refactor"
								? item.kind
								: "snippet",
						language: lang,
					}));
				if (items.length > 0) {
					return {
						suggestions: items,
						language: lang,
						provider: `gemini (${gemini.model})`,
					};
				}
			}
		} catch {
			// Fall through to language-aware fallback
		}
	}

	return {
		suggestions: getFallbackOracleSuggestions(input),
		language: lang,
		provider: "renkei-local-fallback",
	};
}
