interface AssistantRequest {
	prompt: string;
	code: string;
	language: string;
	filePath?: string;
	selection?: string;
	mode?: "explain" | "fix" | "generate" | "chat";
}

interface SuggestionItem {
	id: string;
	label: string;
	detail: string;
	insertText: string;
	kind: "snippet" | "refactor" | "fix";
}

function buildDeterministicReply(req: AssistantRequest): {
	reply: string;
	codeSnippet: string | null;
	provider: string;
} {
	const target = req.selection?.trim() || req.code.trim();
	const lines = target ? target.split("\n") : [];
	const lang = req.language || "plaintext";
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
			/^\s*(import|from|require|#include)/.test(l),
		).length;

		return {
			provider: "renkei-local-analyzer",
			reply: [
				`### Code Analysis (\`${req.filePath || lang}\`)`,
				`- **Language:** \`${lang}\` (${lines.length} lines)`,
				imports > 0 ? `- **Dependencies/Imports:** ${imports} statement(s)` : null,
				funcs.length > 0
					? `- **Detected symbols:** ${funcs.map((f) => `\`${f}\``).join(", ")}`
					: "- **Structure:** Top-level script / expression block",
				"",
				"The code executes sequentially from top to bottom. Consider adding explicit error handling (`try/catch`) around I/O or async calls and keeping helper functions small and pure.",
			]
				.filter(Boolean)
				.join("\n"),
			codeSnippet: null,
		};
	}

	if (req.mode === "fix" || promptLower.includes("fix") || promptLower.includes("debug") || promptLower.includes("error")) {
		const issues: string[] = [];
		if (target.includes("==") && !target.includes("===") && (lang === "javascript" || lang === "typescript")) {
			issues.push("Use strict equality (`===`) instead of loose equality (`==`) to avoid type coercion bugs.");
		}
		if (target.includes("var ") && (lang === "javascript" || lang === "typescript")) {
			issues.push("Replace `var` with `const` or `let` for block-scoped safety.");
		}
		if (!target.includes("try") && (target.includes("fetch(") || target.includes("JSON.parse"))) {
			issues.push("Wrap `fetch` / `JSON.parse` calls in a `try/catch` block to handle runtime failures.");
		}
		if (issues.length === 0) {
			issues.push("No obvious syntax anti-patterns detected. Added a structured `try/catch` guard template you can insert.");
		}

		const snippet =
			lang === "python"
				? `try:\n    # Guarded execution\n    pass\nexcept Exception as err:\n    print(f"Error: {err}")`
				: `try {\n  // Guarded execution\n} catch (error) {\n  console.error("Execution failed:", error);\n}`;

		return {
			provider: "renkei-local-analyzer",
			reply: `### Diagnostics & Suggested Fix\n${issues.map((i) => `- ${i}`).join("\n")}`,
			codeSnippet: snippet,
		};
	}

	// Default generate / chat
	const snippet =
		lang === "python"
			? `def run_task(data: list[str]) -> list[str]:\n    return [item.strip() for item in data if item.strip()]`
			: `export function runTask(items: string[]): string[] {\n  return items.map((item) => item.trim()).filter(Boolean);\n}`;

	return {
		provider: "renkei-local-analyzer",
		reply: `Here is a clean ${lang} helper tailored for **${req.filePath || "your active file"}** based on your request: _"${req.prompt}"_. You can insert it directly into the editor.`,
		codeSnippet: snippet,
	};
}

export async function askAiAssistant(req: AssistantRequest): Promise<{
	reply: string;
	codeSnippet: string | null;
	provider: string;
}> {
	const openAiKey = process.env.OPENAI_API_KEY;
	const geminiKey = process.env.GEMINI_API_KEY;

	const systemContext = `You are Renkei AI, an expert pair-programming assistant inside a collaborative cloud IDE.
Active file: ${req.filePath || "untitled"} (${req.language})
Selected code:\n${req.selection || "(none)"}
File context (truncated):\n${req.code.slice(0, 3500)}`;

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
						{ role: "system", content: systemContext },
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
					const codeMatch = content.match(/```[\w]*\n([\s\S]*?)```/);
					return {
						reply: content,
						codeSnippet: codeMatch?.[1]?.trim() || null,
						provider: "openai",
					};
				}
			}
		} catch {
			// Fall through to Gemini or local analyzer
		}
	}

	if (geminiKey) {
		try {
			const res = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						contents: [
							{
								parts: [{ text: `${systemContext}\n\nUser request: ${req.prompt}` }],
							},
						],
					}),
				},
			);
			if (res.ok) {
				const data = (await res.json()) as {
					candidates?: Array<{
						content?: { parts?: Array<{ text?: string }> };
					}>;
				};
				const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
				if (content) {
					const codeMatch = content.match(/```[\w]*\n([\s\S]*?)```/);
					return {
						reply: content,
						codeSnippet: codeMatch?.[1]?.trim() || null,
						provider: "gemini",
					};
				}
			}
		} catch {
			// Fall through to deterministic fallback
		}
	}

	return buildDeterministicReply(req);
}

export function getCodeSuggestions(input: {
	code: string;
	language: string;
	lineContent?: string;
}): SuggestionItem[] {
	const lang = input.language.toLowerCase();
	const suggestions: SuggestionItem[] = [];

	if (lang === "typescript" || lang === "javascript") {
		suggestions.push(
			{
				id: "sug-try-catch",
				label: "Wrap in async try/catch",
				detail: "Safe error boundary for async operations",
				kind: "refactor",
				insertText: `try {\n  \n} catch (error) {\n  console.error(error);\n}`,
			},
			{
				id: "sug-fetch-json",
				label: "Typed fetch JSON helper",
				detail: "Fetch with response.ok check",
				kind: "snippet",
				insertText: `async function fetchJson<T>(url: string): Promise<T> {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n  return res.json() as Promise<T>;\n}`,
			},
		);
	} else if (lang === "python") {
		suggestions.push(
			{
				id: "sug-py-main",
				label: "Python __main__ entrypoint",
				detail: "Standard module entrypoint guard",
				kind: "snippet",
				insertText: `if __name__ == "__main__":\n    main()`,
			},
			{
				id: "sug-py-try",
				label: "Try / Except block",
				detail: "Structured exception handling",
				kind: "refactor",
				insertText: `try:\n    pass\nexcept Exception as exc:\n    print(f"Error: {exc}")`,
			},
		);
	} else {
		suggestions.push({
			id: "sug-todo",
			label: "Add structured TODO comment",
			detail: "Document next implementation step",
			kind: "snippet",
			insertText: `// TODO(renkei): Implement and add unit tests`,
		});
	}

	if (input.code.includes("console.log")) {
		suggestions.push({
			id: "sug-debug-label",
			label: "Labeled debug logger",
			detail: "Prefix logs with timestamp and context",
			kind: "fix",
			insertText: `console.log("[Renkei Debug]", new Date().toISOString(), );`,
		});
	}

	return suggestions;
}
