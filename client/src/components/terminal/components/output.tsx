/**
 * Terminal output component that displays execution results.
 * Features:
 * - Timestamped output
 * - Color-coded messages
 * - Execution time display
 * - Error output handling
 *
 * By Kunal Das
 */

import type { ExecutionResult } from "@/types/terminal";

import { cn } from "@/lib/utils";

import {
	formatExecutionTime,
	formatTimestamp,
	getMessageColor,
} from "../utils";

interface OutputProps {
	result: ExecutionResult;
}

const Output = ({ result }: OutputProps) => {
	// eslint-disable-next-line react-hooks/purity
	const timestamp = new Date(result.timestamp ?? Date.now());
	const messageColor = getMessageColor(result.type);

	return (
		<div className="py-1">
			<div className="flex items-start">
				<span className="mr-3 font-mono text-xs text-[#D4AF37]/60 shrink-0 select-none">
					[{formatTimestamp(timestamp)}]
				</span>
				<div className="flex-1 min-w-0">
					{result.type === "output" && (
						<div className="font-['Cinzel',serif] text-xs font-bold text-[#F0CE68] mb-1">
							{`✦ ${String(result.language).toUpperCase()} • EXIT ${result.run.code ?? 0} (${"executionTime" in result && formatExecutionTime(result.executionTime ?? 0)})`}
						</div>
					)}

					{result.run.stdout && (
						<div className={cn("whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-[#F4EFE6]", messageColor)}>
							{result.run.stdout}
						</div>
					)}

					{result.run.stderr && (
						<div className="whitespace-pre-wrap break-all font-mono text-xs text-red-400 mt-1 border-l-2 border-red-500/60 pl-2 bg-red-950/20 py-1">
							{result.run.stderr}
						</div>
					)}

					{result.run.code !== 0 && !result.run.stderr && (
						<div className="text-red-400 text-xs font-mono mt-0.5">
							Process exited with code {result.run.code}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export { Output };
