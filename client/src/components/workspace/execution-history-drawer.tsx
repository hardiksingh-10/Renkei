"use client";

import { CheckCircle2, Clock, History, Play, XCircle } from "lucide-react";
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

interface ExecutionHistoryDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	executions: ExecutionRecord[];
	canExecute: boolean;
	onInspectExecution: (exec: ExecutionRecord) => void;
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
				e.userName.toLowerCase().includes(q)
			);
		}
		return true;
	});

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-2xl border-cyan-400/25 bg-slate-950 text-slate-100">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<History className="size-5 text-cyan-400" />
						Execution History
					</DialogTitle>
					<DialogDescription className="text-slate-400">
						Inspect past code runs, outputs, errors, and re-run snippets.
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-wrap items-center gap-2">
					<Input
						placeholder="Filter by file, language, or user..."
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="flex-1 border-slate-700 bg-slate-900 text-xs"
					/>
					<div className="flex gap-1">
						{(["all", "success", "error"] as const).map((s) => (
							<Button
								key={s}
								size="sm"
								variant={filterStatus === s ? "default" : "outline"}
								onClick={() => setFilterStatus(s)}
								className={
									filterStatus === s
										? "bg-cyan-400 text-slate-950"
										: "border-slate-700 text-xs"
								}
							>
								{s}
							</Button>
						))}
					</div>
				</div>

				<div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
					{filtered.length === 0 ? (
						<div className="rounded-lg border border-slate-800 p-8 text-center text-xs text-slate-400">
							No execution records match your filter.
						</div>
					) : (
						filtered.map((exec) => (
							<div
								key={exec.id}
								className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs"
							>
								<div className="flex items-center justify-between gap-2">
									<div className="flex items-center gap-2">
										{exec.status === "success" ? (
											<CheckCircle2 className="size-4 text-emerald-400" />
										) : (
											<XCircle className="size-4 text-red-400" />
										)}
										<span className="font-mono font-semibold text-white">
											{exec.filePath}
										</span>
										<span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
											{exec.language}
										</span>
									</div>
									<div className="flex items-center gap-2 text-[11px] text-slate-400">
										<span className="flex items-center gap-1">
											<Clock className="size-3" />
											{exec.durationMs}ms
										</span>
										<span>• {exec.userName}</span>
										<span>
											• {new Date(exec.createdAt).toLocaleTimeString()}
										</span>
									</div>
								</div>

								{(exec.stdout || exec.stderr) && (
									<pre className="mt-2 max-h-24 overflow-auto rounded bg-black/50 p-2 font-mono text-[11px] text-slate-300">
										{exec.stderr ? exec.stderr : exec.stdout}
									</pre>
								)}

								<div className="mt-2 flex justify-end gap-2">
									<Button
										size="sm"
										variant="outline"
										className="h-7 border-slate-700 text-xs"
										onClick={() => {
											onInspectExecution(exec);
											onOpenChange(false);
										}}
									>
										View in Terminal
									</Button>
									{canExecute && (
										<Button
											size="sm"
											className="h-7 bg-cyan-500/20 text-xs text-cyan-200 hover:bg-cyan-500/30"
											onClick={() => {
												onRerunExecution(exec);
												onOpenChange(false);
											}}
										>
											<Play className="mr-1 size-3" />
											Re-run
										</Button>
									)}
								</div>
							</div>
						))
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
