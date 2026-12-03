"use client";

import {
	CheckCircle2,
	Clock,
	Cpu,
	History,
	Keyboard,
	Play,
	Terminal as TerminalIcon,
	Trash2,
	XCircle,
} from "lucide-react";
import type React from "react";
import { RunQueueBar } from "@/components/execution/run-queue-bar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ExecutionRecord } from "@/lib/api";
import { pickRealmColor } from "@/lib/collab/yjs-sanctum";
import {
	formatJudge0MemoryKb,
	formatJudge0TimeSeconds,
	getJudge0StatusBadge,
} from "@/lib/execution/judge0-ui";
import type { RunQueueSnapshot } from "@/lib/execution/run-queue";

export type ExecutionDockTab = "results" | "stdin" | "history";

export interface DockTerminalLog {
	id: string;
	kind: "info" | "output" | "error" | "command";
	header?: string;
	text: string;
}

interface ExecutionResultsDockProps {
	activeTab: ExecutionDockTab;
	onTabChange: (tab: ExecutionDockTab) => void;
	queueSnapshot: RunQueueSnapshot;
	selectedExecution: ExecutionRecord | null;
	executions: ExecutionRecord[];
	terminalLogs: DockTerminalLog[];
	terminalCmd: string;
	onTerminalCmdChange: (cmd: string) => void;
	onTerminalSubmit: (e: React.FormEvent) => void;
	stdinInput: string;
	onStdinChange: (val: string) => void;
	cursorPos: { line: number; column: number };
	canExecute: boolean;
	onClearAll: () => void;
	onSelectExecution: (exec: ExecutionRecord, runNumber: number) => void;
	onRerunExecution: (exec: ExecutionRecord) => void;
}

export function ExecutionResultsDock({
	activeTab,
	onTabChange,
	queueSnapshot,
	selectedExecution,
	executions,
	terminalLogs,
	terminalCmd,
	onTerminalCmdChange,
	onTerminalSubmit,
	stdinInput,
	onStdinChange,
	cursorPos,
	canExecute,
	onClearAll,
	onSelectExecution,
	onRerunExecution,
}: ExecutionResultsDockProps) {
	const selectedBadge = selectedExecution
		? getJudge0StatusBadge({
				statusId: selectedExecution.judge0StatusId,
				statusDescription: selectedExecution.judge0Status,
				exitCode: selectedExecution.exitCode,
			})
		: null;

	const selectedColor = selectedExecution
		? pickRealmColor(selectedExecution.userName)
		: "#D4AF37";

	return (
		<div className="flex h-full flex-col bg-[#0B0D12] text-[#F4EFE6]">
			{/* Top Dock Header & Tabs */}
			<div className="flex flex-wrap min-h-9 shrink-0 items-center justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#121620] px-3 py-1">
				<div className="flex flex-wrap items-center gap-2 min-w-0">
					<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase whitespace-nowrap">
						<TerminalIcon className="size-3.5 text-[#D4AF37]" />
						<span>EXECUTION ➔ RESULTS</span>
					</span>

					<span className="hidden sm:inline-flex items-center rounded border border-[#D4AF37]/30 bg-[#090B10] px-1.5 py-0.5 font-mono text-[10px] text-[#D4AF37] whitespace-nowrap">
						Judge0 Engine
					</span>

					<div className="flex flex-wrap items-center gap-1 rounded-md border border-[#D4AF37]/25 bg-[#090B10] p-0.5">
						<button
							type="button"
							onClick={() => onTabChange("results")}
							className={`flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition-colors ${
								activeTab === "results"
									? "bg-[#D4AF37] text-[#090B10]"
									: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
							}`}
						>
							<TerminalIcon className="size-3" />
							<span>Terminal &amp; Results</span>
						</button>

						<button
							type="button"
							onClick={() => onTabChange("stdin")}
							className={`flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition-colors ${
								activeTab === "stdin"
									? "bg-[#D4AF37] text-[#090B10]"
									: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
							}`}
						>
							<Keyboard className="size-3" />
							<span>stdin Input</span>
							{stdinInput.length > 0 && (
								<span
									className={`ml-0.5 inline-block size-1.5 rounded-full ${
										activeTab === "stdin" ? "bg-[#090B10]" : "bg-[#34D399]"
									}`}
								/>
							)}
						</button>

						<button
							type="button"
							onClick={() => onTabChange("history")}
							className={`flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap transition-colors ${
								activeTab === "history"
									? "bg-[#D4AF37] text-[#090B10]"
									: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
							}`}
						>
							<History className="size-3" />
							<span>History ({executions.length})</span>
						</button>
					</div>
				</div>

				<div className="flex items-center gap-2.5 text-[11px] text-[#E6DEC8]/60 shrink-0">
					<span className="font-mono whitespace-nowrap">
						Ln {cursorPos.line}, Col {cursorPos.column}
					</span>
					<Button
						size="sm"
						variant="ghost"
						className="h-6 px-2 text-[11px] font-mono text-[#D4AF37] hover:bg-[#D4AF37]/10 hover:text-[#F0CE68] whitespace-nowrap"
						onClick={onClearAll}
					>
						<Trash2 className="mr-1 size-3" />
						Clear
					</Button>
				</div>
			</div>

			{/* FIFO Queue & Latest Attribution Bar */}
			<RunQueueBar snapshot={queueSnapshot} />

			{/* Tab Body */}
			{activeTab === "stdin" ? (
				<div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3 font-mono text-xs">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="text-[11px] text-[#E6DEC8]/80">
							Standard Input (<code className="text-[#F0CE68]">stdin</code>) sent as UTF-8 Base64 to Judge0 on next run.
						</div>
						{stdinInput.length > 0 && (
							<Button
								size="sm"
								variant="outline"
								onClick={() => onStdinChange("")}
								className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10px] text-[#E6DEC8] hover:text-[#F0CE68]"
							>
								Clear stdin ({stdinInput.length} chars)
							</Button>
						)}
					</div>
					<Textarea
						value={stdinInput}
						onChange={(e) => onStdinChange(e.target.value)}
						placeholder="Enter program stdin here (one input per line, e.g. 42)..."
						className="flex-1 min-h-[100px] resize-none border-[#D4AF37]/30 bg-[#090B10] font-mono text-xs text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37]"
					/>
				</div>
			) : activeTab === "history" ? (
				<div className="flex-1 space-y-2 overflow-y-auto p-3 font-mono text-xs">
					{executions.length === 0 ? (
						<div className="rounded-lg border border-[#D4AF37]/20 bg-[#121620]/60 p-6 text-center text-xs text-[#E6DEC8]/60">
							No Judge0 runs recorded yet. Click <strong className="text-[#F0CE68]">IGNITE</strong> to execute code.
						</div>
					) : (
						executions.map((exec, index) => {
							const runNumber = executions.length - index;
							const userColor = pickRealmColor(exec.userName);
							const badge = getJudge0StatusBadge({
								statusId: exec.judge0StatusId,
								statusDescription: exec.judge0Status,
								exitCode: exec.exitCode,
							});
							const isSelected = selectedExecution?.id === exec.id;

							return (
								<div
									key={exec.id ?? index}
									onClick={() => {
										onSelectExecution(exec, runNumber);
										onTabChange("results");
									}}
									className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
										isSelected
											? "border-[#D4AF37]/70 bg-[#191E2B]"
											: "border-[#D4AF37]/20 bg-[#121620]/80 hover:border-[#D4AF37]/45 hover:bg-[#191E2B]/70"
									}`}
								>
									<div className="flex flex-wrap items-center gap-2 min-w-0">
										{exec.status === "success" ? (
											<CheckCircle2 className="size-3.5 shrink-0 text-[#34D399]" />
										) : (
											<XCircle className="size-3.5 shrink-0 text-red-400" />
										)}
										<span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${badge.badgeClass}`}>
											#{runNumber} • {badge.label}
										</span>
										<span
											className="rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap"
											style={{
												borderColor: `${userColor}55`,
												backgroundColor: `${userColor}15`,
												color: userColor,
											}}
										>
											{exec.userName}
										</span>
										<span className="truncate font-semibold text-[#F4EFE6]">
											{exec.filePath}
										</span>
										<span className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-1.5 py-0.5 text-[10px] text-[#38BDF8] whitespace-nowrap">
											{exec.language}
										</span>
									</div>

									<div
										className="flex flex-wrap items-center gap-2.5 text-[10px] text-[#E6DEC8]/70 shrink-0"
										onClick={(e) => e.stopPropagation()}
									>
										<span className="text-[#E6DEC8]/50">{exec.id}</span>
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
										{canExecute && (
											<Button
												size="sm"
												variant="outline"
												className="h-6 border-[#D4AF37]/40 bg-[#090B10] px-2 text-[10px] text-[#F0CE68] hover:bg-[#D4AF37] hover:text-[#090B10]"
												onClick={() => onRerunExecution(exec)}
											>
												<Play className="mr-1 size-2.5 fill-current" />
												Re-run
											</Button>
										)}
									</div>
								</div>
							);
						})
					)}
				</div>
			) : (
				<>
					{/* Active Judge0 Execution Response Card + Terminal Stream */}
					<div className="flex-1 space-y-2.5 overflow-y-auto p-3 font-mono text-xs">
						{selectedExecution && selectedBadge && (
							<div className="rounded-xl border border-[#D4AF37]/30 bg-[#121620]/90 p-3 space-y-2">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="flex flex-wrap items-center gap-2 min-w-0">
										<span className={`rounded border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${selectedBadge.badgeClass}`}>
											{selectedBadge.label}
										</span>
										<span
											className="rounded border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap"
											style={{
												borderColor: `${selectedColor}55`,
												backgroundColor: `${selectedColor}15`,
												color: selectedColor,
											}}
										>
											Output by: {selectedExecution.userName}
										</span>
										<span className="text-[11px] font-semibold text-[#F4EFE6] truncate">
											{selectedExecution.filePath} ({selectedExecution.language})
										</span>
										{selectedExecution.docVersion !== undefined && (
											<span className="rounded border border-[#D4AF37]/25 bg-[#090B10] px-1.5 py-0.5 text-[10px] text-[#E6DEC8]/75">
												doc v{selectedExecution.docVersion}
											</span>
										)}
									</div>

									<div className="flex flex-wrap items-center gap-2.5 text-[10px] text-[#E6DEC8]/80">
										<span className="flex items-center gap-1 whitespace-nowrap">
											<Clock className="size-3 text-[#D4AF37]" />
											{formatJudge0TimeSeconds(selectedExecution.time, selectedExecution.durationMs)}
										</span>
										<span className="flex items-center gap-1 whitespace-nowrap">
											<Cpu className="size-3 text-[#38BDF8]" />
											{formatJudge0MemoryKb(selectedExecution.memory)}
										</span>
										<span className="rounded border border-[#D4AF37]/20 bg-[#090B10] px-1.5 py-0.5 text-[#D4AF37]">
											{selectedExecution.provider || "judge0"}
										</span>
										<span className="text-[#E6DEC8]/50">{selectedExecution.id}</span>
									</div>
								</div>

								{selectedExecution.compileOutput && (
									<div className="whitespace-pre-wrap break-all rounded-lg border-l-2 border-[#F97316] bg-[#090B10] p-2 text-[11px] text-[#FDBA74]">
										<div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F97316]">
											compile_output
										</div>
										{selectedExecution.compileOutput}
									</div>
								)}

								{selectedExecution.stdout && (
									<div className="whitespace-pre-wrap break-all rounded-lg border border-[#D4AF37]/15 bg-[#090B10] p-2 text-[11px] text-[#F4EFE6]">
										<div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#34D399]">
											stdout
										</div>
										{selectedExecution.stdout}
									</div>
								)}

								{selectedExecution.stderr && (
									<div className="whitespace-pre-wrap break-all rounded-lg border-l-2 border-red-500 bg-[#090B10] p-2 text-[11px] text-red-400">
										<div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
											stderr
										</div>
										{selectedExecution.stderr}
									</div>
								)}

								{!selectedExecution.compileOutput &&
									!selectedExecution.stdout &&
									!selectedExecution.stderr && (
										<div className="rounded-lg border border-[#D4AF37]/15 bg-[#090B10] p-2 text-[11px] text-[#E6DEC8]/60">
											(Execution completed with empty stdout — exit {selectedExecution.exitCode})
										</div>
									)}
							</div>
						)}

						{/* Scrollable Terminal Log Stream */}
						<div className="space-y-1.5">
							{terminalLogs.map((log) => (
								<div key={log.id} className="whitespace-pre-wrap">
									{log.header && (
										<div className="text-[11px] text-[#38BDF8]">{log.header}</div>
									)}
									<div
										className={
											log.kind === "error"
												? "text-[#F87171]"
												: log.kind === "command"
													? "text-[#F0CE68]"
													: log.kind === "info"
														? "text-[#E6DEC8]/60"
														: "text-[#F4EFE6]"
										}
									>
										{log.text}
									</div>
								</div>
							))}
						</div>
					</div>

					{/* Interactive Terminal Command Prompt */}
					<form
						onSubmit={onTerminalSubmit}
						className="flex items-center gap-2 border-t border-[#D4AF37]/20 bg-[#121620]/60 px-3 py-1.5 font-mono text-xs"
					>
						<span className="font-bold text-[#D4AF37] whitespace-nowrap">
							✦ olympus@renkei ~ $
						</span>
						<input
							value={terminalCmd}
							onChange={(e) => onTerminalCmdChange(e.target.value)}
							placeholder="Type command (help, ls, run, env, git status, clear)..."
							className="flex-1 bg-transparent text-[#F4EFE6] outline-none placeholder:text-[#E6DEC8]/30"
						/>
					</form>
				</>
			)}
		</div>
	);
}

