/**
 * Open from GitHub dialog component.
 * Supports full repository clone/import into Workspace Explorer Sanctuary (via OAuth, PAT, or public repo URL)
 * as well as legacy single-file load when used in Instant Room mode.
 */

import type { Monaco } from "@monaco-editor/react";
import type * as monaco from "monaco-editor";
import {
	CheckCircle2,
	FolderGit2,
	GitBranch,
	Globe,
	KeyRound,
	Lock,
	RefreshCw,
	Search,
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
	type FileNode,
	type ForgeAuthStatus,
	type ForgeRepoSummary,
	type GitStatus,
} from "@/lib/api";
import { GITHUB_CLIENT_ID } from "@/lib/constants";
import { loginWithGithub } from "@/lib/utils";
import { getDisplayPath } from "./utils";

export interface WorkspaceImportResult {
	files: FileNode[];
	git: GitStatus;
	importedCount: number;
	entryFileId: string | null;
}

interface OpenFromGithubDialogProps {
	editor: monaco.editor.IStandaloneCodeEditor | null;
	monaco: Monaco | null;
	projectId?: string;
	onWorkspaceImported?: (result: WorkspaceImportResult) => void;
}

type OpenFromGithubDialogRef = DialogRef;

const OpenFromGithubDialog = forwardRef<
	OpenFromGithubDialogRef,
	OpenFromGithubDialogProps
>(({ monaco, editor, projectId, onWorkspaceImported }, ref) => {
	// Workspace mode state
	const [mode, setMode] = useState<"browse" | "url">("url");
	const [forgeAuth, setForgeAuth] = useState<ForgeAuthStatus | null>(null);
	const [loadingAuth, setLoadingAuth] = useState(false);
	const [patInput, setPatInput] = useState("");
	const [connectingPat, setConnectingPat] = useState(false);

	const [repoQuery, setRepoQuery] = useState("");
	const [repos, setRepos] = useState<ForgeRepoSummary[]>([]);
	const [loadingRepos, setLoadingRepos] = useState(false);

	const [repoInput, setRepoInput] = useState("");
	const [branch, setBranch] = useState("");
	const [branches, setBranches] = useState<string[]>([]);
	const [loadingBranches, setLoadingBranches] = useState(false);
	const [isImporting, setIsImporting] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	// Legacy single-file Room mode state
	const [selectedItem, setSelectedItem] = useState<ExtendedTreeDataItem | null>(null);
	const [roomRepo, setRoomRepo] = useState("");
	const [roomBranch, setRoomBranch] = useState("");
	const [fileName, setFileName] = useState("");
	const [isFetchingContent, setIsFetchingContent] = useState(false);

	const { isOpen, setIsOpen, closeDialog } = useDialogState(ref, {
		canClose: () => !isImporting && !isFetchingContent,
		onClose: () => {
			setErrorMsg(null);
			setRoomRepo("");
			setRoomBranch("");
			setFileName("");
			setSelectedItem(null);
		},
	});

	const { githubUser, isLoading } = useGithubAuth(isOpen && !projectId);

	const loadForgeSessionAndRepos = useCallback(async () => {
		if (!projectId) return;
		setLoadingAuth(true);
		setErrorMsg(null);
		try {
			await api.syncOAuthCookieToForge().catch(() => null);
			const res = await api.getForgeAuth("github");
			setForgeAuth(res.auth);
			if (res.auth.connected) {
				setMode("browse");
				setLoadingRepos(true);
				const reposRes = await api.listForgeRepos("", "github");
				setRepos(reposRes.repositories);
			}
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : null);
		} finally {
			setLoadingAuth(false);
			setLoadingRepos(false);
		}
	}, [projectId]);

	useEffect(() => {
		if (isOpen && projectId) {
			void loadForgeSessionAndRepos();
		}
	}, [isOpen, projectId, loadForgeSessionAndRepos]);

	// Listen for OAuth popup completion inside workspace mode
	useEffect(() => {
		if (!projectId) return;
		const onMsg = (event: MessageEvent) => {
			if (event.data?.type === "github-oauth" && event.data?.success) {
				window.authWindow?.close();
				void loadForgeSessionAndRepos();
			}
		};
		window.addEventListener("message", onMsg);
		return () => window.removeEventListener("message", onMsg);
	}, [projectId, loadForgeSessionAndRepos]);

	useEffect(() => {
		const name = selectedItem?.type === itemType.FILE ? selectedItem.name : "";
		if (name) setFileName(name);
	}, [selectedItem]);

	const handleConnectPat = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!patInput.trim()) return;
		setConnectingPat(true);
		setErrorMsg(null);
		try {
			const res = await api.connectForgeAuth({
				token: patInput.trim(),
				provider: "github",
			});
			// Also sync cookie on Next.js routes cleanly
			await fetch("/api/github/auth", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ token: patInput.trim() }),
			}).catch(() => null);

			setForgeAuth(res.auth);
			setPatInput("");
			setMode("browse");
			toast.success(`Connected GitHub as @${res.auth.username}`);
			setLoadingRepos(true);
			const reposRes = await api.listForgeRepos("", "github");
			setRepos(reposRes.repositories);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to verify GitHub token";
			setErrorMsg(msg);
			toast.error(msg);
		} finally {
			setConnectingPat(false);
			setLoadingRepos(false);
		}
	};

	const handleSearchRepos = async () => {
		setLoadingRepos(true);
		setErrorMsg(null);
		try {
			const res = await api.listForgeRepos(repoQuery, "github");
			setRepos(res.repositories);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to load repositories";
			setErrorMsg(msg);
		} finally {
			setLoadingRepos(false);
		}
	};

	const handleInspectRepoBranches = async (targetRepo: string, defaultBranch?: string) => {
		if (!targetRepo.trim()) return;
		setRepoInput(targetRepo);
		setLoadingBranches(true);
		setErrorMsg(null);
		try {
			const res = await api.listForgeBranches(targetRepo.trim(), "github");
			setBranches(res.branches);
			setBranch(defaultBranch || res.defaultBranch || res.branches[0] || "main");
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Could not load repository branches");
		} finally {
			setLoadingBranches(false);
		}
	};

	const handleCloneIntoWorkspace = async () => {
		if (!projectId || !repoInput.trim()) {
			toast.error("Select a repository or enter a GitHub URL / owner/repo.");
			return;
		}
		setIsImporting(true);
		setErrorMsg(null);
		try {
			const result = await api.importFromGitForge(projectId, {
				repoInput: repoInput.trim(),
				...(branch.trim() ? { branch: branch.trim() } : {}),
				providerHint: "github",
			});
			onWorkspaceImported?.(result);
			toast.success(
				`Imported ${result.importedCount} file(s) from ${result.git.githubRepo} (${result.git.branch})`,
			);
			closeDialog();
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Failed to import repository";
			setErrorMsg(msg);
			toast.error(msg);
		} finally {
			setIsImporting(false);
		}
	};

	// Legacy Instant Room single-file open
	const handleOpenSingleFile = async () => {
		if (!(monaco && editor && roomRepo && roomBranch && fileName && selectedItem)) {
			toast.error("Please select a file to open");
			return;
		}
		try {
			setIsFetchingContent(true);
			const path = (selectedItem.path ?? "").split("/").slice(0, -1).join("/");
			const response = await fetch(
				`/api/github/content?repo=${roomRepo}&branch=${roomBranch}&path=${path}&filename=${fileName}`,
			);
			if (!response.ok) {
				const error = await response.json();
				throw new Error(error.error || "Failed to fetch file content");
			}
			const data = await response.json();
			const extension = fileName.split(".").pop() || "";
			const languages = monaco.languages.getLanguages();
			const language = languages.find(
				(lang: monaco.languages.ILanguageExtensionPoint) =>
					lang.extensions?.some((ext) => ext.replace(".", "") === extension),
			);
			editor.setValue(data.content);
			const model = editor.getModel();
			if (model) {
				monaco.editor.setModelLanguage(model, language?.id || "plaintext");
			}
			closeDialog();
			toast.success("File opened successfully");
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Failed to open file",
			);
		} finally {
			setIsFetchingContent(false);
		}
	};

	// Workspace Clone & Import Modal UI
	if (projectId) {
		return (
			<Dialog open={isOpen} onOpenChange={setIsOpen}>
				<DialogContent className="w-[calc(100vw-32px)] max-w-2xl border border-[#D4AF37]/40 bg-[#0B0D12] p-5 sm:p-6 text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 font-['Cinzel',serif] text-base font-bold tracking-wide text-[#F4EFE6]">
							<FolderGit2 className="size-5 text-[#38BDF8]" />
							<span>Open &amp; Import from GitHub</span>
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Browse your GitHub repositories or paste any repository URL to clone its file tree into Explorer Sanctuary and bind Source Control.
						</DialogDescription>
					</DialogHeader>

					{/* GitHub Auth Bar */}
					<div className="rounded-xl border border-[#D4AF37]/25 bg-[#121620] p-3 space-y-2">
						<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
							<div className="flex items-center gap-2">
								<span
									className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${
										forgeAuth?.connected ? "text-[#34D399]" : "text-[#F0CE68]"
									}`}
								>
									{forgeAuth?.connected ? (
										<>
											<CheckCircle2 className="size-3.5" />
											Connected to GitHub as @{forgeAuth.username}
										</>
									) : loadingAuth ? (
										"Checking GitHub authentication..."
									) : (
										"Not signed in (Public URLs still work, or connect PAT/OAuth for private repos)"
									)}
								</span>
							</div>

							<div className="flex items-center gap-2">
								{forgeAuth?.connected ? (
									<button
										type="button"
										onClick={() => {
											void api.disconnectForgeAuth("github").then((r) => {
												setForgeAuth(r.auth);
												setRepos([]);
												setMode("url");
											});
											void fetch("/api/github/auth", { method: "DELETE" }).catch(() => null);
										}}
										className="text-[11px] text-red-400 hover:underline"
									>
										Disconnect
									</button>
								) : (
									GITHUB_CLIENT_ID && (
										<Button
											size="sm"
											variant="outline"
											onClick={loginWithGithub}
											className="h-7 border-[#D4AF37]/35 bg-[#090B10] px-2.5 text-[11px] text-[#F4EFE6]"
										>
											OAuth Sign In
										</Button>
									)
								)}
							</div>
						</div>

						{!forgeAuth?.connected && (
							<form onSubmit={handleConnectPat} className="flex flex-col gap-2 sm:flex-row sm:items-center">
								<Input
									type="password"
									placeholder="Paste GitHub Personal Access Token (ghp_... / github_pat_...)"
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
									{connectingPat ? "Verifying..." : "Connect Token"}
								</Button>
							</form>
						)}
					</div>

					{/* Mode Tabs */}
					<div className="grid grid-cols-1 gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#121620] p-1 text-xs sm:grid-cols-2">
						<button
							type="button"
							onClick={() => setMode("url")}
							className={`min-w-0 truncate rounded-md px-2 py-1.5 font-semibold transition-colors ${
								mode === "url"
									? "bg-[#D4AF37] text-[#090B10]"
									: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
							}`}
						>
							Import via GitHub URL / Slug
						</button>
						<button
							type="button"
							onClick={() => setMode("browse")}
							className={`min-w-0 truncate rounded-md px-2 py-1.5 font-semibold transition-colors ${
								mode === "browse"
									? "bg-[#D4AF37] text-[#090B10]"
									: "text-[#E6DEC8]/75 hover:text-[#F0CE68]"
							}`}
						>
							Browse My Repositories ({repos.length})
						</button>
					</div>

					{mode === "browse" ? (
						<div className="space-y-2.5">
							{!forgeAuth?.connected ? (
								<div className="rounded-xl border border-[#D4AF37]/20 bg-[#121620] p-6 text-center text-xs text-[#E6DEC8]/70">
									Connect your GitHub Personal Access Token or OAuth above to list private and public repositories.
								</div>
							) : (
								<>
									<div className="flex flex-col gap-2 sm:flex-row">
										<Input
											placeholder="Filter your GitHub repositories..."
											value={repoQuery}
											onChange={(e) => setRepoQuery(e.target.value)}
											onKeyDown={(e) => {
												if (e.key === "Enter") {
													e.preventDefault();
													void handleSearchRepos();
												}
											}}
											className="h-8 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#121620] text-xs"
										/>
										<Button
											size="sm"
											variant="outline"
											disabled={loadingRepos}
											onClick={() => void handleSearchRepos()}
											className="h-8 shrink-0 border-[#D4AF37]/30 bg-[#121620] px-3 text-xs text-[#F0CE68]"
										>
											<Search className="mr-1 size-3.5" />
											Search
										</Button>
									</div>

									<div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
										{loadingRepos ? (
											<div className="py-8 text-center text-xs text-[#E6DEC8]/60">
												Fetching repositories from GitHub...
											</div>
										) : repos.length === 0 ? (
											<div className="py-8 text-center text-xs text-[#E6DEC8]/60">
												No repositories matched your search.
											</div>
										) : (
											repos.map((r) => {
												const selected = repoInput === r.fullName;
												return (
													<button
														key={r.id}
														type="button"
														onClick={() =>
															void handleInspectRepoBranches(r.fullName, r.defaultBranch)
														}
														className={`w-full min-w-0 rounded-lg border px-3 py-2 text-left transition-colors ${
															selected
																? "border-[#D4AF37] bg-[#191E2B]"
																: "border-[#D4AF37]/20 bg-[#121620]/80 hover:border-[#D4AF37]/50"
														}`}
													>
														<div className="flex min-w-0 items-center justify-between gap-2">
															<span className="flex min-w-0 flex-1 items-center gap-1.5 font-mono text-xs font-semibold text-[#F4EFE6]">
																{r.private ? (
																	<Lock className="size-3 shrink-0 text-[#F0CE68]" />
																) : (
																	<Globe className="size-3 shrink-0 text-[#38BDF8]" />
																)}
																<span className="truncate">{r.fullName}</span>
															</span>
															<span className="shrink-0 rounded border border-[#D4AF37]/25 bg-[#090B10] px-1.5 py-0.5 font-mono text-[10px] text-[#E6DEC8]/75">
																{r.defaultBranch}
															</span>
														</div>
														{r.description && (
															<p className="mt-0.5 truncate text-[11px] text-[#E6DEC8]/60">
																{r.description}
															</p>
														)}
													</button>
												);
											})
										)}
									</div>
								</>
							)}
						</div>
					) : (
						<div className="space-y-2.5">
							<div className="flex flex-col gap-2 sm:flex-row">
								<Input
									placeholder="https://github.com/owner/repo or owner/repo"
									value={repoInput}
									onChange={(e) => setRepoInput(e.target.value)}
									className="h-8 min-w-0 flex-1 border-[#D4AF37]/25 bg-[#121620] text-xs font-mono"
								/>
								<Button
									size="sm"
									variant="outline"
									disabled={loadingBranches || !repoInput.trim()}
									onClick={() => void handleInspectRepoBranches(repoInput)}
									className="h-8 shrink-0 border-[#D4AF37]/30 bg-[#121620] px-3 text-xs text-[#F0CE68]"
								>
									<RefreshCw className={`mr-1 size-3.5 ${loadingBranches ? "animate-spin" : ""}`} />
									Load Branches
								</Button>
							</div>
						</div>
					)}

					{/* Target Branch Picker */}
					{repoInput.trim() && (
						<div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#D4AF37]/20 bg-[#121620]/70 p-2.5 text-xs">
							<span className="flex items-center gap-1 font-mono text-[11px] text-[#38BDF8]">
								<GitBranch className="size-3.5" />
								Target Branch:
							</span>
							{branches.length > 0 ? (
								<select
									value={branch}
									onChange={(e) => setBranch(e.target.value)}
									className="h-7 rounded border border-[#D4AF37]/30 bg-[#090B10] px-2 font-mono text-xs text-[#F0CE68]"
								>
									{branches.map((b) => (
										<option key={b} value={b}>
											{b}
										</option>
									))}
								</select>
							) : (
								<Input
									placeholder="Branch (default if blank, e.g. main)"
									value={branch}
									onChange={(e) => setBranch(e.target.value)}
									className="h-7 w-44 border-[#D4AF37]/30 bg-[#090B10] font-mono text-xs"
								/>
							)}
						</div>
					)}

					{errorMsg && (
						<div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
							{errorMsg}
						</div>
					)}

					<div className="flex flex-wrap items-center justify-end gap-2 pt-1">
						<Button
							type="button"
							variant="outline"
							disabled={isImporting}
							onClick={closeDialog}
							className="h-8 border-[#D4AF37]/30 bg-[#121620] text-xs text-[#E6DEC8]"
						>
							Cancel
						</Button>
						<Button
							type="button"
							disabled={isImporting || !repoInput.trim()}
							onClick={() => void handleCloneIntoWorkspace()}
							className="h-8 bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] px-4 text-xs font-bold text-[#090B10] hover:brightness-110"
						>
							{isImporting ? "Cloning Repository..." : "Clone into Workspace"}
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		);
	}

	// Legacy Instant Room single-file dialog
	const content =
		isLoading || githubUser ? (
			<div className="mx-4 min-h-10 flex-1 md:mx-0 md:mb-0">
				<RepoBrowser
					aria-label="Repository browser"
					setBranch={setRoomBranch}
					setRepo={setRoomRepo}
					setSelectedItem={setSelectedItem}
				/>
			</div>
		) : (
			<GithubAuthPrompt
				githubUser={githubUser}
				isLoading={isLoading}
				promptText="Please connect to GitHub to open files from your repositories."
			/>
		);

	const footer = (
		<>
			<GithubFooterInfo
				actionLabel="Open"
				displayPath={getDisplayPath(
					roomRepo,
					githubUser,
					roomBranch,
					selectedItem,
					fileName,
				)}
				githubUser={githubUser}
			/>
			<div className="ml-auto flex gap-2">
				<Button
					disabled={isFetchingContent}
					onClick={closeDialog}
					type="button"
					variant="secondary"
				>
					Cancel
				</Button>
				{githubUser && (
					<Button
						aria-busy={isFetchingContent}
						disabled={
							!selectedItem?.type ||
							selectedItem.type !== itemType.FILE ||
							isFetchingContent
						}
						onClick={handleOpenSingleFile}
					>
						{isFetchingContent ? (
							<>
								<Spinner className="mr-2" />
								Opening...
							</>
						) : (
							"Open"
						)}
					</Button>
				)}
			</div>
		</>
	);

	return (
		<ResponsiveDialog
			description="Select a repository, branch, and folder to open your code."
			dismissible={false}
			footer={footer}
			isOpen={isOpen}
			onOpenChange={setIsOpen}
			title="Open from GitHub"
		>
			{content}
		</ResponsiveDialog>
	);
});

OpenFromGithubDialog.displayName = "OpenFromGithubDialog";

export { OpenFromGithubDialog, type OpenFromGithubDialogRef };
