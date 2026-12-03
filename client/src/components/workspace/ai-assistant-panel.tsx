"use client";

import {
	Bot,
	Check,
	Copy,
	CornerDownLeft,
	RotateCcw,
	Send,
	Sparkles,
	Wrench,
	Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

interface ChatMessage {
	id: string;
	role: "user" | "assistant";
	text: string;
	codeSnippet?: string | null;
	provider?: string;
}

interface AiAssistantPanelProps {
	code: string;
	language: string;
	filePath: string;
	terminalOutput?: string;
	getSelection: () => string;
	onInsertCode: (snippet: string) => void;
}

const INITIAL_WELCOME: ChatMessage = {
	id: "welcome",
	role: "assistant",
	text: "Hello! I am **Athena AI**, your conversational coding assistant powered by Gemini. Ask me to explain logic, debug Judge0/terminal errors, brainstorm approaches, or review your active file.",
};

export function AiAssistantPanel({
	code,
	language,
	filePath,
	terminalOutput,
	getSelection,
	onInsertCode,
}: AiAssistantPanelProps) {
	const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
	const [prompt, setPrompt] = useState("");
	const [loading, setLoading] = useState(false);
	const [copiedId, setCopiedId] = useState<string | null>(null);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const endRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		endRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages, loading]);

	const sendQuery = async (
		text: string,
		mode: "explain" | "fix" | "generate" | "chat" = "chat",
	) => {
		const trimmed = text.trim();
		if (!trimmed || loading) return;

		setErrorMsg(null);
		const userMsg: ChatMessage = {
			id: `u-${Date.now()}`,
			role: "user",
			text: trimmed,
		};

		const history = messages
			.filter((m) => m.id !== "welcome")
			.map((m) => ({ role: m.role, text: m.text }));

		setMessages((prev) => [...prev, userMsg]);
		setPrompt("");
		setLoading(true);

		try {
			const res = await api.askAi({
				prompt: trimmed,
				code,
				language,
				filePath,
				selection: getSelection(),
				terminalOutput,
				history,
				mode,
			});

			setMessages((prev) => [
				...prev,
				{
					id: `a-${Date.now()}`,
					role: "assistant",
					text: res.reply,
					codeSnippet: res.codeSnippet,
					provider: res.provider,
				},
			]);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Athena AI request failed";
			setErrorMsg(msg);
			toast.error(msg);
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="flex h-full flex-col bg-[#0B0D12] text-xs text-[#E6DEC8]">
			{/* Header */}
			<div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#121620] px-3 py-2">
				<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase truncate">
					<Bot className="size-3.5 text-[#A78BFA] shrink-0" />
					<span className="truncate">Athena AI</span>
				</span>
				<div className="flex items-center gap-1.5 shrink-0">
					<span className="rounded border border-[#D4AF37]/30 bg-[#090B10] px-1.5 py-0.5 font-mono text-[10px] text-[#38BDF8]">
						{language}
					</span>
					<Button
						size="icon"
						variant="ghost"
						onClick={() => {
							setMessages([INITIAL_WELCOME]);
							setErrorMsg(null);
						}}
						className="size-6 text-[#E6DEC8]/60 hover:bg-[#D4AF37]/15 hover:text-[#F0CE68]"
						title="Reset Conversation"
					>
						<RotateCcw className="size-3" />
					</Button>
				</div>
			</div>

			{/* Quick Contextual Actions */}
			<div className="flex flex-wrap gap-1.5 border-b border-[#D4AF37]/20 bg-[#0B0D12] p-2">
				<Button
					size="sm"
					variant="outline"
					disabled={loading}
					className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10.5px] text-[#E6DEC8] hover:border-[#D4AF37]/60 hover:text-[#F0CE68]"
					onClick={() =>
						void sendQuery(`Explain ${filePath} and how its ${language} logic works.`, "explain")
					}
				>
					<Sparkles className="mr-1 size-3 text-[#A78BFA]" />
					Explain File
				</Button>
				<Button
					size="sm"
					variant="outline"
					disabled={loading}
					className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10.5px] text-[#E6DEC8] hover:border-[#D4AF37]/60 hover:text-[#F0CE68]"
					onClick={() =>
						void sendQuery(
							terminalOutput
								? `Help me debug my ${language} code and this execution output/error.`
								: `Find bugs, edge cases, or improvements in my ${language} code.`,
							"fix",
						)
					}
				>
					<Wrench className="mr-1 size-3 text-[#F97316]" />
					Debug &amp; Fix
				</Button>
				<Button
					size="sm"
					variant="outline"
					disabled={loading}
					className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10.5px] text-[#E6DEC8] hover:border-[#D4AF37]/60 hover:text-[#F0CE68]"
					onClick={() =>
						void sendQuery(
							`Suggest time/space complexity optimizations for this ${language} code.`,
							"chat",
						)
					}
				>
					<Zap className="mr-1 size-3 text-[#34D399]" />
					Optimize
				</Button>
			</div>

			{/* Conversation History */}
			<div className="flex-1 space-y-2.5 overflow-y-auto p-3">
				{messages.map((m) => (
					<div
						key={m.id}
						className={`rounded-xl p-2.5 ${
							m.role === "user"
								? "ml-4 border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#F4EFE6]"
								: "mr-2 border border-[#D4AF37]/20 bg-[#121620] text-[#E6DEC8]"
						}`}
					>
						<div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-mono">
							<span className={m.role === "user" ? "text-[#38BDF8] font-semibold" : "text-[#F0CE68] font-semibold"}>
								{m.role === "user" ? "You" : "Athena AI"}
							</span>
							{m.provider && (
								<span className="rounded border border-[#A78BFA]/30 bg-[#A78BFA]/10 px-1.5 py-0.2 text-[9.5px] text-[#A78BFA]">
									{m.provider}
								</span>
							)}
						</div>

						<div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

						{m.codeSnippet && (
							<div className="mt-2 rounded-lg border border-[#D4AF37]/25 bg-[#090B10] p-2">
								<pre className="overflow-x-auto font-mono text-[11px] text-[#F4EFE6]">
									{m.codeSnippet}
								</pre>
								<div className="mt-1.5 flex justify-end gap-1.5">
									<Button
										size="sm"
										variant="ghost"
										className="h-6 px-2 text-[10px] text-[#E6DEC8] hover:text-[#F0CE68]"
										onClick={() => {
											void navigator.clipboard.writeText(m.codeSnippet!);
											setCopiedId(m.id);
											setTimeout(() => setCopiedId(null), 1500);
										}}
									>
										{copiedId === m.id ? (
											<Check className="mr-1 size-3 text-[#34D399]" />
										) : (
											<Copy className="mr-1 size-3" />
										)}
										Copy
									</Button>
									<Button
										size="sm"
										className="h-6 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-2 text-[10px] font-bold text-[#090B10] hover:brightness-110"
										onClick={() => onInsertCode(m.codeSnippet!)}
									>
										<CornerDownLeft className="mr-1 size-3" />
										Insert
									</Button>
								</div>
							</div>
						)}
					</div>
				))}

				{loading && (
					<div className="flex items-center gap-2 rounded-lg border border-[#A78BFA]/25 bg-[#121620] px-3 py-2 text-[11px] text-[#A78BFA] animate-pulse">
						<Sparkles className="size-3.5 shrink-0" />
						<span>Athena AI is thinking about {filePath} ({language})...</span>
					</div>
				)}

				{errorMsg && (
					<div className="rounded-lg border border-red-500/40 bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-300">
						{errorMsg}
					</div>
				)}

				<div ref={endRef} />
			</div>

			{/* Chat Input */}
			<form
				onSubmit={(e) => {
					e.preventDefault();
					void sendQuery(prompt, "chat");
				}}
				className="flex gap-1.5 border-t border-[#D4AF37]/20 bg-[#121620]/70 p-2"
			>
				<Input
					placeholder={`Ask Athena AI about ${filePath}...`}
					value={prompt}
					onChange={(e) => setPrompt(e.target.value)}
					disabled={loading}
					className="h-8 min-w-0 flex-1 border-[#D4AF37]/30 bg-[#090B10] text-xs text-[#F4EFE6] placeholder:text-[#E6DEC8]/40 focus-visible:border-[#D4AF37]"
				/>
				<Button
					type="submit"
					size="icon"
					disabled={loading || !prompt.trim()}
					className="size-8 shrink-0 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] text-[#090B10] hover:brightness-110"
					title="Send message to Athena AI"
				>
					<Send className="size-3.5" />
				</Button>
			</form>
		</div>
	);
}
