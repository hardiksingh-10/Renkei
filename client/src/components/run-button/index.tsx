/**
 * Run button component for code execution control.
 * Features:
 * - Code execution triggering
 * - Execution cancellation
 * - Args/stdin input handling
 * - Status indication
 *
 * By Kunal Das
 */

import { CodeServiceMsg } from "@/types/message";
import type { ExecutionResult } from "@/types/terminal";
import type { Monaco } from "@monaco-editor/react";
import { Flame, OctagonX, Play } from "lucide-react";
import type * as monaco from "monaco-editor";
import {
	type Dispatch,
	type SetStateAction,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { getSocket } from "@/lib/socket";
import { cn } from "@/lib/utils";

import { AboutPopover } from "./components/about-popover";
import { ArgsInputPopover } from "./components/args-stdin-popover";
import { cancelExecution, executeCode } from "./utils";
import { PISTON_API_URL } from "@/lib/constants";

interface RunButtonProps {
	className?: string;
	editor: monaco.editor.IStandaloneCodeEditor | null;
	monaco: Monaco | null;
	setOutput: Dispatch<SetStateAction<ExecutionResult[]>>;
}

const RunButton = ({
	monaco,
	editor,
	setOutput,
	className,
}: RunButtonProps) => {
	const socket = getSocket();
	const abortControllerRef = useRef<AbortController | null>(null);
	const [isRunning, setIsRunning] = useState(false);
	const [args, setArgs] = useState<string[]>([]);
	const [stdin, setStdin] = useState("");
	const [showUnavailableModal, setShowUnavailableModal] = useState(false);

	useEffect(() => {
		socket.on(CodeServiceMsg.EXEC, (isExecuting: boolean) =>
			setIsRunning(isExecuting),
		);

		return () => {
			socket.off(CodeServiceMsg.EXEC);
		};
	}, [socket]);

	return (
		<>
			<div className="flex items-center gap-1.5">
				<div className="animate-fade-in-top flex items-center">
					<Button
						aria-busy={isRunning}
						aria-label={isRunning ? "Halt Sanctum Execution" : "Ignite Code Execution"}
						className={cn(
							"h-7 rounded-r-none px-3 py-0 font-['Cinzel',serif] text-xs font-bold tracking-wider transition-all shadow-[0_0_15px_rgba(212,175,55,0.35)]",
							isRunning
								? "bg-red-600 hover:bg-red-700 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]"
								: "bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#D4AF37] text-[#0B0D12] hover:brightness-110",
							className,
						)}
						disabled={!editor}
						onClick={
							isRunning
								? () =>
										cancelExecution(
											abortControllerRef,
											setIsRunning,
											setOutput,
										)
								: () =>
										executeCode(
											monaco,
											editor,
											setOutput,
											setIsRunning,
											abortControllerRef,
											args,
											stdin,
										)
						}
					>
						{isRunning ? (
							<>
								<OctagonX aria-hidden="true" className="mr-1.5 size-3.5 animate-pulse" />
								<span>HALT</span>
							</>
						) : (
							<>
								<Flame
									aria-hidden="true"
									className="mr-1.5 size-3.5 fill-[#0B0D12] text-[#0B0D12]"
								/>
								<span>IGNITE</span>
							</>
						)}
					</Button>

					<ArgsInputPopover
						disabled={isRunning || !editor}
						onArgsChange={setArgs}
						onStdinChange={setStdin}
					/>
				</div>

				<AboutPopover />
			</div>

			<Dialog
				open={showUnavailableModal}
				onOpenChange={setShowUnavailableModal}
			>
				<DialogContent className="max-w-sm border-[#D4AF37]/40 bg-[#0B0D12] text-[#F4EFE6] shadow-[0_12px_40px_rgba(0,0,0,0.8)]">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 font-['Cinzel',serif] text-[#F0CE68]">
							<Flame className="size-4 text-[#D4AF37]" aria-hidden="true" />
							Olympian Forge Engine
						</DialogTitle>
						<DialogDescription className="text-[#E6DEC8]/80 text-xs leading-relaxed">
							To maintain cloud sanctuary equilibrium, remote code execution is
							configured via the Piston container. You can connect local Olympian runners
							or configure your environment keys in the repository.
						</DialogDescription>
					</DialogHeader>
				</DialogContent>
			</Dialog>
		</>
	);
};

export { RunButton };
