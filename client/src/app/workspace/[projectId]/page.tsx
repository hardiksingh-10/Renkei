"use client";

import Editor, { type Monaco } from "@monaco-editor/react";
import {
	ArrowLeft,
	Bot,
	Bug,
	Code2,
	Eye,
	Files,
	Flame,
	FolderGit2,
	GitBranch,
	History,
	NotebookPen,
	Play,
	Save,
	ServerCog,
	ShieldCheck,
	Sparkles,
	Terminal as TerminalIcon,
	UploadCloud,
	UserPlus,
	Users,
	Video,
	X,
	Zap,
} from "lucide-react";
import type * as monaco from "monaco-editor";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { createCursorStyle } from "@/components/code-editor/utils";
import { FollowUser } from "@/components/follow-user";
import { LivePreview } from "@/components/live-preview";
import { Notepad } from "@/components/notepad";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import {
	OpenFromGithubDialog,
	type OpenFromGithubDialogRef,
} from "@/components/open-from-github-dialog";
import {
	SaveToGithubDialog,
	type SaveToGithubDialogRef,
} from "@/components/save-to-github-dialog";
import { WebcamStream } from "@/components/webcam-stream";
import { storage } from "@/lib/services/storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@/components/ui/resizable";
import { AiAssistantPanel } from "@/components/workspace/ai-assistant-panel";
import { CollaborationDrawer } from "@/components/workspace/collaboration-drawer";
import { DebugPanel } from "@/components/workspace/debug-panel";
import { EnvPanel } from "@/components/workspace/env-panel";
import { ExecutionHistoryDrawer } from "@/components/workspace/execution-history-drawer";
import { FileTree } from "@/components/workspace/file-tree";
import { GitPanel } from "@/components/workspace/git-panel";
import { VoiceBar } from "@/components/workspace/voice-bar";
import {
	api,
	type DebugState,
	type ExecutionRecord,
	type FileNode,
	type GitStatus,
	type ProjectEnv,
	type ProjectInvite,
	type ProjectMember,
	type ProjectRecord,
	type Role,
	type SuggestionItem,
} from "@/lib/api";
import { userMap } from "@/lib/services/user-map";
import { getSocket } from "@/lib/socket";
import { WorkspaceServiceMsg, RoomServiceMsg } from "@/types/message";
import type { Cursor, EditOp } from "@/types/operation";

type SidebarTab = "explorer" | "git" | "debug" | "env" | "ai";

interface TerminalLog {
	id: string;
	kind: "info" | "output" | "error" | "command";
	header?: string;
	text: string;
}

const LANGUAGES = [
	"typescript",
	"javascript",
	"python",
	"html",
	"css",
	"json",
	"cpp",
	"c",
	"java",
	"go",
	"rust",
	"markdown",
	"sql",
	"plaintext",
];

export default function WorkspacePage() {
	const params = useParams();
	const projectId = String(params.projectId || "");
	const { user, token, loading: authLoading, demoLogin } = useAuth();

	const [project, setProject] = useState<ProjectRecord | null>(null);
	const [role, setRole] = useState<Role>("VIEWER");
	const [files, setFiles] = useState<FileNode[]>([]);
	const [members, setMembers] = useState<ProjectMember[]>([]);
	const [invites, setInvites] = useState<ProjectInvite[]>([]);
	const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
	const [debugState, setDebugState] = useState<DebugState>({
		breakpoints: {},
		watchExpressions: [],
		activeError: null,
	});
	const [git, setGit] = useState<GitStatus | null>(null);
	const [loadingProject, setLoadingProject] = useState(true);

	// Editor & Tabs
	const [openTabIds, setOpenTabIds] = useState<string[]>([]);
	const [activeFileId, setActiveFileId] = useState<string | null>(null);
	const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
	const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
	const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);

	// UI Panels
	const [sidebarTab, setSidebarTab] = useState<SidebarTab>("explorer");
	const [showPreview, setShowPreview] = useState(false);
	const [showNotepad, setShowNotepad] = useState(false);
	const [showVideo, setShowVideo] = useState(false);
	const [mdContent, setMdContent] = useState<string>("");
	const [showCollabDrawer, setShowCollabDrawer] = useState(false);
	const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
	const openGithubRef = useRef<OpenFromGithubDialogRef>(null);
	const saveGithubRef = useRef<SaveToGithubDialogRef>(null);

	// Execution & Terminal
	const [isRunning, setIsRunning] = useState(false);
	const [stdinInput, setStdinInput] = useState("");
	const [terminalCmd, setTerminalCmd] = useState("");
	const [terminalLogs, setTerminalLogs] = useState<TerminalLog[]>([
		{
			id: "welcome",
			kind: "info",
			text: "Renkei Integrated Terminal ready. Type 'help' for commands or click Run Code.",
		},
	]);

	// Real-time collaboration
	const [onlineUsers, setOnlineUsers] = useState<Record<string, string>>({});
	const [myCustomId, setMyCustomId] = useState<string | null>(null);

	const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
	const monacoRef = useRef<Monaco | null>(null);
	const skipRemoteEmitRef = useRef(false);
	const activeFileIdRef = useRef<string | null>(null);
	const cursorDecorationsRef = useRef<
		Record<string, monaco.editor.IEditorDecorationsCollection>
	>({});
	const breakpointDecorationsRef =
		useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

	useEffect(() => {
		activeFileIdRef.current = activeFileId;
	}, [activeFileId]);

	const activeFile = useMemo(
		() => files.find((f) => f.id === activeFileId && f.type === "file") ?? null,
		[files, activeFileId],
	);

	const canEdit = role === "OWNER" || role === "EDITOR";
	const canExecute = role === "OWNER" || role === "EDITOR" || role === "EXECUTOR";
	const canManageGit = role === "OWNER" || role === "EDITOR";
	const canManageEnv = role === "OWNER";

	const loadWorkspace = useCallback(async () => {
		if (!user || !projectId) return;
		try {
			const res = await api.getProject(projectId);
			setProject(res.project);
			setRole(res.role);
			setFiles(res.files);
			setMembers(res.members);
			setInvites(res.invites);
			setExecutions(res.executions);
			setDebugState(res.debugState);

			const firstFile = res.files.find((f) => f.type === "file");
			if (firstFile && !activeFileIdRef.current) {
				setActiveFileId(firstFile.id);
				setOpenTabIds([firstFile.id]);
			}
			const gitRes = await api.getGit(projectId);
			setGit(gitRes.git);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to load workspace",
			);
		} finally {
			setLoadingProject(false);
		}
	}, [user, projectId]);

	useEffect(() => {
		void loadWorkspace();
	}, [loadWorkspace]);

	// Socket.IO Real-time Workspace Sync
	useEffect(() => {
		if (!user || !token || !projectId) return;
		const socket = getSocket();

		const joinWorkspace = () => {
			socket.emit(WorkspaceServiceMsg.JOIN_PROJECT, { projectId, token });
		};

		if (socket.connected) {
			joinWorkspace();
		} else {
			socket.on("connect", joinWorkspace);
		}

		socket.on(WorkspaceServiceMsg.JOIN_PROJECT, ({ customId, role: r }) => {
			setMyCustomId(customId);
			storage.setUserId(customId);
			setRole(r as Role);
			socket.emit(RoomServiceMsg.SYNC_MD);
		});

		socket.on(RoomServiceMsg.UPDATE_MD, (note: string) => {
			setMdContent(note);
		});

		socket.on(RoomServiceMsg.SYNC_USERS, (usersDict: Record<string, string>) => {
			userMap.clear();
			userMap.addBulk(usersDict);
			setOnlineUsers(usersDict);
		});

		socket.on(WorkspaceServiceMsg.FILE_TREE_UPDATED, () => {
			void api.getProject(projectId).then((res) => setFiles(res.files));
		});

		socket.on(
			WorkspaceServiceMsg.FILE_EDIT,
			({ fileId, op }: { fileId: string; op: EditOp; userId: string }) => {
				if (fileId === activeFileIdRef.current && editorRef.current) {
					const [text, startLine, startCol, endLine, endCol] = op;
					skipRemoteEmitRef.current = true;
					editorRef.current.executeEdits("remote-sync", [
						{
							range: {
								startLineNumber: startLine,
								startColumn: startCol,
								endLineNumber: endLine,
								endColumn: endCol,
							},
							text,
							forceMoveMarkers: true,
						},
					]);
					skipRemoteEmitRef.current = false;
				} else {
					void api.getProject(projectId).then((res) => setFiles(res.files));
				}
			},
		);

		socket.on(
			WorkspaceServiceMsg.FILE_CURSOR,
			({
				customId,
				fileId,
				cursor,
			}: {
				customId: string;
				fileId: string;
				cursor: Cursor;
			}) => {
				// Follow Mode: jump to followed user's file and line
				if (storage.getFollowUserId() === customId) {
					if (fileId !== activeFileIdRef.current) {
						setActiveFileId(fileId);
						setOpenTabIds((prev) =>
							prev.includes(fileId) ? prev : [...prev, fileId],
						);
					}
					editorRef.current?.revealLineInCenter(cursor[0]);
				}

				if (
					fileId !== activeFileIdRef.current ||
					!editorRef.current ||
					!monacoRef.current
				) {
					return;
				}
				const editor = editorRef.current;
				const monacoInst = monacoRef.current;
				const name = userMap.get(customId) || "Collaborator";
				const { backgroundColor, color } = userMap.getColors(customId);

				cursorDecorationsRef.current[customId]?.clear();
				const decorations: monaco.editor.IModelDeltaDecoration[] = [
					{
						range: {
							startLineNumber: cursor[0],
							startColumn: cursor[1],
							endLineNumber: cursor[0],
							endColumn: cursor[1],
						},
						options: {
							className: `cursor-${customId}`,
							beforeContentClassName: "cursor-widget",
							hoverMessage: { value: `${name}` },
							stickiness:
								monacoInst.editor.TrackedRangeStickiness
									.NeverGrowsWhenTypingAtEdges,
						},
					},
				];
				const hasSel =
					cursor[2] !== undefined &&
					cursor[3] !== undefined &&
					cursor[4] !== undefined &&
					cursor[5] !== undefined &&
					(cursor[2] !== cursor[4] || cursor[3] !== cursor[5]);
				if (hasSel) {
					decorations.push({
						range: {
							startLineNumber: cursor[2]!,
							startColumn: cursor[3]!,
							endLineNumber: cursor[4]!,
							endColumn: cursor[5]!,
						},
						options: { className: `cursor-${customId}-selection` },
					});
				}
				cursorDecorationsRef.current[customId] =
					editor.createDecorationsCollection(decorations);

				const styleId = `cursor-style-${customId}`;
				let el = document.getElementById(styleId);
				if (!el) {
					el = document.createElement("style");
					el.id = styleId;
					document.head.appendChild(el);
				}
				el.textContent = createCursorStyle(
					customId,
					backgroundColor,
					color,
					name,
					cursor[0] === 1,
					Boolean(hasSel),
				);
			},
		);

		socket.on(WorkspaceServiceMsg.DEBUG_UPDATED, (state: unknown) => {
			setDebugState(state as DebugState);
		});

		socket.on(WorkspaceServiceMsg.GIT_UPDATED, () => {
			void api.getGit(projectId).then((res) => setGit(res.git));
		});

		socket.on(WorkspaceServiceMsg.ENV_UPDATED, () => {
			void api.getEnv(projectId).then((res) => {
				setProject((prev) => (prev ? { ...prev, env: res.env } : prev));
			});
		});

		socket.on(WorkspaceServiceMsg.EXECUTION_ADDED, (exec: unknown) => {
			const rec = exec as ExecutionRecord;
			setExecutions((prev) => [rec, ...prev]);
			setTerminalLogs((prev) => [
				...prev,
				{
					id: rec.id,
					kind: rec.status === "error" ? "error" : "output",
					header: `[${rec.userName}] ${rec.filePath} (${rec.language}) • ${rec.durationMs}ms • exit ${rec.exitCode}`,
					text: [rec.stdout, rec.stderr].filter(Boolean).join("\n") || "(no output)",
				},
			]);
		});

		socket.on(WorkspaceServiceMsg.MEMBERS_UPDATED, () => {
			void loadWorkspace();
		});

		socket.on(WorkspaceServiceMsg.PERMISSION_DENIED, (msg: string) => {
			toast.error(msg);
		});

		return () => {
			socket.off("connect", joinWorkspace);
			socket.off(WorkspaceServiceMsg.JOIN_PROJECT);
			socket.off(RoomServiceMsg.UPDATE_MD);
			socket.off(RoomServiceMsg.SYNC_USERS);
			socket.off(WorkspaceServiceMsg.FILE_TREE_UPDATED);
			socket.off(WorkspaceServiceMsg.FILE_EDIT);
			socket.off(WorkspaceServiceMsg.FILE_CURSOR);
			socket.off(WorkspaceServiceMsg.DEBUG_UPDATED);
			socket.off(WorkspaceServiceMsg.GIT_UPDATED);
			socket.off(WorkspaceServiceMsg.ENV_UPDATED);
			socket.off(WorkspaceServiceMsg.EXECUTION_ADDED);
			socket.off(WorkspaceServiceMsg.MEMBERS_UPDATED);
			socket.off(WorkspaceServiceMsg.PERMISSION_DENIED);
		};
	}, [user, token, projectId, loadWorkspace]);

	// Render Breakpoints in Monaco Gutter
	useEffect(() => {
		const editor = editorRef.current;
		if (!editor || !activeFile) return;
		const lines = debugState.breakpoints[activeFile.path] ?? [];
		breakpointDecorationsRef.current?.clear();
		breakpointDecorationsRef.current = editor.createDecorationsCollection(
			lines.map((ln) => ({
				range: {
					startLineNumber: ln,
					startColumn: 1,
					endLineNumber: ln,
					endColumn: 1,
				},
				options: {
					isWholeLine: true,
					glyphMarginClassName: "renkei-breakpoint-glyph",
					className: "renkei-breakpoint-line",
				},
			})),
		);
	}, [debugState.breakpoints, activeFile]);

	const handleSelectFile = useCallback((file: FileNode) => {
		if (file.type !== "file") return;
		setActiveFileId(file.id);
		setOpenTabIds((prev) => (prev.includes(file.id) ? prev : [...prev, file.id]));
	}, []);

	const handleCloseTab = (fileId: string) => {
		setOpenTabIds((prev) => {
			const next = prev.filter((id) => id !== fileId);
			if (activeFileId === fileId) {
				setActiveFileId(next[next.length - 1] ?? null);
			}
			return next;
		});
	};

	const handleSaveFile = useCallback(async () => {
		if (!activeFile || !canEdit) return;
		try {
			await api.updateFile(projectId, activeFile.id, {
				content: activeFile.content,
				language: activeFile.language,
			});
			setDirtyIds((prev) => {
				const next = new Set(prev);
				next.delete(activeFile.id);
				return next;
			});
			toast.success(`Saved ${activeFile.name}`);
			void api.getGit(projectId).then((res) => setGit(res.git));
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save");
		}
	}, [activeFile, canEdit, projectId]);

	// Ctrl+S / Cmd+S shortcut
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
				e.preventDefault();
				void handleSaveFile();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [handleSaveFile]);

	const handleRunCode = async (override?: {
		code: string;
		language: string;
		filePath: string;
		stdin?: string;
	}) => {
		if (!canExecute) {
			toast.error("Your role does not have permission to execute code.");
			return;
		}
		const targetCode = override?.code ?? activeFile?.content ?? "";
		const targetLang = override?.language ?? activeFile?.language ?? "javascript";
		const targetPath = override?.filePath ?? activeFile?.path ?? "scratch";
		if (!targetCode.trim()) {
			toast.error("No code to execute.");
			return;
		}

		setIsRunning(true);
		try {
			const res = await api.executeCode(projectId, {
				fileId: activeFile?.id ?? null,
				filePath: targetPath,
				language: targetLang,
				code: targetCode,
				stdin: override?.stdin ?? stdinInput,
			});
			const rec = res.execution;
			setExecutions((prev) => [rec, ...prev]);
			setTerminalLogs((prev) => [
				...prev,
				{
					id: rec.id,
					kind: rec.status === "error" ? "error" : "output",
					header: `[${rec.userName}] ${rec.filePath} (${rec.language}) • ${rec.durationMs}ms • exit ${rec.exitCode}`,
					text: [rec.stdout, rec.stderr].filter(Boolean).join("\n") || "(no output)",
				},
			]);
			getSocket().emit(WorkspaceServiceMsg.EXECUTION_ADDED, {
				projectId,
				execution: rec,
			});

			// Sync runtime error to collaborative debugger if failed
			if (rec.status === "error" && rec.stderr) {
				getSocket().emit(WorkspaceServiceMsg.DEBUG_UPDATED, {
					projectId,
					action: "setError",
					errorInfo: {
						message: rec.stderr.split("\n")[0] || "Runtime Error",
						stack: rec.stderr,
						line: 1,
						filePath: rec.filePath,
						timestamp: rec.createdAt,
					},
				});
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Execution failed");
		} finally {
			setIsRunning(false);
		}
	};

	const handleTerminalCommand = (e: React.FormEvent) => {
		e.preventDefault();
		const cmd = terminalCmd.trim();
		if (!cmd) return;
		setTerminalCmd("");

		if (cmd === "clear") {
			setTerminalLogs([]);
			return;
		}
		if (cmd === "help") {
			setTerminalLogs((prev) => [
				...prev,
				{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
				{
					id: `o-${Date.now()}`,
					kind: "info",
					text: "Commands: help, clear, ls, run, env, git status, whoami",
				},
			]);
			return;
		}
		if (cmd === "ls") {
			setTerminalLogs((prev) => [
				...prev,
				{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
				{
					id: `o-${Date.now()}`,
					kind: "output",
					text: files.map((f) => `${f.type === "folder" ? "d" : "-"} ${f.path}`).join("\n"),
				},
			]);
			return;
		}
		if (cmd === "run") {
			void handleRunCode();
			return;
		}
		if (cmd === "env") {
			setTerminalLogs((prev) => [
				...prev,
				{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
				{
					id: `o-${Date.now()}`,
					kind: "output",
					text:
						project?.env.variables
							.map((v) => `${v.key}=${v.value}`)
							.join("\n") || "(no env vars)",
				},
			]);
			return;
		}
		if (cmd === "git status") {
			setTerminalLogs((prev) => [
				...prev,
				{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
				{
					id: `o-${Date.now()}`,
					kind: "output",
					text: `On branch ${git?.branch || "main"}\nChanges: ${git?.changes.length ?? 0}`,
				},
			]);
			return;
		}
		if (cmd === "whoami") {
			setTerminalLogs((prev) => [
				...prev,
				{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
				{
					id: `o-${Date.now()}`,
					kind: "output",
					text: `${user?.name} (@${user?.username}) — Role: ${role}`,
				},
			]);
			return;
		}

		setTerminalLogs((prev) => [
			...prev,
			{ id: `c-${Date.now()}`, kind: "command", text: `$ ${cmd}` },
			{
				id: `o-${Date.now()}`,
				kind: "info",
				text: `Unknown command '${cmd}'. Type 'help' for available commands.`,
			},
		]);
	};

	const fetchSmartSuggestions = async () => {
		if (!activeFile) return;
		try {
			const res = await api.getSuggestions({
				code: activeFile.content,
				language: activeFile.language,
			});
			setSuggestions(res.suggestions);
			toast.success(`Loaded ${res.suggestions.length} smart suggestions`);
		} catch {
			// Ignore
		}
	};

	const insertIntoEditor = (snippet: string) => {
		if (!editorRef.current || !canEdit) {
			toast.error("Read-only mode: cannot insert code.");
			return;
		}
		const editor = editorRef.current;
		const pos = editor.getPosition() ?? { lineNumber: 1, column: 1 };
		editor.executeEdits("ai-insert", [
			{
				range: {
					startLineNumber: pos.lineNumber,
					startColumn: pos.column,
					endLineNumber: pos.lineNumber,
					endColumn: pos.column,
				},
				text: `\n${snippet}\n`,
				forceMoveMarkers: true,
			},
		]);
		editor.focus();
	};

	if (authLoading) {
		return (
			<div className="dark flex min-h-screen items-center justify-center bg-[#020610] text-slate-300">
				Loading Renkei IDE...
			</div>
		);
	}

	if (!user) {
		return (
			<div className="dark flex min-h-screen items-center justify-center bg-[#020610] p-6 text-slate-100">
				<div className="max-w-md rounded-2xl border border-cyan-400/20 bg-slate-950/90 p-8 text-center">
					<Code2 className="mx-auto mb-3 size-10 text-cyan-400" />
					<h1 className="font-['Orbitron',sans-serif] text-xl font-bold">
						Sign in to open Workspace
					</h1>
					<p className="mt-2 text-sm text-slate-400">
						Authentication is required to enforce workspace permissions.
					</p>
					<div className="mt-5 flex flex-col gap-2">
						<Button
							onClick={() => {
								void demoLogin().catch((err: unknown) => {
									toast.error(
										err instanceof Error ? err.message : "Demo login failed",
									);
								});
							}}
							className="bg-linear-to-r from-cyan-400 to-violet-500 font-semibold text-slate-950"
						>
							<Sparkles className="mr-2 size-4" />
							Instant Demo Login
						</Button>
						<Link href={`/login?next=/workspace/${projectId}`}>
							<Button variant="outline" className="w-full border-slate-700">
								Sign In
							</Button>
						</Link>
					</div>
				</div>
			</div>
		);
	}

	if (loadingProject || !project) {
		return (
			<div className="dark flex min-h-screen items-center justify-center bg-[#020610] text-slate-300">
				{loadingProject ? "Loading project workspace..." : "Workspace not found."}
			</div>
		);
	}

	return (
		<div className="dark flex h-screen flex-col overflow-hidden bg-[#030714] text-slate-100">
			{/* Breakpoint glyph styling */}
			<style>{`
				.renkei-breakpoint-glyph {
					background: #ef4444;
					border-radius: 9999px;
					width: 10px !important;
					height: 10px !important;
					margin-left: 6px;
					margin-top: 5px;
				}
				.renkei-breakpoint-line {
					background: rgba(239, 68, 68, 0.09);
				}
			`}</style>

			{/* Top Native-Style Browser Tab Bar */}
			<div className="flex h-9 shrink-0 items-center justify-between border-b border-[#D4AF37] bg-[#0E1118] px-3 select-none">
				<div className="flex items-center">
					{/* Active Tab identical to user screenshot */}
					<div className="flex items-center gap-2.5 rounded-t-lg border-t-2 border-x-2 border-[#D4AF37] bg-[#0B0D12] px-3.5 py-1.5 shadow-[0_-2px_10px_rgba(212,175,55,0.2)]">
						<OlympusEmblem size={20} className="shrink-0" />
						<div className="flex flex-col items-start leading-none">
							<div className="flex items-center gap-1.5">
								<span className="font-['Cinzel',serif] text-xs font-black tracking-wider text-[#F0CE68]">
									RENKEI
								</span>
								<span className="text-[10px] text-[#D4AF37] font-serif">—</span>
								<span className="font-['Cinzel',serif] text-[10.5px] font-bold tracking-widest text-[#F4EFE6] uppercase">
									THE UNITY OF OLYMPUS
								</span>
							</div>
							<span className="mt-0.5 font-mono text-[9px] tracking-tight text-[#38BDF8]">
								Active Sanctum • Node Alpha
							</span>
						</div>
						<span className="ml-3 inline-block size-2 rounded-full bg-[#EAB308] shadow-[0_0_8px_#F0CE68]" />
					</div>

					{/* Inactive Tab 1 */}
					<Link
						href="/dashboard"
						className="ml-1 hidden sm:flex items-center gap-1.5 rounded-t-lg border-t-2 border-x-2 border-transparent px-3 py-1.5 text-[11px] text-[#E6DEC8]/50 hover:bg-[#121620] hover:text-[#E6DEC8] transition"
					>
						<span className="font-['Cinzel',serif]">Avishkar Fest</span>
					</Link>

					{/* Inactive Tab 2 */}
					<div className="ml-1 hidden md:flex items-center gap-1.5 rounded-t-lg border-t-2 border-x-2 border-transparent px-3 py-1.5 text-[11px] text-[#E6DEC8]/50">
						<span className="font-['Cinzel',serif]">Electromania ✦</span>
					</div>
				</div>

				{/* Right window beads / breadcrumb */}
				<div className="flex items-center gap-3">
					<span className="hidden font-mono text-[10px] text-[#D4AF37]/70 lg:inline">
						✦ ECHOES OF OLYMPUS • CLOUD IDE ✦
					</span>
					<div className="flex items-center gap-1.5">
						<div className="h-2 w-2 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/40 shadow-[0_0_6px_#D4AF37]" />
						<div className="h-2 w-2 rounded-full border border-[#38BDF8]/60 bg-[#38BDF8]/40 shadow-[0_0_6px_#38BDF8]" />
						<div className="h-2 w-2 rounded-full border border-[#F97316]/60 bg-[#F97316]/40 shadow-[0_0_6px_#F97316]" />
					</div>
				</div>
			</div>

			{/* Top Sanctum Command Bar */}
			<header className="flex h-12 shrink-0 items-center justify-between border-b border-[#D4AF37]/30 bg-[#0B0D12] px-3 shadow-[0_4px_20px_rgba(0,0,0,0.6)]">
				<div className="flex items-center gap-2.5">
					<Link
						href="/dashboard"
						className="rounded-md p-1.5 text-[#E6DEC8]/70 hover:bg-[#121620] hover:text-[#F0CE68] border border-transparent hover:border-[#D4AF37]/30 transition"
						title="Return to Olympian Dashboard"
					>
						<ArrowLeft className="size-4" />
					</Link>
					<div className="flex items-center gap-2">
						<OlympusEmblem size={22} />
						<div className="flex items-center gap-1.5 leading-none">
							<span className="font-['Cinzel',serif] text-xs font-bold tracking-wider text-[#F0CE68]">
								RENKEI
							</span>
							<span className="text-[10px] text-[#D4AF37]/60">•</span>
							<span className="font-semibold text-[#F4EFE6] text-xs max-w-[140px] truncate sm:max-w-none">
								{project.name}
							</span>
						</div>
						<span className="rounded border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 font-['Cinzel',serif] text-[9.5px] font-bold tracking-wider text-[#F0CE68]">
							{role === "OWNER" ? "✦ ZEUS" : role === "EDITOR" ? "⚒ FORGE" : "👁 ORACLE"}
						</span>
					</div>
				</div>

				{/* Center Sanctum Execution Controls */}
				<div className="flex items-center gap-2">
					<Input
						placeholder="stdin..."
						value={stdinInput}
						onChange={(e) => setStdinInput(e.target.value)}
						className="hidden h-7 w-28 border-[#D4AF37]/30 bg-[#121620] font-mono text-xs text-[#F4EFE6] placeholder:text-[#E6DEC8]/40 focus-visible:ring-[#D4AF37]/50 lg:block"
					/>
					<Button
						size="sm"
						disabled={isRunning || !canExecute}
						onClick={() => void handleRunCode()}
						className={`h-7 px-3 text-xs font-bold font-['Cinzel',serif] tracking-wider transition-all duration-300 ${isRunning
							? "bg-[#F97316] text-[#0B0D12] animate-pulse"
							: "bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.4)] hover:brightness-110"
							}`}
						title="Ignite & Execute Code"
					>
						<Flame className="mr-1 size-3.5 fill-current" />
						{isRunning ? "IGNITING..." : "IGNITE"}
					</Button>
					<Button
						size="sm"
						variant="outline"
						onClick={() => void fetchSmartSuggestions()}
						className="hidden h-7 border-[#A78BFA]/40 bg-[#A78BFA]/10 px-2.5 text-xs text-[#A78BFA] hover:bg-[#A78BFA]/20 sm:flex"
					>
						<Sparkles className="mr-1 size-3.5" />
						Oracle
					</Button>
				</div>

				{/* Right Sanctum Collaboration & Voice Controls */}
				<div className="flex items-center gap-1.5 shrink-0">
					<VoiceBar users={onlineUsers} myCustomId={myCustomId} />

					<Button
						size="sm"
						variant={showVideo ? "default" : "outline"}
						onClick={() => setShowVideo((v) => !v)}
						className={`h-7 px-2 text-xs ${showVideo
							? "bg-[#D4AF37] text-[#0B0D12]"
							: "border-[#D4AF37]/30 bg-[#121620] text-[#E6DEC8] hover:text-[#F0CE68]"
							}`}
						title="Toggle Video & Voice Panel"
					>
						<Video className="mr-1 size-3.5" />
						<span className="hidden lg:inline">Video</span>
					</Button>

					<Button
						size="sm"
						variant={showNotepad ? "default" : "outline"}
						onClick={() => setShowNotepad((n) => !n)}
						className={`h-7 px-2 text-xs ${showNotepad
							? "bg-[#D4AF37] text-[#0B0D12]"
							: "border-[#D4AF37]/30 bg-[#121620] text-[#E6DEC8] hover:text-[#F0CE68]"
							}`}
						title="Toggle Shared Scrolls"
					>
						<NotebookPen className="mr-1 size-3.5" />
						<span className="hidden lg:inline">Scrolls</span>
					</Button>

					<Button
						size="sm"
						variant="outline"
						onClick={() => openGithubRef.current?.openDialog()}
						className="hidden h-7 border-[#D4AF37]/30 bg-[#121620] px-2 text-xs text-[#E6DEC8] hover:text-[#F0CE68] xl:flex"
						title="Open from GitHub"
					>
						<FolderGit2 className="mr-1 size-3.5 text-[#38BDF8]" />
						Open
					</Button>

					<Button
						size="sm"
						variant="outline"
						onClick={() => saveGithubRef.current?.openDialog()}
						className="hidden h-7 border-[#D4AF37]/30 bg-[#121620] px-2 text-xs text-[#E6DEC8] hover:text-[#F0CE68] xl:flex"
						title="Save to GitHub"
					>
						<UploadCloud className="mr-1 size-3.5 text-[#A78BFA]" />
						Push
					</Button>

					<FollowUser users={userMap.getAll()} />

					<Button
						size="sm"
						variant="outline"
						onClick={() => setShowHistoryDrawer(true)}
						className="h-7 border-[#D4AF37]/30 bg-[#121620] px-2 text-xs text-[#E6DEC8] hover:text-[#F0CE68]"
						title="Execution Chronicles"
					>
						<History className="mr-1 size-3.5 text-[#38BDF8]" />
						<span className="hidden md:inline">Chronicles</span>
					</Button>

					<Button
						size="sm"
						variant={showPreview ? "default" : "outline"}
						onClick={() => setShowPreview((p) => !p)}
						className={`h-7 px-2 text-xs ${showPreview
							? "bg-[#34D399] text-[#0B0D12]"
							: "border-[#D4AF37]/30 bg-[#121620] text-[#E6DEC8] hover:text-[#34D399]"
							}`}
						title="Toggle Live Sanctuary Preview"
					>
						<Eye className="mr-1 size-3.5" />
						<span className="hidden md:inline">Preview</span>
					</Button>

					<Button
						size="sm"
						variant="outline"
						onClick={() => setShowCollabDrawer(true)}
						className="h-7 border-[#D4AF37]/60 bg-gradient-to-r from-[#D4AF37]/25 to-[#F0CE68]/15 px-3 text-xs font-semibold text-[#F0CE68] hover:bg-[#D4AF37]/35 shadow-[0_0_12px_rgba(212,175,55,0.25)] transition flex items-center"
						title="Invite Collaborators & Manage Permissions"
					>
						<UserPlus className="mr-1.5 size-3.5 text-[#F0CE68]" />
						<span>Invite / Share</span>
						<span className="ml-1.5 rounded-full bg-[#D4AF37]/30 px-1.5 py-0.2 font-mono text-[10px] text-white">
							{Object.keys(onlineUsers).length || 1}
						</span>
					</Button>
				</div>
			</header>

			{/* Main IDE Body */}
			<div className="flex flex-1 overflow-hidden">
				{/* Left Activity Bar */}
				<aside className="flex w-11 shrink-0 flex-col items-center gap-2 border-r border-[#D4AF37]/20 bg-[#0B0D12] py-2">
					{(
						[
							{ id: "explorer", icon: Files, label: "Explorer Sanctuary" },
							{ id: "git", icon: GitBranch, label: "Hephaestus Git Forge" },
							{ id: "debug", icon: Bug, label: "Debugger" },
							{ id: "env", icon: ServerCog, label: "Olympian Environment" },
							{ id: "ai", icon: Bot, label: "Athena AI Oracle" },
						] as const
					).map((item) => {
						const Icon = item.icon;
						const active = sidebarTab === item.id;
						return (
							<button
								key={item.id}
								type="button"
								title={item.label}
								onClick={() => setSidebarTab(item.id)}
								className={`rounded-lg p-2 transition ${active
									? "border border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F0CE68] shadow-[0_0_12px_rgba(212,175,55,0.25)]"
									: "text-[#E6DEC8]/50 hover:bg-[#121620] hover:text-[#F4EFE6]"
									}`}
							>
								<Icon className="size-4" />
							</button>
						);
					})}
				</aside>

				<ResizablePanelGroup direction="horizontal" className="flex-1">
					{/* Sidebar Panel */}
					<ResizablePanel
						defaultSize={20}
						minSize={14}
						maxSize={35}
						className="border-r border-[#D4AF37]/20 bg-[#121620]"
					>
						{sidebarTab === "explorer" && (
							<FileTree
								projectId={projectId}
								files={files}
								activeFileId={activeFileId}
								canEdit={canEdit}
								onSelectFile={handleSelectFile}
								onFilesChanged={(updated, broadcast) => {
									setFiles(updated);
									if (broadcast) {
										getSocket().emit(
											WorkspaceServiceMsg.FILE_TREE_UPDATED,
											projectId,
										);
									}
								}}
							/>
						)}
						{sidebarTab === "git" && (
							<GitPanel
								projectId={projectId}
								git={git}
								canManageGit={canManageGit}
								onGitUpdated={(updated) => {
									setGit(updated);
									getSocket().emit(WorkspaceServiceMsg.GIT_UPDATED, projectId);
								}}
							/>
						)}
						{sidebarTab === "debug" && (
							<DebugPanel
								debugState={debugState}
								onToggleBreakpoint={(filePath, line) => {
									getSocket().emit(WorkspaceServiceMsg.DEBUG_UPDATED, {
										projectId,
										action: "toggleBreakpoint",
										filePath,
										line,
									});
								}}
								onAddWatch={(expression) => {
									getSocket().emit(WorkspaceServiceMsg.DEBUG_UPDATED, {
										projectId,
										action: "addWatch",
										expression,
									});
								}}
								onRemoveWatch={(watchId) => {
									getSocket().emit(WorkspaceServiceMsg.DEBUG_UPDATED, {
										projectId,
										action: "removeWatch",
										watchId,
									});
								}}
								onClearError={() => {
									getSocket().emit(WorkspaceServiceMsg.DEBUG_UPDATED, {
										projectId,
										action: "setError",
										errorInfo: null,
									});
								}}
								onJumpToLine={(filePath, line) => {
									const target = files.find((f) => f.path === filePath);
									if (target) {
										handleSelectFile(target);
										setTimeout(() => {
											editorRef.current?.revealLineInCenter(line);
											editorRef.current?.setPosition({
												lineNumber: line,
												column: 1,
											});
										}, 60);
									}
								}}
							/>
						)}
						{sidebarTab === "env" && (
							<EnvPanel
								projectId={projectId}
								env={project.env}
								canManageEnv={canManageEnv}
								onEnvUpdated={(env: ProjectEnv) => {
									setProject((prev) => (prev ? { ...prev, env } : prev));
									getSocket().emit(WorkspaceServiceMsg.ENV_UPDATED, projectId);
								}}
							/>
						)}
						{sidebarTab === "ai" && (
							<AiAssistantPanel
								code={activeFile?.content ?? ""}
								language={activeFile?.language ?? "plaintext"}
								filePath={activeFile?.path ?? "untitled"}
								getSelection={() => {
									const ed = editorRef.current;
									const sel = ed?.getSelection();
									if (!ed || !sel) return "";
									return ed.getModel()?.getValueInRange(sel) ?? "";
								}}
								onInsertCode={insertIntoEditor}
							/>
						)}
					</ResizablePanel>

					<ResizableHandle className="bg-slate-800/80 hover:bg-cyan-400/40" />

					{/* Center Editor + Terminal */}
					<ResizablePanel defaultSize={80} minSize={40}>
						<ResizablePanelGroup direction="vertical">
							{/* Editor + Optional Live Preview */}
							<ResizablePanel defaultSize={70} minSize={30}>
								<div className="flex h-full flex-col">
									{/* File Tabs */}
									<div className="flex h-9 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/90 px-2">
										<div className="flex items-center gap-1 overflow-x-auto">
											{openTabIds.map((id) => {
												const f = files.find((item) => item.id === id);
												if (!f) return null;
												const isActive = id === activeFileId;
												const isDirty = dirtyIds.has(id);
												return (
													<div
														key={id}
														onClick={() => setActiveFileId(id)}
														className={`flex cursor-pointer items-center gap-1.5 rounded-t-md border-b-2 px-3 py-1.5 text-xs transition ${isActive
															? "border-[#D4AF37] bg-[#121620] text-[#F4EFE6] font-semibold shadow-[0_-2px_10px_rgba(212,175,55,0.1)]"
															: "border-transparent text-[#E6DEC8]/50 hover:bg-[#121620]/50 hover:text-[#E6DEC8]"
															}`}
													>
														<span>{f.name}</span>
														{isDirty && (
															<span className="size-1.5 rounded-full bg-[#D4AF37] shadow-[0_0_6px_#D4AF37]" />
														)}
														<button
															type="button"
															onClick={(e) => {
																e.stopPropagation();
																handleCloseTab(id);
															}}
															className="ml-1 rounded p-0.5 hover:bg-[#D4AF37]/20 hover:text-[#F0CE68]"
														>
															<X className="size-3" />
														</button>
													</div>
												);
											})}
										</div>

										{activeFile && (
											<div className="flex items-center gap-2">
												<select
													value={activeFile.language}
													disabled={!canEdit}
													onChange={(e) => {
														const nextLang = e.target.value;
														setFiles((prev) =>
															prev.map((f) =>
																f.id === activeFile.id
																	? { ...f, language: nextLang }
																	: f,
															),
														);
														if (monacoRef.current && editorRef.current?.getModel()) {
															monacoRef.current.editor.setModelLanguage(
																editorRef.current.getModel()!,
																nextLang,
															);
														}
													}}
													className="rounded border border-[#D4AF37]/35 bg-[#121620] px-2 py-0.5 font-mono text-[11px] text-[#F0CE68] focus:border-[#D4AF37] outline-none"
												>
													{LANGUAGES.map((l) => (
														<option key={l} value={l} className="bg-[#0B0D12] text-[#F4EFE6]">
															{l}
														</option>
													))}
												</select>
												{canEdit && (
													<Button
														size="sm"
														variant="outline"
														className="h-6 border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 text-xs font-semibold text-[#F0CE68] hover:bg-[#D4AF37]/25"
														onClick={() => void handleSaveFile()}
													>
														<Save className="mr-1 size-3" />
														Save
													</Button>
												)}
											</div>
										)}
									</div>

									{/* Smart Suggestions Bar */}
									{suggestions.length > 0 && (
										<div className="flex items-center gap-2 overflow-x-auto border-b border-cyan-400/15 bg-cyan-950/25 px-3 py-1.5 text-xs">
											<span className="shrink-0 font-semibold text-cyan-300">
												Suggestions:
											</span>
											{suggestions.map((s) => (
												<button
													key={s.id}
													type="button"
													title={s.detail}
													onClick={() => insertIntoEditor(s.insertText)}
													className="shrink-0 rounded border border-cyan-400/25 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-cyan-500/20"
												>
													+ {s.label}
												</button>
											))}
											<button
												type="button"
												onClick={() => setSuggestions([])}
												className="ml-auto text-slate-400 hover:text-white"
											>
												<X className="size-3.5" />
											</button>
										</div>
									)}

									{/* Monaco + Live Preview */}
									<div className="flex flex-1 overflow-hidden">
										<div className="flex-1 overflow-hidden">
											{activeFile ? (
												<Editor
													key={activeFile.id}
													path={activeFile.path}
													defaultValue={activeFile.content}
													language={activeFile.language}
													theme={user.preferences?.theme || "vs-dark"}
													options={{
														readOnly: !canEdit,
														fontSize: user.preferences?.fontSize || 14,
														tabSize: user.preferences?.tabSize || 2,
														glyphMargin: true,
														minimap: { enabled: true },
														automaticLayout: true,
													}}
													onMount={(editor, monacoInst) => {
														editorRef.current = editor;
														monacoRef.current = monacoInst;

														// Breakpoint gutter click
														editor.onMouseDown((e) => {
															if (
																e.target.type ===
																monacoInst.editor.MouseTargetType
																	.GUTTER_GLYPH_MARGIN ||
																e.target.type ===
																monacoInst.editor.MouseTargetType
																	.GUTTER_LINE_NUMBERS
															) {
																const line = e.target.position?.lineNumber;
																if (line && activeFileIdRef.current) {
																	const f = files.find(
																		(item) =>
																			item.id === activeFileIdRef.current,
																	);
																	if (f) {
																		getSocket().emit(
																			WorkspaceServiceMsg.DEBUG_UPDATED,
																			{
																				projectId,
																				action: "toggleBreakpoint",
																				filePath: f.path,
																				line,
																			},
																		);
																	}
																}
															}
														});

														// Cursor broadcast
														editor.onDidChangeCursorSelection((e) => {
															setCursorPos({
																line: e.selection.positionLineNumber,
																column: e.selection.positionColumn,
															});
															if (activeFileIdRef.current) {
																getSocket().emit(
																	WorkspaceServiceMsg.FILE_CURSOR,
																	{
																		projectId,
																		fileId: activeFileIdRef.current,
																		cursor: [
																			e.selection.positionLineNumber,
																			e.selection.positionColumn,
																			e.selection.startLineNumber,
																			e.selection.startColumn,
																			e.selection.endLineNumber,
																			e.selection.endColumn,
																		],
																	},
																);
															}
														});
													}}
													onChange={(value, ev) => {
														const nextVal = value ?? "";
														setFiles((prev) =>
															prev.map((f) =>
																f.id === activeFile.id
																	? { ...f, content: nextVal }
																	: f,
															),
														);
														setDirtyIds((prev) => {
															const next = new Set(prev);
															next.add(activeFile.id);
															return next;
														});
														if (!skipRemoteEmitRef.current) {
															for (const ch of ev.changes) {
																getSocket().emit(
																	WorkspaceServiceMsg.FILE_EDIT,
																	{
																		projectId,
																		fileId: activeFile.id,
																		op: [
																			ch.text,
																			ch.range.startLineNumber,
																			ch.range.startColumn,
																			ch.range.endLineNumber,
																			ch.range.endColumn,
																		],
																		content: nextVal,
																	},
																);
															}
														}
													}}
												/>
											) : (
												<div className="flex h-full items-center justify-center text-sm text-slate-500">
													Select a file from the Explorer to start coding.
												</div>
											)}
										</div>

										{showPreview && (
											<div className="w-2/5 border-l border-slate-800 bg-white">
												<LivePreview value={activeFile?.content ?? ""} />
											</div>
										)}
										{showNotepad && (
											<div className="w-1/3 border-l border-slate-800 bg-slate-950">
												<Notepad markdown={mdContent} />
											</div>
										)}
										{showVideo && (
											<div className="w-72 border-l border-slate-800 bg-slate-950">
												<WebcamStream users={userMap.getAll()} />
											</div>
										)}
									</div>
								</div>
							</ResizablePanel>

							<ResizableHandle className="bg-[#D4AF37]/25 hover:bg-[#D4AF37]/60" />

							{/* Integrated Olympian Terminal */}
							<ResizablePanel
								defaultSize={30}
								minSize={15}
								className="flex flex-col bg-[#0B0D12]"
							>
								<div className="flex h-8 shrink-0 items-center justify-between border-b border-[#D4AF37]/20 bg-[#121620] px-3">
									<span className="flex items-center gap-1.5 font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase">
										<TerminalIcon className="size-3.5 text-[#D4AF37]" />
										Olympian Terminal ✦
									</span>
									<div className="flex items-center gap-3 text-[11px] text-[#E6DEC8]/60">
										<span className="font-mono">
											Ln {cursorPos.line}, Col {cursorPos.column}
										</span>
										<Button
											size="sm"
											variant="ghost"
											className="h-5 px-2 text-[11px] font-mono text-[#D4AF37] hover:bg-[#D4AF37]/10 hover:text-[#F0CE68]"
											onClick={() => setTerminalLogs([])}
										>
											Clear
										</Button>
									</div>
								</div>

								<div className="flex-1 space-y-2 overflow-y-auto p-3 font-mono text-xs">
									{terminalLogs.map((log) => (
										<div key={log.id} className="whitespace-pre-wrap">
											{log.header && (
												<div className="text-[11px] text-[#38BDF8]">
													{log.header}
												</div>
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

								<form
									onSubmit={handleTerminalCommand}
									className="flex items-center gap-2 border-t border-[#D4AF37]/20 bg-[#121620]/60 px-3 py-1.5 font-mono text-xs"
								>
									<span className="font-bold text-[#D4AF37]">✦ olympus@renkei ~ $</span>
									<input
										value={terminalCmd}
										onChange={(e) => setTerminalCmd(e.target.value)}
										placeholder="Type command (help, ls, run, env, git status, clear)..."
										className="flex-1 bg-transparent text-[#F4EFE6] outline-none placeholder:text-[#E6DEC8]/30"
									/>
								</form>
							</ResizablePanel>
						</ResizablePanelGroup>
					</ResizablePanel>
				</ResizablePanelGroup>
			</div>

			{/* GitHub Dialogs */}
			<OpenFromGithubDialog
				ref={openGithubRef}
				editor={editorRef.current}
				monaco={monacoRef.current}
			/>
			<SaveToGithubDialog ref={saveGithubRef} editor={editorRef.current} />

			{/* Drawers */}
			<CollaborationDrawer
				open={showCollabDrawer}
				onOpenChange={setShowCollabDrawer}
				projectId={projectId}
				currentUserRole={role}
				members={members}
				invites={invites}
				onlineUsers={onlineUsers}
				onMembersChanged={() => {
					void loadWorkspace();
					getSocket().emit(WorkspaceServiceMsg.MEMBERS_UPDATED, projectId);
				}}
			/>

			<ExecutionHistoryDrawer
				open={showHistoryDrawer}
				onOpenChange={setShowHistoryDrawer}
				executions={executions}
				canExecute={canExecute}
				onInspectExecution={(exec) => {
					setTerminalLogs((prev) => [
						...prev,
						{
							id: `inspect-${exec.id}-${Date.now()}`,
							kind: exec.status === "error" ? "error" : "output",
							header: `[History] ${exec.filePath} (${exec.language}) • ${exec.durationMs}ms • exit ${exec.exitCode}`,
							text: [exec.stdout, exec.stderr].filter(Boolean).join("\n") || "(no output)",
						},
					]);
				}}
				onRerunExecution={(exec) => {
					void handleRunCode({
						code: exec.code,
						language: exec.language,
						filePath: exec.filePath,
						stdin: exec.stdin,
					});
				}}
			/>
		</div>
	);
}
