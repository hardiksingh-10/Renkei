"use client";

import {
	ArrowDownToLine,
	ArrowUpFromLine,
	Check,
	ExternalLink,
	Eye,
	FolderDown,
	GitBranch,
	GitCommit as GitCommitIcon,
	GitPullRequest,
	KeyRound,
	Link2,
	Minus,
	Plus,
	RefreshCw,
	RotateCcw,
	X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	api,
	type FileNode,
	type ForgeAuthStatus,
	type ForgeProvider,
	type ForgePullRequestSummary,
	type GitCommit,
	type GitDiffResult,
	type GitStatus,
} from "@/lib/api";

interface GitPanelProps {
	projectId: string;
	git: GitStatus | null;
	canManageGit: boolean;
	onFlushUnsavedFiles?: () => Promise<void>;
	onGitUpdated: (git: GitStatus) => void;
	onFilesReplaced?: (files: FileNode[], entryFileId?: string | null) => void;
	onOpenGithubImport?: () => void;
	onOpenGithubPush?: () => void;
}

export function GitPanel({
	projectId,
	git,
	canManageGit,
	onFlushUnsavedFiles,
	onGitUpdated,
	onFilesReplaced,
	onOpenGithubImport,
	onOpenGithubPush,
}: GitPanelProps) {
	const [commitMsg, setCommitMsg] = useState("");
	const [commitError, setCommitError] = useState<string | null>(null);
	const [newBranch, setNewBranch] = useState("");
	const [selectedCommit, setSelectedCommit] = useState<GitCommit | null>(null);
	const [busyAction, setBusyAction] = useState<string | null>(null);

	// Forge connection & auth state
	const activeProvider: ForgeProvider = git?.forge?.provider || "github";
	const [forgeAuth, setForgeAuth] = useState<ForgeAuthStatus | null>(null);
	const [showConnectForm, setShowConnectForm] = useState(false);
	const [remoteInput, setRemoteInput] = useState(
		git?.forge?.fullName || git?.githubRepo || "",
	);
	const [remoteBranchInput, setRemoteBranchInput] = useState(git?.branch || "main");
	const [patInput, setPatInput] = useState("");
	const [providerSelect, setProviderSelect] = useState<ForgeProvider>(activeProvider);

	// Quick diff & Pull Requests state
	const [activeDiff, setActiveDiff] = useState<GitDiffResult | null>(null);
	const [subView, setSubView] = useState<"changes" | "prs">("changes");
	const [pullRequests, setPullRequests] = useState<ForgePullRequestSummary[]>([]);
	const [loadingPrs, setLoadingPrs] = useState(false);
	const [prTitle, setPrTitle] = useState("");
	const [prBase, setPrBase] = useState("main");

	const refreshAuth = useCallback(async () => {
		try {
			await api.syncOAuthCookieToForge().catch(() => null);
			const res = await api.getForgeAuth(providerSelect);
			setForgeAuth(res.auth);
		} catch {
			// Ignore passive auth load failures
		}
	}, [providerSelect]);

	useEffect(() => {
		void refreshAuth();
	}, [refreshAuth]);

	useEffect(() => {
		if (git?.forge?.fullName || git?.githubRepo) {
			setRemoteInput(git.forge?.fullName || git.githubRepo || "");
		}
		if (git?.branch) {
			setRemoteBranchInput(git.branch);
		}
	}, [git?.forge?.fullName, git?.githubRepo, git?.branch]);

	const refreshStatus = async () => {
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
			const res = await api.getGit(projectId);
			onGitUpdated(res.git);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to refresh Git status");
		}
	};

	const loadPullRequests = async () => {
		if (!git?.forge && !git?.githubRepo) return;
		setLoadingPrs(true);
		try {
			const res = await api.listGitPullRequests(projectId);
			setPullRequests(res.pullRequests);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to load Pull Requests");
		} finally {
			setLoadingPrs(false);
		}
	};

	if (!git) {
		return (
			<div className="p-3 text-xs text-[#E6DEC8]/60">Loading Source Control...</div>
		);
	}

	const forgeLink = git.forge?.webBaseUrl || (git.githubRepo ? `https://github.com/${git.githubRepo}` : null);
	const ahead = git.ahead ?? 0;
	const behind = git.behind ?? 0;
	const stagedCount = git.changes.filter((c) => c.staged).length;
	const targetCommitCount = stagedCount > 0 ? stagedCount : git.changes.length;

	const handleStage = async (paths: string[]) => {
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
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
		if (!commitMsg.trim()) {
			setCommitError("Commit message is required.");
			toast.error("Please enter a commit message.");
			return;
		}
		setCommitError(null);
		setBusyAction("commit");
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
			const res = await api.commitGit(projectId, commitMsg.trim());
			onGitUpdated(res.git);
			setCommitMsg("");
			const latestHash = res.git.commits[0]?.hash || "";
			toast.success(
				latestHash ? `Committed (${latestHash}) on ${res.git.branch}` : "Committed changes!",
			);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to commit";
			setCommitError(msg);
			toast.error(msg);
		} finally {
			setBusyAction(null);
		}
	};

	const handleDiscard = async (filePath: string) => {
		setBusyAction(`discard:${filePath}`);
		try {
			const res = await api.discardGitFile(projectId, filePath);
			onGitUpdated(res.git);
			if (onFilesReplaced) onFilesReplaced(res.files);
			if (activeDiff?.path === filePath) setActiveDiff(null);
			toast.success(`Reverted changes in ${filePath}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to discard changes");
		} finally {
			setBusyAction(null);
		}
	};

	const handleViewDiff = async (filePath: string) => {
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
			const res = await api.getGitDiff(projectId, filePath);
			setActiveDiff(res.diff);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to load diff");
		}
	};

	const handleCreateBranch = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!newBranch.trim()) return;
		setBusyAction("branch");
		try {
			const res = await api.createGitBranch(projectId, newBranch);
			onGitUpdated(res.git);
			setNewBranch("");
			toast.success(`Created & switched to branch ${res.git.branch}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to create branch");
		} finally {
			setBusyAction(null);
		}
	};

	const handleCheckout = async (branch: string) => {
		setBusyAction("checkout");
		try {
			const res = await api.checkoutGitBranch(projectId, branch);
			onGitUpdated(res.git);
			toast.success(`Switched to branch ${branch}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to checkout branch");
		} finally {
			setBusyAction(null);
		}
	};

	const handleConnectPat = async () => {
		if (!patInput.trim()) {
			toast.error("Enter a Personal Access Token first.");
			return;
		}
		setBusyAction("auth");
		try {
			const res = await api.connectForgeAuth({
				token: patInput.trim(),
				provider: providerSelect,
			});
			setForgeAuth(res.auth);
			setPatInput("");
			toast.success(`Connected ${res.auth.provider.toUpperCase()} as @${res.auth.username}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Token verification failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handleLinkRemote = async (shouldClone: boolean) => {
		if (!remoteInput.trim()) {
			toast.error("Enter a repository URL or owner/repo slug.");
			return;
		}
		setBusyAction(shouldClone ? "clone" : "link");
		try {
			if (shouldClone) {
				const res = await api.importFromGitForge(projectId, {
					repoInput: remoteInput.trim(),
					branch: remoteBranchInput.trim() || undefined,
					providerHint: providerSelect,
				});
				onGitUpdated(res.git);
				if (onFilesReplaced) onFilesReplaced(res.files, res.entryFileId);
				setShowConnectForm(false);
				toast.success(
					`Cloned ${res.importedCount} files from ${res.git.githubRepo} (${res.git.branch})`,
				);
			} else {
				const res = await api.connectGitRemote(projectId, {
					repoInput: remoteInput.trim(),
					branch: remoteBranchInput.trim() || undefined,
					providerHint: providerSelect,
				});
				onGitUpdated(res.git);
				setShowConnectForm(false);
				toast.success(`Linked remote ${res.git.githubRepo}`);
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Remote link failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handleFetch = async () => {
		setBusyAction("fetch");
		try {
			const res = await api.fetchGitRemote(projectId);
			onGitUpdated(res.git);
			toast.success(
				res.behind > 0
					? `Fetched remote: ${res.behind} new commit(s) available to pull`
					: "Fetched remote: branch is up to date",
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Fetch failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handlePull = async () => {
		setBusyAction("pull");
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
			const res = await api.pullGitRemote(projectId);
			onGitUpdated(res.git);
			if (onFilesReplaced) onFilesReplaced(res.files);
			toast.success(`Pulled ${res.updatedCount} files from ${git.githubRepo} (${git.branch})`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Pull failed");
		} finally {
			setBusyAction(null);
		}
	};

	const handlePush = async () => {
		if (!git.forge && !git.githubRepo) {
			if (onOpenGithubPush) {
				onOpenGithubPush();
			} else {
				setShowConnectForm(true);
				toast.info("Connect a remote repository to push changes.");
			}
			return;
		}
		setBusyAction("push");
		try {
			if (onFlushUnsavedFiles) await onFlushUnsavedFiles();
			const res = await api.pushGitRemote(projectId, {
				...(commitMsg.trim() ? { commitMessage: commitMsg.trim() } : {}),
				branch: git.branch,
			});
			onGitUpdated(res.git);
			setCommitMsg("");
			setCommitError(null);
			toast.success(
				`Pushed ${res.commitSha.slice(0, 7)} to ${res.repoFullName} (${res.branch})`,
			);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Push failed";
			toast.error(msg);
		} finally {
			setBusyAction(null);
		}
	};

	const handleCreatePr = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!prTitle.trim()) {
			toast.error("Pull Request title is required.");
			return;
		}
		setBusyAction("pr");
		try {
			const res = await api.createGitPullRequest(projectId, {
				title: prTitle.trim(),
				head: git.branch,
				base: prBase.trim() || "main",
			});
			setPullRequests((prev) => [res.pullRequest, ...prev]);
			setPrTitle("");
			toast.success(`Opened PR #${res.pullRequest.number}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to create Pull Request");
		} finally {
			setBusyAction(null);
		}
	};

	return (
		<div className="flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-[#121620] p-3 text-xs text-[#E6DEC8]">
			{/* Header */}
			<div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-[#D4AF37]/20 pb-2">
				<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase">
					<GitBranch className="size-3.5 text-[#F97316]" />
					<span>Source Control</span>
				</span>
				<div className="flex items-center gap-1">
					<Button
						size="icon"
						variant="ghost"
						onClick={() => void refreshStatus()}
						className="size-6 text-[#E6DEC8]/70 hover:bg-[#D4AF37]/15 hover:text-[#F0CE68]"
						title="Refresh Working Tree"
					>
						<RefreshCw className="size-3" />
					</Button>
					<Button
						size="icon"
						variant="ghost"
						onClick={() => setShowConnectForm((v) => !v)}
						className="size-6 text-[#E6DEC8]/70 hover:bg-[#D4AF37]/15 hover:text-[#F0CE68]"
						title="Connect Git Forge Remote / Token"
					>
						<Link2 className="size-3.5" />
					</Button>
				</div>
			</div>

			{/* Remote Forge Connection Status Card */}
			<div className="mb-3 rounded-lg border border-[#D4AF37]/25 bg-[#090B10] p-2.5 space-y-2">
				<div className="flex items-center justify-between gap-2">
					<div className="min-w-0">
						{git.forge || git.githubRepo ? (
							<div className="flex items-center gap-1.5 min-w-0">
								<span className="rounded border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-1.5 py-0.2 font-mono text-[9.5px] uppercase text-[#38BDF8] shrink-0">
									{git.forge?.provider || "github"}
								</span>
								<span className="truncate font-mono text-[11px] font-semibold text-[#F4EFE6]">
									{git.forge?.fullName || git.githubRepo}
								</span>
							</div>
						) : (
							<span className="text-[11px] text-[#E6DEC8]/65">
								No remote repository linked
							</span>
						)}
					</div>
					{forgeLink && (
						<a
							href={forgeLink}
							target="_blank"
							rel="noopener noreferrer"
							className="text-[#38BDF8] hover:text-[#F0CE68] shrink-0"
							title="Open repository on Git Forge"
						>
							<ExternalLink className="size-3.5" />
						</a>
					)}
				</div>

				<div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
					<span
						className={
							forgeAuth?.connected
								? "text-[#34D399]"
								: "text-[#F97316]"
						}
					>
						{forgeAuth?.connected
							? `● Connected: @${forgeAuth.username}`
							: "○ Forge Auth: Not connected"}
					</span>
					<div className="flex items-center gap-1.5">
						<span className="rounded border border-[#D4AF37]/30 bg-[#121620] px-1.5 py-0.2 text-[#F0CE68]">
							↑{ahead} ↓{behind}
						</span>
						<button
							type="button"
							onClick={() => setShowConnectForm((v) => !v)}
							className="text-[#38BDF8] hover:underline"
						>
							{showConnectForm ? "Close" : "Configure"}
						</button>
					</div>
				</div>

				{/* Quick Open / Init actions when unlinked */}
				{!(git.forge || git.githubRepo) && !showConnectForm && (
					<div className="flex flex-wrap gap-1.5 pt-0.5">
						{onOpenGithubImport && (
							<Button
								size="sm"
								variant="outline"
								onClick={onOpenGithubImport}
								className="h-6 flex-1 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10px] text-[#38BDF8] hover:border-[#D4AF37]"
							>
								<FolderDown className="mr-1 size-3" />
								Clone from GitHub
							</Button>
						)}
						{canManageGit && !git.initialized && (
							<Button
								size="sm"
								variant="outline"
								onClick={() => {
									void api.initGit(projectId).then((r) => {
										onGitUpdated(r.git);
										toast.success("Initialized Git repository");
									});
								}}
								className="h-6 border-[#D4AF37]/30 bg-[#121620] px-2 text-[10px] text-[#F0CE68]"
							>
								Init Local Git
							</Button>
						)}
					</div>
				)}

				{/* Expandable Connect Remote & Auth Form */}
				{showConnectForm && (
					<div className="min-w-0 space-y-2 border-t border-[#D4AF37]/20 pt-2">
						<div className="flex min-w-0 gap-1.5">
							<select
								value={providerSelect}
								onChange={(e) => setProviderSelect(e.target.value as ForgeProvider)}
								className="shrink-0 rounded border border-[#D4AF37]/30 bg-[#121620] px-1.5 py-1 text-[10.5px] text-[#F4EFE6]"
							>
								<option value="github">GitHub</option>
								<option value="gitlab">GitLab</option>
								<option value="gitea">Gitea</option>
							</select>
							<Input
								placeholder="owner/repo or https://github.com/..."
								value={remoteInput}
								onChange={(e) => setRemoteInput(e.target.value)}
								className="h-7 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#121620] text-[11px]"
							/>
						</div>
						<div className="flex min-w-0 flex-wrap gap-1.5">
							<Input
								placeholder="Branch (e.g. main)"
								value={remoteBranchInput}
								onChange={(e) => setRemoteBranchInput(e.target.value)}
								className="h-7 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#121620] text-[11px]"
							/>
							<Button
								size="sm"
								disabled={busyAction !== null}
								onClick={() => void handleLinkRemote(false)}
								className="h-7 shrink-0 border border-[#D4AF37]/40 bg-[#121620] px-2 text-[10.5px] text-[#F0CE68] hover:bg-[#D4AF37]/15 whitespace-nowrap"
							>
								Link Remote
							</Button>
							<Button
								size="sm"
								disabled={busyAction !== null}
								onClick={() => void handleLinkRemote(true)}
								className="h-7 shrink-0 bg-[#38BDF8] px-2 text-[10.5px] font-semibold text-[#090B10] hover:brightness-110 whitespace-nowrap"
							>
								{busyAction === "clone" ? "Cloning..." : "Clone Files"}
							</Button>
						</div>
						{onOpenGithubImport && (
							<Button
								size="sm"
								variant="outline"
								onClick={onOpenGithubImport}
								className="h-7 w-full border-[#D4AF37]/30 bg-[#121620] text-[10.5px] text-[#38BDF8] hover:border-[#D4AF37]"
							>
								<FolderDown className="mr-1.5 size-3 shrink-0" />
								<span className="truncate">Browse &amp; Clone from GitHub</span>
							</Button>
						)}

						<div className="min-w-0 space-y-1 border-t border-[#D4AF37]/15 pt-2">
							<div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#E6DEC8]/70">
								<span className="flex items-center gap-1 min-w-0 truncate">
									<KeyRound className="size-3 shrink-0 text-[#D4AF37]" />
									<span className="truncate">Personal Access Token ({providerSelect})</span>
								</span>
								{forgeAuth?.connected && (
									<button
										type="button"
										onClick={() => {
											void api.disconnectForgeAuth(providerSelect).then((r) => {
												setForgeAuth(r.auth);
												toast.info("Disconnected Forge token");
											});
										}}
										className="shrink-0 text-red-400 hover:underline"
									>
										Disconnect
									</button>
								)}
							</div>
							<div className="flex min-w-0 gap-1">
								<Input
									type="password"
									placeholder={`Paste ${providerSelect} PAT (repo scope)...`}
									value={patInput}
									onChange={(e) => setPatInput(e.target.value)}
									className="h-7 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#121620] text-[11px]"
								/>
								<Button
									size="sm"
									disabled={busyAction === "auth"}
									onClick={() => void handleConnectPat()}
									className="h-7 shrink-0 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-2.5 text-[10.5px] font-bold text-[#090B10]"
								>
									Connect
								</Button>
							</div>
						</div>
					</div>
				)}
			</div>

			{/* Branch Switcher & Create Branch */}
			<div className="mb-3 min-w-0 space-y-1.5">
				<div className="flex min-w-0 gap-1.5">
					<select
						value={git.branch}
						disabled={!canManageGit || busyAction !== null}
						onChange={(e) => void handleCheckout(e.target.value)}
						className="min-w-0 flex-1 rounded border border-[#D4AF37]/30 bg-[#090B10] px-2 py-1 font-mono text-[11px] text-[#F0CE68]"
					>
						{git.branches.map((b) => (
							<option key={b} value={b} className="bg-[#090B10] text-[#F4EFE6]">
								branch: {b}
							</option>
						))}
					</select>
				</div>
				{canManageGit && (
					<form onSubmit={handleCreateBranch} className="flex min-w-0 gap-1">
						<Input
							placeholder="New branch from current..."
							value={newBranch}
							onChange={(e) => setNewBranch(e.target.value)}
							className="h-7 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#090B10] text-[11px]"
						/>
						<Button
							type="submit"
							size="icon"
							variant="outline"
							disabled={busyAction !== null || !newBranch.trim()}
							className="size-7 shrink-0 border-[#D4AF37]/30 bg-[#090B10]"
							title="Create & Checkout Branch"
						>
							<Plus className="size-3.5" />
						</Button>
					</form>
				)}
			</div>

			{/* Forge Remote Sync Bar (Fetch / Pull / Push) */}
			{canManageGit && (
				<div className="mb-3 grid grid-cols-3 gap-1">
					<Button
						size="sm"
						variant="outline"
						disabled={busyAction !== null || !(git.forge || git.githubRepo)}
						onClick={() => void handleFetch()}
						className="h-7 min-w-0 truncate border-[#D4AF37]/30 bg-[#090B10] px-1.5 text-[10.5px] text-[#E6DEC8] hover:text-[#F0CE68]"
						title="Fetch remote commits & ahead/behind status"
					>
						<RefreshCw className={`mr-1 size-3 shrink-0 ${busyAction === "fetch" ? "animate-spin" : ""}`} />
						<span className="truncate">Fetch</span>
					</Button>
					<Button
						size="sm"
						variant="outline"
						disabled={busyAction !== null || !(git.forge || git.githubRepo)}
						onClick={() => void handlePull()}
						className="h-7 min-w-0 truncate border-[#D4AF37]/30 bg-[#090B10] px-1.5 text-[10.5px] text-[#38BDF8] hover:text-[#F0CE68]"
						title="Pull latest remote changes into workspace"
					>
						<ArrowDownToLine className="mr-1 size-3 shrink-0" />
						<span className="truncate">Pull{behind > 0 ? ` (${behind})` : ""}</span>
					</Button>
					<Button
						size="sm"
						disabled={busyAction !== null}
						onClick={() => void handlePush()}
						className="h-7 min-w-0 truncate bg-gradient-to-r from-[#D4AF37] to-[#F97316] px-1.5 text-[10.5px] font-bold text-[#090B10] hover:brightness-110"
						title="Push commits / changes to remote Git Forge"
					>
						<ArrowUpFromLine className="mr-1 size-3 shrink-0" />
						<span className="truncate">{busyAction === "push" ? "Pushing..." : `Push${ahead > 0 ? ` (${ahead})` : ""}`}</span>
					</Button>
				</div>
			)}

			{/* Sub-view Switcher: Changes vs Pull Requests */}
			<div className="mb-2.5 flex items-center gap-1 rounded-md border border-[#D4AF37]/20 bg-[#090B10] p-0.5 font-mono text-[10px]">
				<button
					type="button"
					onClick={() => setSubView("changes")}
					className={`flex-1 rounded py-1 font-semibold transition-colors ${
						subView === "changes"
							? "bg-[#D4AF37] text-[#090B10]"
							: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
					}`}
				>
					Changes ({git.changes.length})
				</button>
				<button
					type="button"
					onClick={() => {
						setSubView("prs");
						void loadPullRequests();
					}}
					className={`flex-1 flex items-center justify-center gap-1 rounded py-1 font-semibold transition-colors ${
						subView === "prs"
							? "bg-[#D4AF37] text-[#090B10]"
							: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
					}`}
				>
					<GitPullRequest className="size-3" />
					<span>PRs / MRs</span>
				</button>
			</div>

			{subView === "prs" ? (
				<div className="space-y-2.5">
					{!(git.forge || git.githubRepo) ? (
						<div className="rounded-lg border border-[#D4AF37]/20 bg-[#090B10] p-3 text-center text-[11px] text-[#E6DEC8]/60">
							Link a GitHub or GitLab repository to list or create Pull Requests.
						</div>
					) : (
						<>
							{canManageGit && (
								<form onSubmit={handleCreatePr} className="space-y-1.5 rounded-lg border border-[#D4AF37]/25 bg-[#090B10] p-2">
									<Input
										placeholder="Pull Request title..."
										value={prTitle}
										onChange={(e) => setPrTitle(e.target.value)}
										className="h-7 border-[#D4AF37]/25 bg-[#121620] text-[11px]"
									/>
									<div className="flex items-center gap-1.5">
										<span className="font-mono text-[10px] text-[#38BDF8] truncate">
											{git.branch} ➔
										</span>
										<Input
											placeholder="base (main)"
											value={prBase}
											onChange={(e) => setPrBase(e.target.value)}
											className="h-6 w-20 border-[#D4AF37]/25 bg-[#121620] text-[10px]"
										/>
										<Button
											type="submit"
											size="sm"
											disabled={busyAction === "pr"}
											className="h-6 ml-auto bg-[#34D399] px-2 text-[10px] font-bold text-[#090B10]"
										>
											{busyAction === "pr" ? "Opening..." : "Create PR"}
										</Button>
									</div>
								</form>
							)}
							{loadingPrs ? (
								<div className="text-[11px] text-[#E6DEC8]/60">Loading Pull Requests...</div>
							) : pullRequests.length === 0 ? (
								<div className="text-[11px] text-[#E6DEC8]/50">No open Pull Requests found.</div>
							) : (
								<div className="space-y-1.5">
									{pullRequests.map((pr) => (
										<a
											key={pr.number}
											href={pr.htmlUrl}
											target="_blank"
											rel="noopener noreferrer"
											className="block rounded-lg border border-[#D4AF37]/20 bg-[#090B10] p-2 hover:border-[#D4AF37]/50 transition-colors"
										>
											<div className="flex items-center justify-between gap-1">
												<span className="font-semibold text-[#F4EFE6] truncate">
													#{pr.number} {pr.title}
												</span>
												<ExternalLink className="size-3 shrink-0 text-[#38BDF8]" />
											</div>
											<div className="mt-0.5 font-mono text-[10px] text-[#E6DEC8]/60">
												{pr.headBranch} ➔ {pr.baseBranch} • by {pr.author}
											</div>
										</a>
									))}
								</div>
							)}
						</>
					)}
				</div>
			) : (
				<>
					{/* Commit Form */}
					{canManageGit && (
						<form onSubmit={handleCommit} className="mb-3 space-y-1.5">
							<Input
								placeholder="Commit message (required)..."
								value={commitMsg}
								onChange={(e) => {
									setCommitMsg(e.target.value);
									if (commitError) setCommitError(null);
								}}
								className="h-7 border-[#D4AF37]/30 bg-[#090B10] text-xs"
							/>
							{commitError && (
								<div className="text-[10.5px] text-red-400">{commitError}</div>
							)}
							<Button
								type="submit"
								size="sm"
								disabled={busyAction !== null || git.changes.length === 0}
								className="h-7 w-full bg-gradient-to-r from-[#D4AF37] to-[#F97316] font-semibold text-[#0B0D12] hover:brightness-110"
							>
								<Check className="mr-1 size-3.5" />
								{busyAction === "commit"
									? "Committing..."
									: `Commit (${targetCommitCount} file${targetCommitCount === 1 ? "" : "s"})`}
							</Button>
						</form>
					)}

					{/* Working Tree Changes */}
					<div className="mb-4">
						<div className="mb-1.5 flex items-center justify-between">
							<span className="text-[11px] font-semibold text-[#E6DEC8]/75">
								Working Tree ({git.changes.length})
							</span>
							{canManageGit && git.changes.length > 0 && (
								<div className="flex items-center gap-2 text-[10px]">
									<button
										type="button"
										onClick={() => void handleStage(["*"])}
										className="text-[#34D399] hover:underline"
									>
										Stage All
									</button>
									{stagedCount > 0 && (
										<button
											type="button"
											onClick={() => void handleUnstage(["*"])}
											className="text-[#F0CE68] hover:underline"
										>
											Unstage All
										</button>
									)}
								</div>
							)}
						</div>

						{git.changes.length === 0 ? (
							<div className="rounded border border-[#D4AF37]/15 bg-[#090B10]/60 px-2.5 py-2 text-[11px] text-[#E6DEC8]/50">
								Working tree clean.
							</div>
						) : (
							<div className="space-y-1">
								{git.changes.map((c) => {
									const badgeLetter =
										c.status === "renamed"
											? "R"
											: c.status === "added"
												? "U"
												: c.status === "deleted"
													? "D"
													: "M";
									const badgeColor =
										c.status === "added"
											? "text-[#34D399]"
											: c.status === "deleted"
												? "text-red-400"
												: c.status === "renamed"
													? "text-[#38BDF8]"
													: "text-[#F0CE68]";

									return (
										<div
											key={c.path}
											className="flex items-center justify-between gap-1 rounded border border-[#D4AF37]/20 bg-[#090B10]/80 px-2 py-1"
										>
											<span
												className="truncate font-mono text-[11px]"
												title={
													c.oldPath
														? `${c.oldPath} -> ${c.path}`
														: c.path
												}
											>
												<span className={`mr-1.5 font-bold ${badgeColor}`}>
													{badgeLetter}
												</span>
												{c.oldPath ? `${c.oldPath} ➔ ${c.path}` : c.path}
											</span>
											<div className="flex items-center gap-0.5 shrink-0">
												<button
													type="button"
													title="View Quick Diff"
													onClick={() => void handleViewDiff(c.path)}
													className="rounded p-1 text-[#E6DEC8]/60 hover:bg-[#191E2B] hover:text-[#38BDF8]"
												>
													<Eye className="size-3" />
												</button>
												{canManageGit && (
													<>
														<button
															type="button"
															title="Discard / Revert Changes"
															onClick={() => void handleDiscard(c.path)}
															className="rounded p-1 text-[#E6DEC8]/60 hover:bg-[#191E2B] hover:text-red-400"
														>
															<RotateCcw className="size-3" />
														</button>
														<button
															type="button"
															title={c.staged ? "Unstage file" : "Stage file"}
															onClick={() =>
																void (c.staged
																	? handleUnstage([c.path])
																	: handleStage([c.path]))
															}
															className="rounded p-1 text-[#E6DEC8]/70 hover:bg-[#191E2B] hover:text-white"
														>
															{c.staged ? (
																<Minus className="size-3 text-[#F0CE68]" />
															) : (
																<Plus className="size-3 text-[#34D399]" />
															)}
														</button>
													</>
												)}
											</div>
										</div>
									);
								})}
							</div>
						)}
					</div>

					{/* Quick Diff Preview */}
					{activeDiff && (
						<div className="mb-4 rounded-lg border border-[#38BDF8]/35 bg-[#090B10] p-2">
							<div className="mb-1.5 flex items-center justify-between border-b border-[#D4AF37]/15 pb-1">
								<span className="truncate font-mono text-[10.5px] font-semibold text-[#38BDF8]">
									Diff: {activeDiff.path}
								</span>
								<button
									type="button"
									onClick={() => setActiveDiff(null)}
									className="text-[#E6DEC8]/60 hover:text-white"
								>
									<X className="size-3.5" />
								</button>
							</div>
							<div className="max-h-40 overflow-auto font-mono text-[10px] leading-relaxed">
								{activeDiff.lines.slice(0, 120).map((ln, idx) => (
									<div
										key={idx}
										className={`px-1.5 whitespace-pre ${
											ln.type === "add"
												? "bg-[#34D399]/15 text-[#34D399]"
												: ln.type === "del"
													? "bg-red-500/15 text-red-400"
													: "text-[#E6DEC8]/65"
										}`}
									>
										{ln.type === "add" ? "+ " : ln.type === "del" ? "- " : "  "}
										{ln.text}
									</div>
								))}
							</div>
						</div>
					)}

					{/* Recent Commits */}
					<div>
						<div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#E6DEC8]/75">
							<GitCommitIcon className="size-3.5 text-[#D4AF37]" />
							<span>Recent Commits ({git.commits.length})</span>
						</div>
						<div className="space-y-1.5">
							{git.commits.map((commit) => (
								<div
									key={`${commit.hash}-${commit.timestamp}`}
									className="rounded border border-[#D4AF37]/20 bg-[#090B10]/70 p-2"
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
										<div className="font-medium text-[#F4EFE6] truncate">
											{commit.message}
										</div>
										<div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[#E6DEC8]/60">
											<span className="truncate">
												{commit.authorName} •{" "}
												{new Date(commit.timestamp).toLocaleTimeString("en-US", {
													hour12: false,
												})}
											</span>
											<span className="flex items-center gap-1 font-mono text-[#38BDF8] shrink-0">
												{commit.hash}
												{commit.remoteUrl && (
													<a
														href={commit.remoteUrl}
														target="_blank"
														rel="noopener noreferrer"
														onClick={(e) => e.stopPropagation()}
														className="text-[#F0CE68] hover:underline"
														title="View commit on remote Forge"
													>
														<ExternalLink className="size-2.5" />
													</a>
												)}
											</span>
										</div>
									</button>

									{selectedCommit?.hash === commit.hash && (
										<div className="mt-2 space-y-1 border-t border-[#D4AF37]/15 pt-1.5">
											{commit.files.map((f) => (
												<div
													key={f.path}
													className="font-mono text-[10px] text-[#E6DEC8]/75"
												>
													• [{f.status}] {f.path}
												</div>
											))}
										</div>
									)}
								</div>
							))}
						</div>
					</div>
				</>
			)}
		</div>
	);
}
