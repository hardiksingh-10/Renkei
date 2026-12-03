"use client";

import type { ExecutionResult } from "@/types/terminal";
import type { RunQueueSnapshot } from "@/lib/execution/run-queue";
import { Download, Trash2 } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import { RunQueueBar } from "@/components/execution/run-queue-bar";
import { Button } from "@/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";

import { Output } from "./components/output";
import { WelcomeMsg } from "./components/welcome-msg";
import { handleDownloadLogs } from "./utils";

interface TerminalProps {
	results: ExecutionResult[];
	setResults: Dispatch<SetStateAction<ExecutionResult[]>>;
	queueSnapshot?: RunQueueSnapshot;
}

const Terminal = ({ results, setResults, queueSnapshot }: TerminalProps) => {
	const terminalRef = useRef<HTMLDivElement>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll to bottom on new output
	useEffect(() => {
		const timer = setTimeout(() => {
			if (terminalRef.current) {
				terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
			}
		}, 0);
		return () => clearTimeout(timer);
	}, [results]);

	return (
		<div className="relative flex h-full flex-col bg-[#0B0D12] text-[#F4EFE6] border-t border-[#D4AF37]/25">
			{queueSnapshot && <RunQueueBar snapshot={queueSnapshot} />}

			<div className="relative flex-1 min-h-0">
				<div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 rounded-md border border-[#D4AF37]/30 bg-[#121620]/90 px-1.5 py-0.5 shadow-md">
					<span className="hidden sm:inline font-['Cinzel',serif] text-[10px] font-bold text-[#D4AF37] px-1">
						TERMINAL
					</span>
					<TooltipProvider>
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									aria-label="Download terminal logs"
									className="size-6 text-[#E6DEC8] hover:text-[#F0CE68] hover:bg-[#D4AF37]/20"
									onClick={() => handleDownloadLogs(results)}
									size="icon"
									variant="ghost"
								>
									<Download className="size-3" />
								</Button>
							</TooltipTrigger>
							<TooltipContent className="border-[#D4AF37]/40 bg-[#0B0D12] text-[#F0CE68]">
								<p>Download output</p>
							</TooltipContent>
						</Tooltip>
					</TooltipProvider>

					<TooltipProvider>
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									aria-label="Clear terminal"
									className="size-6 text-[#E6DEC8] hover:text-[#F0CE68] hover:bg-[#D4AF37]/20"
									onClick={() => setResults([])}
									size="icon"
									variant="ghost"
								>
									<Trash2 className="size-3" />
								</Button>
							</TooltipTrigger>
							<TooltipContent className="border-[#D4AF37]/40 bg-[#0B0D12] text-[#F0CE68]">
								<p>Clear output</p>
							</TooltipContent>
						</Tooltip>
					</TooltipProvider>
				</div>

				<div className="h-full overflow-y-auto p-4" ref={terminalRef}>
					<div className="flex flex-col space-y-2 divide-y whitespace-pre-wrap font-mono text-sm *:border-[#D4AF37]/20 *:pt-2">
						<WelcomeMsg />
						{results.map((result, index) => (
							<Output
								// biome-ignore lint/suspicious/noArrayIndexKey: terminal results are append-only
								key={result.runId ?? index}
								result={result}
							/>
						))}
					</div>
				</div>
			</div>
		</div>
	);
};

export { Terminal };
