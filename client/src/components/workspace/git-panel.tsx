"use client";

import {
	Check,
	GitBranch,
	GitCommit as GitCommitIcon,
	Minus,
	Plus,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type GitCommit, type GitStatus } from "@/lib/api";

interface GitPanelProps {
	projectId: string;
	git: GitStatus | null;
	canManageGit: boolean;
	onGitUpdated: (git: GitStatus) => void;
}

export function GitPanel({
	projectId,
	git,
	canManageGit,
	onGitUpdated,
}: GitPanelProps) {
	const [commitMsg, setCommitMsg] = useState("");
	const [newBranch, setNewBranch] = useState("");
	const [selectedCommit, setSelectedCommit] = useState<GitCommit | null>(null);
	const [busy, setBusy] = useState(false);

	if (!git) {
		return (
			<div className="p-3 text-xs text-slate-400">Loading Git status...</div>
		);
	}

	const handleStage = async (paths: string[]) => {
		try {
			const res = await api.stageGit(projectId, paths);
			onGitUpdated(res.git);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to stage");
		}
	};

	const handleUnstage = async (paths: string[]) => {
		try {
			const res = await api.unstageGit(projectId, paths);
			onGitUpdated(res.git);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to unstage");
		}
	};

	const handleCommit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!commitMsg.trim()) return;
		setBusy(true);
		try {
			const res = await api.commitGit(projectId, commitMsg);
			onGitUpdated(res.git);
			setCommitMsg("");
			toast.success("Committed changes!");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to commit");
		} finally {
			setBusy(false);
		}
	};

	const handleCreateBranch = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!newBranch.trim()) return;
		try {
			const res = await api.createGitBranch(projectId, newBranch);
			onGitUpdated(res.git);
			setNewBranch("");
			toast.success(`Switched to branch ${res.git.branch}`);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to create branch",
			);
		}
	};

	const handleCheckout = async (branch: string) => {
		try {
			const res = await api.checkoutGitBranch(projectId, branch);
			onGitUpdated(res.git);
			toast.success(`Switched to ${branch}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to checkout");
		}
	};

	return (
		<div className="flex h-full flex-col overflow-y-auto p-3 text-xs text-[#E6DEC8] bg-[#121620]">
			<div className="mb-3 flex items-center justify-between border-b border-[#D4AF37]/20 pb-2">
				<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F97316] uppercase">
					<GitBranch className="size-3.5 text-[#F97316]" />
					Hephaestus Git Forge ✦
				</span>
				<span className="rounded border border-[#D4AF37]/35 bg-[#D4AF37]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#F0CE68]">
					{git.branch}
				</span>
			</div>

			{/* Branch Switcher */}
			<div className="mb-3 space-y-1.5">
				<select
					value={git.branch}
					disabled={!canManageGit}
					onChange={(e) => void handleCheckout(e.target.value)}
					className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
				>
					{git.branches.map((b) => (
						<option key={b} value={b}>
							branch: {b}
						</option>
					))}
				</select>
				{canManageGit && (
					<form onSubmit={handleCreateBranch} className="flex gap-1">
						<Input
							placeholder="New branch name..."
							value={newBranch}
							onChange={(e) => setNewBranch(e.target.value)}
							className="h-7 border-slate-700 bg-slate-900 text-xs"
						/>
						<Button
							type="submit"
							size="icon"
							variant="outline"
							className="size-7 shrink-0 border-slate-700"
							title="Create & Checkout Branch"
						>
							<Plus className="size-3.5" />
						</Button>
					</form>
				)}
			</div>

			{/* Commit Form */}
			{canManageGit && (
				<form onSubmit={handleCommit} className="mb-3 space-y-1.5">
					<Input
						placeholder="Commit message..."
						value={commitMsg}
						onChange={(e) => setCommitMsg(e.target.value)}
						className="h-7 border-slate-700 bg-slate-900 text-xs"
					/>
					<Button
						type="submit"
						size="sm"
						disabled={busy || git.changes.length === 0}
						className="h-7 w-full bg-gradient-to-r from-[#D4AF37] to-[#F97316] font-['Cinzel',serif] font-bold text-[#0B0D12] hover:brightness-110 shadow-sm"
					>
						<Check className="mr-1 size-3.5" />
						Seal In Forge ({git.stagedFiles.length || git.changes.length} file
						{(git.stagedFiles.length || git.changes.length) === 1 ? "" : "s"})
					</Button>
				</form>
			)}

			{/* Working Changes */}
			<div className="mb-4">
				<div className="mb-1 text-[11px] font-semibold text-slate-400">
					Changes ({git.changes.length})
				</div>
				{git.changes.length === 0 ? (
					<div className="text-[11px] text-slate-500">Working tree clean.</div>
				) : (
					<div className="space-y-1">
						{git.changes.map((c) => (
							<div
								key={c.path}
								className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/50 px-2 py-1"
							>
								<span className="truncate font-mono text-[11px]">
									<span
										className={`mr-1.5 font-bold ${
											c.status === "added"
												? "text-emerald-400"
												: c.status === "deleted"
													? "text-red-400"
													: "text-amber-400"
										}`}
									>
										{c.status[0]?.toUpperCase()}
									</span>
									{c.path}
								</span>
								{canManageGit && (
									<button
										type="button"
										title={c.staged ? "Unstage" : "Stage"}
										onClick={() =>
											void (c.staged
												? handleUnstage([c.path])
												: handleStage([c.path]))
										}
										className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
									>
										{c.staged ? (
											<Minus className="size-3 text-amber-300" />
										) : (
											<Plus className="size-3 text-emerald-300" />
										)}
									</button>
								)}
							</div>
						))}
					</div>
				)}
			</div>

			{/* Commit History */}
			<div>
				<div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
					<GitCommitIcon className="size-3.5" />
					Commits ({git.commits.length})
				</div>
				<div className="space-y-1.5">
					{git.commits.map((commit) => (
						<div
							key={commit.hash}
							className="rounded border border-slate-800 bg-slate-900/40 p-2"
						>
							<button
								type="button"
								onClick={() =>
									setSelectedCommit(
										selectedCommit?.hash === commit.hash ? null : commit,
									)
								}
								className="w-full text-left"
							>
								<div className="font-medium text-white">{commit.message}</div>
								<div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
									<span>{commit.authorName}</span>
									<span className="font-mono text-cyan-300">{commit.hash}</span>
								</div>
							</button>

							{selectedCommit?.hash === commit.hash && (
								<div className="mt-2 space-y-1 border-t border-slate-800 pt-1.5">
									{commit.files.map((f) => (
										<div key={f.path} className="font-mono text-[10px]">
											<div className="text-slate-300">
												[{f.status}] {f.path}
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
