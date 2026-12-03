/**
 * Terminal output component displaying Judge0 status, execution metrics (time/memory),
 * stdout, compile_output, stderr, and collaborative attribution.
 */

import {
	formatJudge0MemoryKb,
	formatJudge0TimeSeconds,
	getJudge0StatusBadge,
} from "@/lib/execution/judge0-ui";
import { cn } from "@/lib/utils";
import type { ExecutionResult } from "@/types/terminal";
import { formatTimestamp, getMessageColor } from "../utils";

interface OutputProps {
	result: ExecutionResult;
}

const Output = ({ result }: OutputProps) => {
	const timestamp = new Date(result.timestamp ?? Date.now());
	const messageColor = getMessageColor(result.type);
	const accentColor = result.triggeredByColor || "#F0CE68";
	const badge = getJudge0StatusBadge({
		statusId: result.judge0StatusId,
		statusDescription: result.judge0Status || result.statusLabel,
		exitCode: result.run.code,
	});

	return (
		<div className="py-1.5">
			<div className="flex items-start gap-2.5">
				<span className="font-mono text-xs text-[#D4AF37]/60 shrink-0 select-none">
					[{formatTimestamp(timestamp)}]
				</span>
				<div className="flex-1 min-w-0">
					{(result.type === "output" || result.runNumber !== undefined) && (
						<div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
							<span className={`rounded border px-1.5 py-0.5 font-bold ${badge.badgeClass}`}>
								{result.runNumber !== undefined ? `Run #${result.runNumber} • ` : ""}
								{badge.label}
							</span>

							{result.triggeredBy && (
								<span
									className="rounded border px-1.5 py-0.5 font-semibold"
									style={{
										borderColor: `${accentColor}55`,
										backgroundColor: `${accentColor}15`,
										color: accentColor,
									}}
								>
									Triggered by: {result.triggeredBy}
								</span>
							)}

							{result.type === "output" && (
								<span className="rounded border border-[#D4AF37]/25 bg-[#121620] px-1.5 py-0.5 text-[10px] text-[#E6DEC8]">
									{String(result.language).toUpperCase()} •{" "}
									{formatJudge0TimeSeconds(result.time, result.executionTime)} •{" "}
									{formatJudge0MemoryKb(result.memory)}
								</span>
							)}

							{result.snapshotHash && (
								<span className="text-[10px] text-[#E6DEC8]/50">
									snapshot #{result.snapshotHash}
								</span>
							)}
						</div>
					)}

					{result.run.compileOutput && (
						<div className="mb-1.5 whitespace-pre-wrap break-all rounded border-l-2 border-[#F97316] bg-[#F97316]/10 px-2.5 py-1.5 font-mono text-xs text-[#FDBA74]">
							<div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F97316]">
								compile_output
							</div>
							{result.run.compileOutput}
						</div>
					)}

					{result.run.stdout && (
						<div
							className={cn(
								"whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-[#F4EFE6]",
								messageColor,
							)}
						>
							{result.run.stdout}
						</div>
					)}

					{result.run.stderr && (
						<div className="whitespace-pre-wrap break-all font-mono text-xs text-red-400 mt-1 border-l-2 border-red-500/60 pl-2.5 bg-red-950/20 py-1.5 rounded-r">
							<div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
								stderr
							</div>
							{result.run.stderr}
						</div>
					)}

					{result.run.code !== 0 && !result.run.stderr && !result.run.compileOutput && (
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
