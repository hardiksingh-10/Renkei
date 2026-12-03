"use client";

import { AlertTriangle, CheckCircle2, Clock, Flame } from "lucide-react";
import {
	formatJudge0MemoryKb,
	formatJudge0TimeSeconds,
	getJudge0StatusBadge,
} from "@/lib/execution/judge0-ui";
import type { RunQueueSnapshot } from "@/lib/execution/run-queue";

interface RunQueueBarProps {
	snapshot: RunQueueSnapshot;
}

/**
 * Displays active run status, queued teammate runs, and latest attribution cleanly
 * without exposing internal engine or queue-implementation labels when idle.
 */
export function RunQueueBar({ snapshot }: RunQueueBarProps) {
	const { activeJob, queuedJobs, latestCompletedJob, driftNotice } = snapshot;

	const hasContent =
		activeJob !== null ||
		queuedJobs.length > 0 ||
		latestCompletedJob !== null ||
		driftNotice !== null;

	if (!hasContent) {
		return null;
	}

	const latestBadge = latestCompletedJob
		? getJudge0StatusBadge({
				statusId: latestCompletedJob.judge0StatusId,
				statusDescription: latestCompletedJob.judge0Status,
				exitCode: latestCompletedJob.exitCode,
			})
		: null;

	return (
		<div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#121620] px-3 py-1.5 text-[11px]">
			<div className="flex flex-wrap items-center gap-2 min-w-0">
				{/* Currently Compiling & Running Job */}
				{activeJob && (
					<span
						className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap animate-pulse"
						style={{
							borderColor: `${activeJob.triggeredByColor}80`,
							backgroundColor: `${activeJob.triggeredByColor}1A`,
							color: activeJob.triggeredByColor,
						}}
					>
						<Flame className="size-3 fill-current" />
						<span>
							#{activeJob.runNumber} • Running ({activeJob.triggeredBy} • {activeJob.filePath})
						</span>
					</span>
				)}

				{/* Queued Jobs */}
				{queuedJobs.map((job) => (
					<span
						key={job.runId}
						className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E6DEC8]/25 bg-[#090B10] px-2 py-0.5 font-mono text-[10px] text-[#E6DEC8] whitespace-nowrap"
					>
						<Clock className="size-3 text-[#F0CE68]" />
						<span>
							Queued #{job.queuePosition}: Run #{job.runNumber} by{" "}
							<strong style={{ color: job.triggeredByColor }}>{job.triggeredBy}</strong>
						</span>
					</span>
				))}
			</div>

			{/* Right: Latest Output Attribution + Drift Notice */}
			<div className="flex flex-wrap items-center gap-2 min-w-0">
				{driftNotice && (
					<span
						className="inline-flex items-center gap-1 rounded-md border border-[#F97316]/45 bg-[#F97316]/10 px-2 py-0.5 font-mono text-[10px] text-[#F97316] whitespace-nowrap"
						title="Code changed after the latest run started — click IGNITE to run updated code."
					>
						<AlertTriangle className="size-3 shrink-0" />
						<span>
							Updated by {driftNotice.editorName} since Run #{driftNotice.sinceRunNumber}
						</span>
					</span>
				)}

				{latestCompletedJob && latestBadge && (
					<span
						className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] whitespace-nowrap ${latestBadge.badgeClass}`}
					>
						<CheckCircle2 className="size-3 shrink-0" />
						<span>
							#{latestCompletedJob.runNumber} by{" "}
							<strong style={{ color: latestCompletedJob.triggeredByColor }}>
								{latestCompletedJob.triggeredBy}
							</strong>{" "}
							• {latestBadge.label} •{" "}
							{formatJudge0TimeSeconds(latestCompletedJob.time, latestCompletedJob.durationMs)} •{" "}
							{formatJudge0MemoryKb(latestCompletedJob.memory)}
						</span>
					</span>
				)}
			</div>
		</div>
	);
}
