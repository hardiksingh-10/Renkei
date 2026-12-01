"use client";

import { AlertTriangle, Bug, Eye, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DebugState } from "@/lib/api";

interface DebugPanelProps {
	debugState: DebugState;
	onToggleBreakpoint: (filePath: string, line: number) => void;
	onAddWatch: (expression: string) => void;
	onRemoveWatch: (watchId: string) => void;
	onClearError: () => void;
	onJumpToLine: (filePath: string, line: number) => void;
}

export function DebugPanel({
	debugState,
	onToggleBreakpoint,
	onAddWatch,
	onRemoveWatch,
	onClearError,
	onJumpToLine,
}: DebugPanelProps) {
	const [watchExpr, setWatchExpr] = useState("");

	const handleAddWatch = (e: React.FormEvent) => {
		e.preventDefault();
		if (!watchExpr.trim()) return;
		onAddWatch(watchExpr.trim());
		setWatchExpr("");
	};

	const breakpointEntries = Object.entries(debugState.breakpoints).filter(
		([, lines]) => lines.length > 0,
	);

	return (
		<div className="flex h-full flex-col overflow-y-auto p-3 text-xs text-[#E6DEC8] bg-[#121620]">
			<div className="mb-3 flex items-center gap-1.5 border-b border-[#D4AF37]/20 pb-2 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase">
				<Bug className="size-3.5 text-[#D4AF37]" />
				Olympian Debugger ✦
			</div>

			{/* Active Error / Stack Trace */}
			{debugState.activeError && (
				<div className="mb-4 rounded-lg border border-red-500/35 bg-red-500/10 p-2.5">
					<div className="flex items-center justify-between">
						<span className="flex items-center gap-1 font-semibold text-red-300">
							<AlertTriangle className="size-3.5" />
							Runtime Diagnostic
						</span>
						<button
							type="button"
							onClick={onClearError}
							className="text-slate-400 hover:text-white"
						>
							<X className="size-3.5" />
						</button>
					</div>
					<div className="mt-1 font-mono text-[11px] text-red-200">
						{debugState.activeError.message}
					</div>
					<button
						type="button"
						onClick={() =>
							onJumpToLine(
								debugState.activeError!.filePath,
								debugState.activeError!.line || 1,
							)
						}
						className="mt-1 text-[11px] text-cyan-300 hover:underline"
					>
						Jump to {debugState.activeError.filePath}:
						{debugState.activeError.line || 1}
					</button>
					{debugState.activeError.stack && (
						<pre className="mt-1.5 max-h-24 overflow-auto rounded bg-black/40 p-1.5 font-mono text-[10px] text-red-200/80">
							{debugState.activeError.stack}
						</pre>
					)}
				</div>
			)}

			{/* Watch Expressions */}
			<div className="mb-4">
				<div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
					<Eye className="size-3.5" />
					Shared Watch Expressions
				</div>
				<form onSubmit={handleAddWatch} className="mb-2 flex gap-1">
					<Input
						placeholder="e.g. user.role"
						value={watchExpr}
						onChange={(e) => setWatchExpr(e.target.value)}
						className="h-7 border-slate-700 bg-slate-900 text-xs"
					/>
					<Button
						type="submit"
						size="icon"
						className="size-7 shrink-0 bg-cyan-400 text-slate-950"
					>
						<Plus className="size-3.5" />
					</Button>
				</form>
				<div className="space-y-1">
					{debugState.watchExpressions.length === 0 ? (
						<div className="text-[11px] text-slate-500">
							No watch expressions yet.
						</div>
					) : (
						debugState.watchExpressions.map((w) => (
							<div
								key={w.id}
								className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/60 px-2 py-1 font-mono text-[11px]"
							>
								<span className="truncate text-cyan-200">
									{w.expression} ={" "}
									<span className="text-slate-400">{w.value}</span>
								</span>
								<button
									type="button"
									onClick={() => onRemoveWatch(w.id)}
									className="ml-1 text-slate-500 hover:text-red-400"
								>
									<Trash2 className="size-3" />
								</button>
							</div>
						))
					)}
				</div>
			</div>

			{/* Breakpoints */}
			<div>
				<div className="mb-1.5 text-[11px] font-semibold text-slate-400">
					Shared Breakpoints
				</div>
				<p className="mb-2 text-[11px] text-slate-500">
					Click the editor line-number gutter to toggle breakpoints for all
					collaborators.
				</p>
				{breakpointEntries.length === 0 ? (
					<div className="text-[11px] text-slate-500">
						No active breakpoints.
					</div>
				) : (
					<div className="space-y-1.5">
						{breakpointEntries.map(([filePath, lines]) =>
							lines.map((line) => (
								<div
									key={`${filePath}:${line}`}
									className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/60 px-2 py-1 font-mono text-[11px]"
								>
									<button
										type="button"
										onClick={() => onJumpToLine(filePath, line)}
										className="flex items-center gap-1.5 truncate text-left hover:text-cyan-300"
									>
										<span className="size-2 rounded-full bg-red-500" />
										<span className="truncate">
											{filePath}:{line}
										</span>
									</button>
									<button
										type="button"
										onClick={() => onToggleBreakpoint(filePath, line)}
										className="text-slate-500 hover:text-red-400"
									>
										<X className="size-3" />
									</button>
								</div>
							)),
						)}
					</div>
				)}
			</div>
		</div>
	);
}
