/**
 * Push / Save to GitHub dialog component.
 * In Workspace mode (`projectId` provided): flushes unsaved edits, commits pending changes cleanly,
 * pushes atomically to linked/selected/newly-created GitHub repo & branch, and shows SHA + link confirmation.
 * Preserves legacy single-file SaveToGithubDialog behavior when used in Instant Room mode.
 */

import * as Form from "@radix-ui/react-form";
import type * as monaco from "monaco-editor";
import {
	CheckCircle2,
	ExternalLink,
	GitBranch,
	KeyRound,
	UploadCloud,
} from "lucide-react";
import { forwardRef, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { RepoBrowser } from "@/components/repo-browser";
import {
	type ExtendedTreeDataItem,
	itemType,
} from "@/components/repo-browser/types/tree";
import { ResponsiveDialog } from "@/components/shared/dialog/components/responsive-dialog";
import {
	type DialogRef,
	useDialogState,
} from "@/components/shared/dialog/hooks/useDialogState";
import { GithubAuthPrompt } from "@/components/shared/github/components/github-auth-prompt";
import { GithubFooterInfo } from "@/components/shared/github/components/github-footer-info";
import { useGithubAuth } from "@/components/shared/github/hooks/useGithubAuth";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	api,
	type ForgeAuthStatus,
	type ForgeRepoSummary,
	type GitStatus,
} from "@/lib/api";
import { GITHUB_CLIENT_ID } from "@/lib/constants";
import { loginWithGithub } from "@/lib/utils";

import { getDisplayPath } from "./utils/get-display-path";
import { onSubmit } from "./utils/on-submit";

const COMMIT_FORM_ID = "commit-form";

export interface WorkspacePushResult {
	git: GitStatus;
	commitSha: string;
	commitUrl: string;
	branch: string;
	repoFullName: string;
}

interface SaveToGithubDialogProps {
	editor: monaco.editor.IStandaloneCodeEditor | null;
	projectId?: string;
	git?: GitStatus | null;
	onFlushUnsavedFiles?: () => Promise<void>;
	onPushSuccess?: (result: WorkspacePushResult) => void;
}

type SaveToGithubDialogRef = DialogRef;

const SaveToGithubDialog = forwardRef<
	SaveToGithubDialogRef,
	SaveToGithubDialogProps
>(({ editor, projectId, git, onFlushUnsavedFiles, onPushSuccess }, ref) => {
	// Workspace Push mode state
	const [forgeAuth, setForgeAuth] = useState<ForgeAuthStatus | null>(null);
	const [patInput, setPatInput] = useState("");
	const [connectingPat, setConnectingPat] = useState(false);

	const [targetMode, setTargetMode] = useState<"linked" | "existing" | "new">(
		git?.githubRepo ? "linked" : "existing",
	);
	const [repos, setRepos] = useState<ForgeRepoSummary[]>([]);
	const [loadingRepos, setLoadingRepos] = useState(false);

	const [selectedRepo, setSelectedRepo] = useState(git?.githubRepo || "");
	const [targetBranch, setTargetBranch] = useState(git?.branch || "main");
	const [newRepoName, setNewRepoName] = useState("");
	const [newRepoPrivate, setNewRepoPrivate] = useState(false);
	const [newRepoDesc, setNewRepoDesc] = useState("");
	const [commitMessage, setCommitMessage] = useState("");
	const [isPushing, setIsPushing] = useState(false);
	const [pushError, setPushError] = useState<string | null>(null);
	const [pushSuccess, setPushSuccess] = useState<WorkspacePushResult | null>(null);

	// Legacy Instant Room mode state
	const [fileName, setFileName] = useState("");
	const [commitSummary, setCommitSummary] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [selectedItem, setSelectedItem] = useState<ExtendedTreeDataItem | null>(null);
	const [repo, setRepo] = useState("");
	const [branch, setBranch] = useState("");

	const { isOpen, setIsOpen, closeDialog } = useDialogState(ref, {
		canClose: () => !isSubmitting && !isPushing,
		onClose: () => {
			setPushError(null);
			setPushSuccess(null);
			setRepo("");
			setBranch("");
			setSelectedItem(null);
			setFileName("");
			setCommitSummary("");
		},
	});

	const { githubUser, isLoading } = useGithubAuth(isOpen && !projectId);

	const refreshWorkspaceGitAndAuth = useCallback(async () => {
		if (!projectId) return;
		setPushError(null);
		try {
			if (onFlushUnsavedFiles) {
				await onFlushUnsavedFiles();
			}
			await api.syncOAuthCookieToForge().catch(() => null);
			const [authRes] = await Promise.all([api.getForgeAuth("github")]);
			setForgeAuth(authRes.auth);
			if (authRes.auth.connected) {
				setLoadingRepos(true);
				const reposRes = await api.listForgeRepos("", "github");
				setRepos(reposRes.repositories);
			}
		} catch (err) {
			setPushError(err instanceof Error ? err.message : null);
		} finally {
			setLoadingRepos(false);
		}
	}, [projectId, onFlushUnsavedFiles]);

	useEffect(() => {
		if (isOpen && projectId) {
			setTargetMode(git?.githubRepo ? "linked" : "existing");
			setSelectedRepo(git?.githubRepo || "");
			setTargetBranch(git?.branch || "main");
			setPushSuccess(null);
			void refreshWorkspaceGitAndAuth();
		}
	}, [isOpen, projectId, git?.githubRepo, git?.branch, refreshWorkspaceGitAndAuth]);

	useEffect(() => {
		const name = selectedItem?.type === itemType.FILE ? selectedItem.name : "";
		if (name) setFileName(name);
	}, [selectedItem]);

	const handleConnectPat = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!patInput.trim()) return;
		setConnectingPat(true);
		setPushError(null);
		try {
			const res = await api.connectForgeAuth({
				token: patInput.trim(),
				provider: "github",
			});
			await fetch("/api/github/auth", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ token: patInput.trim() }),
			}).catch(() => null);
			setForgeAuth(res.auth);
			setPatInput("");
			toast.success(`Connected GitHub as @${res.auth.username}`);
			setLoadingRepos(true);
			const reposRes = await api.listForgeRepos("", "github");
			setRepos(reposRes.repositories);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to verify GitHub token";
			setPushError(msg);
			toast.error(msg);
		} finally {
			setConnectingPat(false);
			setLoadingRepos(false);
		}
	};

	const handleWorkspacePush = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!projectId) return;

		setPushError(null);
		setPushSuccess(null);

		if (targetMode === "new" && !newRepoName.trim()) {
			setPushError("Please enter a new GitHub repository name.");
			return;
		}
		if (targetMode === "existing" && !selectedRepo.trim()) {
			setPushError("Please select an existing repository or paste owner/repo.");
			return;
		}

		setIsPushing(true);
		try {
			if (onFlushUnsavedFiles) {
				await onFlushUnsavedFiles();
			}

			const res = await api.pushGitRemote(projectId, {
				...(commitMessage.trim() ? { commitMessage: commitMessage.trim() } : {}),
				branch: targetBranch.trim() || "main",
				...(targetMode === "new"
					? {
							createRepoName: newRepoName.trim(),
							isPrivate: newRepoPrivate,
							...(newRepoDesc.trim() ? { description: newRepoDesc.trim() } : {}),
						}
					: targetMode === "existing"
						? { repoInput: selectedRepo.trim() }
						: {}),
				providerHint: "github",
			});

			setPushSuccess(res);
			setCommitMessage("");
			onPushSuccess?.(res);
			toast.success(
				`Pushed ${res.commitSha.slice(0, 7)} to ${res.repoFullName} (${res.branch})`,
			);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Push to GitHub failed";
			setPushError(msg);
			toast.error(msg);
		} finally {
			setIsPushing(false);
		}
	};

	// Workspace Full Push Dialog
	if (projectId) {
		const uncommittedCount = git?.changes.length ?? 0;

		return (
			<Dialog open={isOpen} onOpenChange={setIsOpen}>
				<DialogContent className="w-[calc(100vw-32px)] max-w-xl border border-[#D4AF37]/40 bg-[#0B0D12] p-5 sm:p-6 text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 font-['Cinzel',serif] text-base font-bold tracking-wide text-[#F4EFE6]">
							<UploadCloud className="size-5 text-[#A78BFA]" />
							<span>Push Workspace to GitHub</span>
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Flushes unsaved editor changes, commits staged/modified files if needed, and pushes atomically to GitHub.
						</DialogDescription>
					</DialogHeader>

					{/* Auth Bar */}
					<div className="rounded-xl border border-[#D4AF37]/25 bg-[#121620] p-3 space-y-2">
						<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
							<span
								className={`font-mono text-[11px] ${
									forgeAuth?.connected ? "text-[#34D399]" : "text-[#F97316]"
								}`}
							>
								{forgeAuth?.connected
									? `● Connected to GitHub as @${forgeAuth.username}`
									: "○ Connect GitHub OAuth or Personal Access Token ('repo' scope) to push"}
							</span>
							{!forgeAuth?.connected && GITHUB_CLIENT_ID && (
								<Button
									size="sm"
									variant="outline"
									onClick={loginWithGithub}
									className="h-7 border-[#D4AF37]/35 bg-[#090B10] px-2.5 text-[11px] text-[#F4EFE6]"
								>
									OAuth Sign In
								</Button>
							)}
						</div>

						{!forgeAuth?.connected && (
							<form onSubmit={handleConnectPat} className="flex flex-col gap-2 sm:flex-row sm:items-center">
								<Input
									type="password"
									placeholder="Paste GitHub Personal Access Token (repo scope)..."
									value={patInput}
									onChange={(e) => setPatInput(e.target.value)}
									className="h-8 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#090B10] text-xs"
								/>
								<Button
									type="submit"
									size="sm"
									disabled={connectingPat || !patInput.trim()}
									className="h-8 shrink-0 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-3 text-xs font-bold text-[#090B10]"
								>
									<KeyRound className="mr-1.5 size-3.5" />
									{connectingPat ? "Connecting..." : "Connect"}
								</Button>
							</form>
						)}
					</div>

					<form onSubmit={handleWorkspacePush} className="min-w-0 space-y-3 text-xs">
						{/* Target Selection Tabs */}
						<div className="flex flex-wrap gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121620] p-1">
							{git?.githubRepo && (
								<button
									type="button"
									onClick={() => setTargetMode("linked")}
									className={`min-w-0 flex-1 truncate rounded-md px-2 py-1.5 font-semibold transition-colors ${
										targetMode === "linked"
											? "bg-[#D4AF37] text-[#090B10]"
											: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
									}`}
								>
									Linked ({git.githubRepo})
								</button>
							)}
							<button
								type="button"
								onClick={() => setTargetMode("existing")}
								className={`min-w-[100px] flex-1 rounded-md px-2 py-1.5 font-semibold transition-colors ${
									targetMode === "existing"
										? "bg-[#D4AF37] text-[#090B10]"
										: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
								}`}
							>
								Existing Repo
							</button>
							<button
								type="button"
								onClick={() => setTargetMode("new")}
								className={`min-w-[90px] flex-1 rounded-md px-2 py-1.5 font-semibold transition-colors ${
									targetMode === "new"
										? "bg-[#D4AF37] text-[#090B10]"
										: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
								}`}
							>
								+ New Repo
							</button>
						</div>

						{targetMode === "linked" && git?.githubRepo && (
							<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/25 bg-[#121620]/70 p-2.5">
								<span className="min-w-0 truncate font-mono text-[#F4EFE6]">
									Target: <strong className="text-[#F0CE68]">{git.githubRepo}</strong>
								</span>
								<div className="flex shrink-0 items-center gap-1.5">
									<GitBranch className="size-3.5 text-[#38BDF8]" />
									<Input
										value={targetBranch}
										onChange={(e) => setTargetBranch(e.target.value)}
										placeholder="main"
										className="h-7 w-28 border-[#D4AF37]/30 bg-[#090B10] font-mono text-xs"
									/>
								</div>
							</div>
						)}

						{targetMode === "existing" && (
							<div className="space-y-2 rounded-lg border border-[#D4AF37]/25 bg-[#121620]/70 p-3">
								{repos.length > 0 && (
									<select
										value={selectedRepo}
										onChange={(e) => {
											const chosen = repos.find((r) => r.fullName === e.target.value);
											setSelectedRepo(e.target.value);
											if (chosen?.defaultBranch) setTargetBranch(chosen.defaultBranch);
										}}
										className="h-8 w-full min-w-0 rounded border border-[#D4AF37]/30 bg-[#090B10] px-2 font-mono text-xs text-[#F4EFE6]"
									>
										<option value="">
											{loadingRepos ? "Loading repositories..." : "-- Select a GitHub repository --"}
										</option>
										{repos.map((r) => (
											<option key={r.id} value={r.fullName}>
												{r.fullName} ({r.defaultBranch})
											</option>
										))}
									</select>
								)}
								<div className="flex flex-col gap-2 sm:flex-row">
									<Input
										placeholder="Or enter owner/repo (e.g. hardiksingh-10/Renkei)"
										value={selectedRepo}
										onChange={(e) => setSelectedRepo(e.target.value)}
										className="h-8 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#090B10] font-mono text-xs"
									/>
									<Input
										placeholder="Branch"
										value={targetBranch}
										onChange={(e) => setTargetBranch(e.target.value)}
										className="h-8 w-full border-[#D4AF37]/25 bg-[#090B10] font-mono text-xs sm:w-28"
									/>
								</div>
							</div>
						)}

						{targetMode === "new" && (
							<div className="space-y-2 rounded-lg border border-[#D4AF37]/25 bg-[#121620]/70 p-3">
								<div className="flex flex-col gap-2 sm:flex-row">
									<Input
										placeholder="New repository name (e.g. renkei-project)"
										value={newRepoName}
										onChange={(e) => setNewRepoName(e.target.value)}
										className="h-8 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#090B10] text-xs"
									/>
									<Input
										placeholder="Branch"
										value={targetBranch}
										onChange={(e) => setTargetBranch(e.target.value)}
										className="h-8 w-full border-[#D4AF37]/25 bg-[#090B10] font-mono text-xs sm:w-24"
									/>
								</div>
								<Input
									placeholder="Description (optional)"
									value={newRepoDesc}
									onChange={(e) => setNewRepoDesc(e.target.value)}
									className="h-8 border-[#D4AF37]/25 bg-[#090B10] text-xs"
								/>
								<label className="flex items-center gap-2 text-[11px] text-[#E6DEC8]/80 cursor-pointer">
									<input
										type="checkbox"
										checked={newRepoPrivate}
										onChange={(e) => setNewRepoPrivate(e.target.checked)}
										className="rounded border-[#D4AF37]/40"
									/>
									<span>Create as Private repository</span>
								</label>
							</div>
						)}

						{/* Uncommitted Changes + Commit Message */}
						<div className="space-y-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121620]/50 p-3">
							<div className="flex items-center justify-between text-[11px]">
								<span className="font-semibold text-[#F4EFE6]">
									{uncommittedCount > 0
										? `${uncommittedCount} uncommitted file(s) will be committed & pushed`
										: "Working tree clean — ready to push snapshot"}
								</span>
								{(git?.ahead ?? 0) > 0 && (
									<span className="font-mono text-[#F0CE68]">
										{git?.ahead} local commit(s) ahead
									</span>
								)}
							</div>
							<Input
								placeholder={
									uncommittedCount > 0
										? "Commit message (required for uncommitted changes)..."
										: "Optional commit summary override..."
								}
								value={commitMessage}
								onChange={(e) => setCommitMessage(e.target.value)}
								className="h-8 border-[#D4AF37]/30 bg-[#090B10] text-xs"
							/>
						</div>

						{pushError && (
							<div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
								{pushError}
							</div>
						)}

						{pushSuccess && (
							<div className="rounded-lg border border-[#34D399]/40 bg-[#34D399]/10 p-3 text-xs text-[#34D399] space-y-1">
								<div className="flex items-center gap-1.5 font-semibold">
									<CheckCircle2 className="size-4" />
									<span>
										Pushed commit {pushSuccess.commitSha.slice(0, 7)} to{" "}
										{pushSuccess.repoFullName} ({pushSuccess.branch})
									</span>
								</div>
								<a
									href={pushSuccess.commitUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="inline-flex items-center gap-1 font-mono text-[11px] text-[#38BDF8] hover:underline"
								>
									View Commit on GitHub
									<ExternalLink className="size-3" />
								</a>
							</div>
						)}

						<div className="flex justify-end gap-2 pt-1">
							<Button
								type="button"
								variant="outline"
								disabled={isPushing}
								onClick={closeDialog}
								className="h-8 border-[#D4AF37]/30 bg-[#121620] text-xs text-[#E6DEC8]"
							>
								Close
							</Button>
							<Button
								type="submit"
								disabled={isPushing || !forgeAuth?.connected}
								className="h-8 bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] px-4 text-xs font-bold text-[#090B10] hover:brightness-110"
							>
								<UploadCloud className="mr-1.5 size-3.5" />
								{isPushing ? "Pushing to GitHub..." : "Commit & Push"}
							</Button>
						</div>
					</form>
				</DialogContent>
			</Dialog>
		);
	}

	// Legacy Instant Room single-file save dialog
	const handleLegacySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setIsSubmitting(true);
		try {
			await onSubmit(
				{
					fileName: fileName.trim(),
					commitSummary: commitSummary.trim(),
				},
				selectedItem,
				repo,
				branch,
				editor?.getModel()?.getValue() || "",
				closeDialog,
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	const content =
		isLoading || githubUser ? (
			<>
				<div className="mx-4 min-h-10 flex-1 md:mx-0 md:mb-0">
					<RepoBrowser
						aria-label="Repository browser"
						setBranch={setBranch}
						setRepo={setRepo}
						setSelectedItem={setSelectedItem}
					/>
				</div>
				<Form.Root
					className="mx-4 flex-shrink-0 space-y-3 md:mx-0"
					id={COMMIT_FORM_ID}
					onSubmit={handleLegacySubmit}
				>
					<Form.Field name="fileName">
						<Form.Control asChild>
							<Input
								disabled={isSubmitting}
								onChange={(e) => setFileName(e.target.value)}
								placeholder="Filename (e.g., hello.js)"
								required
								value={fileName}
							/>
						</Form.Control>
						<Form.Message className="text-red-500 text-sm" match="valueMissing">
							File name is required
						</Form.Message>
					</Form.Field>
					<Form.Field name="commitSummary">
						<Form.Control asChild>
							<Input
								disabled={isSubmitting}
								onChange={(e) => setCommitSummary(e.target.value)}
								placeholder="Commit summary"
								required
								value={commitSummary}
							/>
						</Form.Control>
						<Form.Message className="text-red-500 text-sm" match="valueMissing">
							Commit summary is required
						</Form.Message>
					</Form.Field>
				</Form.Root>
			</>
		) : (
			<GithubAuthPrompt
				githubUser={githubUser}
				isLoading={isLoading}
				promptText="Please connect to GitHub to save your work to a repository."
			/>
		);

	const footer = (
		<div className="flex w-full items-center justify-between gap-2">
			<GithubFooterInfo
				actionLabel="Save to"
				displayPath={getDisplayPath(
					repo,
					githubUser,
					branch,
					selectedItem,
					fileName,
				)}
				githubUser={githubUser}
			/>
			<div className="ml-auto flex gap-2">
				<Button
					disabled={isSubmitting}
					onClick={closeDialog}
					type="button"
					variant="secondary"
				>
					Cancel
				</Button>
				{githubUser && (
					<Button
						aria-busy={isSubmitting}
						disabled={
							isSubmitting ||
							!selectedItem ||
							selectedItem.type === itemType.REPO
						}
						form={COMMIT_FORM_ID}
						type="submit"
					>
						{isSubmitting ? (
							<>
								<Spinner className="mr-2" />
								Saving...
							</>
						) : (
							"Save"
						)}
					</Button>
				)}
			</div>
		</div>
	);

	return (
		<ResponsiveDialog
			description="Select a repository, branch, and folder to save your code."
			dismissible={false}
			footer={footer}
			isOpen={isOpen}
			onOpenChange={setIsOpen}
			title="Save to GitHub"
		>
			{content}
		</ResponsiveDialog>
	);
});

SaveToGithubDialog.displayName = "SaveToGithubDialog";

export { SaveToGithubDialog, type SaveToGithubDialogRef };
