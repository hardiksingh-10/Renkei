"use client";

import { CheckCircle2, Clock, Cpu, History, Play, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ExecutionRecord } from "@/lib/api";
import { computeSnapshotHash, pickRealmColor } from "@/lib/collab/yjs-sanctum";
import {
	formatJudge0MemoryKb,
	formatJudge0TimeSeconds,
	getJudge0StatusBadge,
} from "@/lib/execution/judge0-ui";

interface ExecutionHistoryDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	executions: ExecutionRecord[];
	canExecute: boolean;
	onInspectExecution: (exec: ExecutionRecord, runNumber: number) => void;
	onRerunExecution: (exec: ExecutionRecord) => void;
}

export function ExecutionHistoryDrawer({
	open,
	onOpenChange,
	executions,
	canExecute,
	onInspectExecution,
	onRerunExecution,
}: ExecutionHistoryDrawerProps) {
	const [filterStatus, setFilterStatus] = useState<
		"all" | "success" | "error"
	>("all");
	const [search, setSearch] = useState("");

	const filtered = executions.filter((e) => {
		if (filterStatus !== "all" && e.status !== filterStatus) return false;
		if (search.trim()) {
			const q = search.toLowerCase();
			return (
				e.filePath.toLowerCase().includes(q) ||
				e.language.toLowerCase().includes(q) ||
				e.userName.toLowerCase().includes(q) ||
				(e.judge0Status || "").toLowerCase().includes(q) ||
				e.id.toLowerCase().includes(q)
			);
		}
		return true;
	});

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="w-[calc(100vw-32px)] max-w-2xl border border-[#D4AF37]/45 bg-[#0B0D12]/95 p-5 sm:p-6 text-[#E6DEC8] backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_30px_rgba(212,175,55,0.2)] rounded-2xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2 font-['Cinzel',serif] text-lg font-bold tracking-wide text-[#F4EFE6]">
						<History className="size-5 text-[#D4AF37]" />
						<span>Judge0 Execution Chronicles</span>
					</DialogTitle>
					<DialogDescription className="text-xs text-[#E6DEC8]/70">
						Attributed FIFO Judge0 run ledger — click any chronicle to inspect its output in Terminal UI.
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-wrap items-center gap-2">
					<Input
						placeholder="Filter by file, language, status, or collaborator..."
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="min-w-[180px] flex-1 border-[#D4AF37]/30 bg-[#121620] text-xs text-[#F4EFE6] placeholder:text-[#E6DEC8]/40 focus-visible:border-[#D4AF37]"
					/>
					<div className="flex flex-wrap gap-1.5">
						{(["all", "success", "error"] as const).map((s) => (
							<Button
								key={s}
								size="sm"
								variant={filterStatus === s ? "default" : "outline"}
								onClick={() => setFilterStatus(s)}
								className={
									filterStatus === s
										? "h-8 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] text-[#0B0D12] font-bold text-xs capitalize"
										: "h-8 border-[#D4AF37]/30 bg-[#121620] text-[#E6DEC8] hover:text-[#F0CE68] text-xs capitalize"
								}
							>
								{s}
							</Button>
						))}
					</div>
				</div>

				<div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
					{filtered.length === 0 ? (
						<div className="rounded-xl border border-[#D4AF37]/20 bg-[#121620]/60 p-8 text-center text-xs text-[#E6DEC8]/60">
							No execution chronicles match your filter.
						</div>
					) : (
						filtered.map((exec, idx) => {
							const runNumber = executions.length - executions.indexOf(exec);
							const userColor = pickRealmColor(exec.userName);
							const snapHash = computeSnapshotHash(exec.code || "");
							const badge = getJudge0StatusBadge({
								statusId: exec.judge0StatusId,
								statusDescription: exec.judge0Status,
								exitCode: exec.exitCode,
							});

							return (
								<div
									key={exec.id ?? idx}
									onClick={() => {
										onInspectExecution(exec, runNumber);
										onOpenChange(false);
									}}
									className="cursor-pointer rounded-xl border border-[#D4AF37]/25 bg-[#121620]/85 p-3.5 text-xs space-y-2 transition-colors hover:border-[#D4AF37]/60 hover:bg-[#191E2B]/90"
								>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<div className="flex flex-wrap items-center gap-2 min-w-0">
											{exec.status === "success" ? (
												<CheckCircle2 className="size-4 shrink-0 text-[#34D399]" />
											) : (
												<XCircle className="size-4 shrink-0 text-red-400" />
											)}
											<span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap ${badge.badgeClass}`}>
												#{runNumber} • {badge.label}
											</span>
											<span
												className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap"
												style={{
													borderColor: `${userColor}55`,
													backgroundColor: `${userColor}15`,
													color: userColor,
												}}
											>
												Triggered by: {exec.userName}
											</span>
											<span className="font-mono font-semibold text-[#F4EFE6] truncate">
												{exec.filePath}
											</span>
											<span className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#38BDF8] whitespace-nowrap">
												{exec.language}
											</span>
										</div>

										<div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#E6DEC8]/65">
											<span title="Run ID">{exec.id}</span>
											<span title="Snapshot Hash">#{snapHash}</span>
											<span className="flex items-center gap-1 whitespace-nowrap">
												<Clock className="size-3 text-[#D4AF37]" />
												{formatJudge0TimeSeconds(exec.time, exec.durationMs)}
											</span>
											<span className="flex items-center gap-1 whitespace-nowrap">
												<Cpu className="size-3 text-[#38BDF8]" />
												{formatJudge0MemoryKb(exec.memory)}
											</span>
											<span>
												{new Date(exec.createdAt).toLocaleTimeString("en-US", {
													hour12: false,
												})}
											</span>
										</div>
									</div>

									{(exec.compileOutput || exec.stdout || exec.stderr) && (
										<pre className="max-h-24 overflow-auto rounded-lg border border-[#D4AF37]/15 bg-[#090B10] p-2.5 font-mono text-[11px] text-[#F4EFE6]/90">
											{exec.compileOutput || exec.stderr || exec.stdout}
										</pre>
									)}

									<div
										className="flex flex-wrap justify-end gap-2 pt-1"
										onClick={(e) => e.stopPropagation()}
									>
										<Button
											size="sm"
											variant="outline"
											className="h-7 border-[#D4AF37]/30 bg-[#0B0D12] text-xs text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]"
											onClick={() => {
												onInspectExecution(exec, runNumber);
												onOpenChange(false);
											}}
										>
											View in Terminal
										</Button>
										{canExecute && (
											<Button
												size="sm"
												className="h-7 border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] text-xs font-bold text-[#0B0D12] hover:brightness-110"
												onClick={() => {
													onRerunExecution(exec);
													onOpenChange(false);
												}}
											>
												<Play className="mr-1 size-3 fill-current" />
												Re-run Snapshot
											</Button>
										)}
									</div>
								</div>
							);
						})
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
