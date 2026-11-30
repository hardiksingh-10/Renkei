"use client";

import { Bot, Check, Copy, CornerDownLeft, Send, Sparkles, Wrench } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

interface Message {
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
	getSelection: () => string;
	onInsertCode: (snippet: string) => void;
}

export function AiAssistantPanel({
	code,
	language,
	filePath,
	getSelection,
	onInsertCode,
}: AiAssistantPanelProps) {
	const [messages, setMessages] = useState<Message[]>([
		{
			id: "welcome",
			role: "assistant",
			text: "Greetings. I am the **Athena AI Oracle** of Olympus. Consult me to decipher intricate architectures, diagnose bugs, or synthesize algorithms for your active sanctuary file.",
		},
	]);
	const [prompt, setPrompt] = useState("");
	const [loading, setLoading] = useState(false);
	const [copiedId, setCopiedId] = useState<string | null>(null);

	const sendQuery = async (
		text: string,
		mode: "explain" | "fix" | "generate" | "chat" = "chat",
	) => {
		if (!text.trim() || loading) return;
		const userMsg: Message = {
			id: `u-${Date.now()}`,
			role: "user",
			text,
		};
		setMessages((prev) => [...prev, userMsg]);
		setPrompt("");
		setLoading(true);
		try {
			const res = await api.askAi({
				prompt: text,
				code,
				language,
				filePath,
				selection: getSelection(),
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
			toast.error(err instanceof Error ? err.message : "AI request failed");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="flex h-full flex-col text-xs text-[#E6DEC8]">
			<div className="flex items-center justify-between border-b border-[#D4AF37]/20 bg-[#121620] px-3 py-2">
				<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#A78BFA] uppercase">
					<Sparkles className="size-3.5 text-[#A78BFA]" />
					Athena AI Oracle ✦
				</span>
				<span className="font-mono text-[10px] text-[#F0CE68] border border-[#D4AF37]/30 bg-[#0B0D12] px-1.5 py-0.5 rounded">
					{language}
				</span>
			</div>

			{/* Quick Actions */}
			<div className="flex flex-wrap gap-1 border-b border-[#D4AF37]/20 bg-[#0B0D12] p-2">
				<Button
					size="sm"
					variant="outline"
					className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10.5px] text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]/60"
					onClick={() =>
						void sendQuery("Explain this code and its architectural design", "explain")
					}
				>
					<Sparkles className="mr-1 size-3 text-[#A78BFA]" />
					Explain Logic
				</Button>
				<Button
					size="sm"
					variant="outline"
					className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10.5px] text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]/60"
					onClick={() =>
						void sendQuery("Find potential bugs and suggest a fix", "fix")
					}
				>
					<Wrench className="mr-1 size-3 text-[#F97316]" />
					Forge Repair
				</Button>
			</div>

			{/* Chat Messages */}
			<div className="flex-1 space-y-2.5 overflow-y-auto p-3">
				{messages.map((m) => (
					<div
						key={m.id}
						className={`rounded-lg p-2.5 ${
							m.role === "user"
								? "ml-4 bg-cyan-500/15 text-cyan-100"
								: "mr-2 border border-slate-800 bg-slate-900/70 text-slate-200"
						}`}
					>
						<div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
						{m.codeSnippet && (
							<div className="mt-2 rounded border border-slate-700 bg-black/60 p-2">
								<pre className="overflow-x-auto font-mono text-[11px] text-cyan-200">
									{m.codeSnippet}
								</pre>
								<div className="mt-1.5 flex justify-end gap-1.5">
									<Button
										size="sm"
										variant="ghost"
										className="h-6 px-2 text-[10px]"
										onClick={() => {
											void navigator.clipboard.writeText(m.codeSnippet!);
											setCopiedId(m.id);
											setTimeout(() => setCopiedId(null), 1500);
										}}
									>
										{copiedId === m.id ? (
											<Check className="mr-1 size-3 text-emerald-400" />
										) : (
											<Copy className="mr-1 size-3" />
										)}
										Copy
									</Button>
									<Button
										size="sm"
										className="h-6 bg-cyan-400 px-2 text-[10px] font-semibold text-slate-950"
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
					<div className="text-[11px] text-cyan-300 animate-pulse">
						Renkei AI is analyzing {filePath}...
					</div>
				)}
			</div>

			{/* Prompt Input */}
			<form
				onSubmit={(e) => {
					e.preventDefault();
					void sendQuery(prompt, "chat");
				}}
				className="flex gap-1 border-t border-slate-800/80 p-2"
			>
				<Input
					placeholder="Ask Renkei AI..."
					value={prompt}
					onChange={(e) => setPrompt(e.target.value)}
					className="h-8 border-slate-700 bg-slate-900 text-xs"
				/>
				<Button
					type="submit"
					size="icon"
					disabled={loading}
					className="size-8 shrink-0 bg-cyan-400 text-slate-950"
				>
					<Send className="size-3.5" />
				</Button>
			</form>
		</div>
	);
}
