/**
 * Room page component that provides collaborative coding environment.
 * Features:
 * - Real-time code synchronization
 * - Multi-cursor support
 * - Resizable panels for editor, terminal, preview
 * - Room-based collaboration
 * - Space-themed UI matching the landing page aesthetic
 *
 * By Kunal Das
 */

"use client";

import type { User } from "@/types/user";
import { CodeServiceMsg, RoomServiceMsg } from "@/types/message";
import type { ExecutionResult } from "@/types/terminal";
import type { Monaco } from "@monaco-editor/react";
import { ArrowLeft } from "lucide-react";
import type { editor as MonacoEditor } from "monaco-editor";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
	type Dispatch,
	memo,
	type SetStateAction,
	useCallback,
	useEffect,
	useState,
} from "react";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";

import { CodeEditor } from "@/components/code-editor";
import { AwarenessBar } from "@/components/collab/awareness-bar";
import { FollowUser } from "@/components/follow-user";
import { LeaveButton } from "@/components/leave-button";
import { LivePreview } from "@/components/live-preview";
import { Notepad } from "@/components/notepad";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import { RemotePointers } from "@/components/remote-pointers";
import { RunButton } from "@/components/run-button";
import { SettingsButton } from "@/components/settings-button";
import { ShareButton } from "@/components/share-button";
import { Spinner } from "@/components/spinner";
import {
	StatusBar,
	type StatusBarCursorPosition,
} from "@/components/status-bar";
import { Terminal } from "@/components/terminal";
import { Toolbar } from "@/components/toolbar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from "@/components/ui/resizable";
import { UserList } from "@/components/user-list";
import { WebcamStream } from "@/components/webcam-stream";
import { executeCode as executeCodeAction } from "@/actions/execute";
import { useThemeColor } from "@/hooks/use-theme-color";
import {
	type AwarenessPeerState,
	SanctumCollabSession,
	type SyncTransportStatus,
	pickRealmColor,
} from "@/lib/collab/yjs-sanctum";
import {
	ExecutionQueueController,
	type RunQueueSnapshot,
} from "@/lib/execution/run-queue";
import { initEditorTheme } from "@/lib/init-editor-theme";
import { storage } from "@/lib/services/storage";
import { userMap } from "@/lib/services/user-map";
import { getSocket } from "@/lib/socket";
import { cn, leaveRoom } from "@/lib/utils";
import { ExecutionResultType } from "@/types/terminal";

const MemoizedToolbar = memo(function MemoizedToolbar({
	monaco,
	editor,
	roomId,
	users,
	setOutput,
	onEnqueueRun,
	onCancelActiveRun,
	queuedCount,
	showNotepad,
	showTerminal,
	showWebcam,
	showLivePreview,
	setShowNotepad,
	setShowTerminal,
	setShowWebcam,
	setShowLivePreview,
}: {
	monaco: Monaco;
	editor: MonacoEditor.IStandaloneCodeEditor;
	roomId: string;
	users: User[];
	setOutput: Dispatch<SetStateAction<ExecutionResult[]>>;
	onEnqueueRun?: (args: string[], stdin: string) => void;
	onCancelActiveRun?: () => void;
	queuedCount?: number;
	showNotepad: boolean;
	showTerminal: boolean;
	showWebcam: boolean;
	showLivePreview: boolean;
	setShowNotepad: Dispatch<SetStateAction<boolean>>;
	setShowTerminal: Dispatch<SetStateAction<boolean>>;
	setShowWebcam: Dispatch<SetStateAction<boolean>>;
	setShowLivePreview: Dispatch<SetStateAction<boolean>>;
}) {
	return (
		<div className="flex w-full flex-wrap items-center justify-between gap-2 bg-[#0B0D12] border-b border-[#D4AF37]/25 px-3 py-1.5 select-none">
			<div
				aria-label="Editor Toolbar"
				className="animate-fade-in-top flex items-center gap-2"
				role="group"
			>
				<Toolbar
					editor={editor}
					monaco={monaco}
					setShowLivePreview={setShowLivePreview}
					setShowNotepad={setShowNotepad}
					setShowTerminal={setShowTerminal}
					setShowWebcam={setShowWebcam}
					showLivePreview={showLivePreview}
					showNotepad={showNotepad}
					showTerminal={showTerminal}
					showWebcam={showWebcam}
				/>
			</div>
			<RunButton
				editor={editor}
				monaco={monaco}
				onCancelActiveRun={onCancelActiveRun}
				onEnqueueRun={onEnqueueRun}
				queuedCount={queuedCount}
				setOutput={setOutput}
			/>
			<nav aria-label="Collaboration Tools">
				<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
					<UserList users={users} />
					<ShareButton roomId={roomId} />
					<FollowUser users={users} />
					<SettingsButton editor={editor} monaco={monaco} />
					<LeaveButton />
				</div>
			</nav>
		</div>
	);
});

const MemoizedNotepad = memo(function MemoizedNotepad({
	markdown,
}: {
	markdown: string;
}) {
	return <Notepad markdown={markdown} />;
});

const MemoizedTerminal = memo(function MemoizedTerminal({
	results,
	setResults,
	queueSnapshot,
}: {
	results: ExecutionResult[];
	setResults: Dispatch<SetStateAction<ExecutionResult[]>>;
	queueSnapshot: RunQueueSnapshot;
}) {
	return (
		<Terminal
			queueSnapshot={queueSnapshot}
			results={results}
			setResults={setResults}
		/>
	);
});

const MemoizedWebcamStream = memo(function MemoizedWebcamStream({
	users,
}: {
	users: User[];
}) {
	return <WebcamStream users={users} />;
});

const MemoizedLivePreview = memo(function MemoizedLivePreview({
	value,
}: {
	value: string;
}) {
	return <LivePreview value={value} />;
});

const MemoizedStatusBar = memo(function MemoizedStatusBar({
	monaco,
	editor,
	cursorPosition,
}: {
	monaco: Monaco;
	editor: MonacoEditor.IStandaloneCodeEditor;
	cursorPosition: StatusBarCursorPosition;
}) {
	return (
		<StatusBar
			cursorPosition={cursorPosition}
			editor={editor}
			monaco={monaco}
		/>
	);
});

export default function Room() {
	const params = useParams();
	const roomId = String(params.roomId);
	const router = useRouter();
	const socket = getSocket();
	useThemeColor();

	const [showNotepad, setShowNotepad] = useState(true);
	const [showTerminal, setShowTerminal] = useState(true);
	const [showWebcam, setShowWebcam] = useState(true);
	const [showLivePreview, setShowLivePreview] = useState(true);
	const [code, setCode] = useState<string | null>(null);
	const [debouncedCode] = useDebounce(code, 300);
	const [monaco, setMonaco] = useState<Monaco | null>(null);
	const [editor, setEditor] =
		useState<MonacoEditor.IStandaloneCodeEditor | null>(null);
	const [cursorPosition, setCursorPosition] = useState<StatusBarCursorPosition>(
		{
			line: 1,
			column: 1,
			selected: 0,
		},
	);

	const [users, setUsers] = useState<User[]>([]);
	const [defaultCode, setDefaultCode] = useState<string | null>(null);
	const [mdContent, setMdContent] = useState<string | null>(null);
	const [output, setOutput] = useState<ExecutionResult[]>([]);
	const [awarenessPeers, setAwarenessPeers] = useState<AwarenessPeerState[]>([]);
	const [yjsSyncStatus, setYjsSyncStatus] =
		useState<SyncTransportStatus>("local-crdt");
	const [collabSession, setCollabSession] =
		useState<SanctumCollabSession | null>(null);
	const [queueController, setQueueController] =
		useState<ExecutionQueueController | null>(null);
	const [queueSnapshot, setQueueSnapshot] = useState<RunQueueSnapshot>({
		priorityRule: "FIFO",
		activeJob: null,
		queuedJobs: [],
		completedJobs: [],
		latestCompletedJob: null,
		driftNotice: null,
	});

	const disconnect = useCallback(() => {
		leaveRoom();
		socket.disconnect();
	}, [socket]);

	// Memoized socket event handlers
	const handleUsersUpdate = useCallback((usersDict: Record<string, string>) => {
		userMap.clear();
		userMap.addBulk(usersDict);
		setUsers(userMap.getAll());
	}, []);

	const handleCodeReceive = useCallback((code: string) => {
		setDefaultCode(code);
	}, []);

	const handleMarkdownReceive = useCallback((md: string) => {
		setMdContent(md);
	}, []);

	const handleTerminalReceive = useCallback((result: ExecutionResult) => {
		setOutput((prev) => [...prev, result]);
	}, []);

	useEffect(() => {
		if (!socket.connected || !storage.getUserId()) {
			// use whatever key your join flow writes
			router.replace(`/?room=${roomId}`);
			return; // ← critical: prevent emitting SYNC events on a dead session
		}

		// Full state sync on initial page load
		socket.emit(RoomServiceMsg.SYNC_USERS);
		socket.emit(CodeServiceMsg.SYNC_CODE);
		socket.emit(RoomServiceMsg.SYNC_MD);

		// Re-sync on reconnection only if connection state recovery fails.
		// When socket.recovered is true, rooms and missed packets are restored
		// automatically by the server, so no manual sync is needed.
		const handleReconnect = () => {
			if (!socket.recovered) {
				socket.emit(RoomServiceMsg.SYNC_USERS);
				socket.emit(CodeServiceMsg.SYNC_CODE);
				socket.emit(RoomServiceMsg.SYNC_MD);
			}
		};
		socket.on("connect", handleReconnect);

		const handleTerminate = () => {
			toast.error("This room has been terminated by the host.");
			storage.clear();
			router.replace("/");
		};

		socket.on(RoomServiceMsg.SYNC_USERS, handleUsersUpdate);
		socket.on(CodeServiceMsg.SYNC_CODE, handleCodeReceive);
		socket.on(RoomServiceMsg.UPDATE_MD, handleMarkdownReceive);
		socket.on(CodeServiceMsg.UPDATE_TERM, handleTerminalReceive);
		socket.on(RoomServiceMsg.TERMINATE, handleTerminate);

		window.addEventListener("popstate", disconnect);

		initEditorTheme();

		return () => {
			window.removeEventListener("popstate", disconnect);
			socket.off("connect", handleReconnect);
			socket.off(RoomServiceMsg.SYNC_USERS);
			socket.off(CodeServiceMsg.SYNC_CODE);
			socket.off(CodeServiceMsg.UPDATE_LANG);
			socket.off(RoomServiceMsg.UPDATE_MD);
			socket.off(CodeServiceMsg.UPDATE_TERM);
			socket.off(RoomServiceMsg.TERMINATE);
			userMap.clear();
		};
	}, [
		disconnect,
		roomId,
		router,
		socket,
		handleUsersUpdate,
		handleCodeReceive,
		handleMarkdownReceive,
		handleTerminalReceive,
	]);

	const handleMonacoSetup = useCallback((monacoInstance: Monaco) => {
		setMonaco(monacoInstance);
	}, []);

	const handleEditorSetup = useCallback(
		(editorInstance: MonacoEditor.IStandaloneCodeEditor) => {
			setEditor(editorInstance);
		},
		[],
	);

	// Initialize Yjs + Hocuspocus Awareness session & FIFO Execution Queue for this Room
	useEffect(() => {
		const uid = storage.getUserId();
		const displayName = (uid ? userMap.get(uid) : undefined) || "Zeus";

		const ctrl = new ExecutionQueueController(async (job, signal) => {
			if (signal.aborted) {
				throw new DOMException("Aborted", "AbortError");
			}
			const startedAt = Date.now();
			const result = await executeCodeAction({
				code: job.codeSnapshot,
				language: job.language,
				args: job.args,
				stdin: job.stdin,
			});

			const attributedResult: ExecutionResult = {
				...result,
				runId: job.runId,
				runNumber: job.runNumber,
				triggeredBy: job.triggeredBy,
				triggeredByColor: job.triggeredByColor,
				filePath: job.filePath,
				snapshotHash: job.snapshotHash,
				docVersion: job.docVersion,
				statusLabel: result.run.code === 0 ? "Completed" : "Error",
				timestamp: new Date(),
				executionTime: result.executionTime || Date.now() - startedAt,
				type: ExecutionResultType.OUTPUT,
			};

			setOutput((prev) => [...prev, attributedResult]);
			socket.emit(CodeServiceMsg.UPDATE_TERM, attributedResult);

			return {
				stdout: result.run.stdout,
				stderr: result.run.stderr,
				compileOutput: result.run.compileOutput,
				message: result.run.message,
				exitCode: result.run.code,
				durationMs: attributedResult.executionTime ?? 10,
				detectedLanguage: result.language,
				judge0Token: result.judge0Token,
				judge0StatusId: result.judge0StatusId,
				judge0Status: result.judge0Status,
				time: result.time,
				memory: result.memory,
				provider: result.provider,
			};
		});

		const unsub = ctrl.subscribe((snap) => {
			setQueueSnapshot(snap);
			socket.emit(CodeServiceMsg.EXEC, snap.activeJob !== null);
		});
		setQueueController(ctrl);

		const session = new SanctumCollabSession({
			documentName: `room:${roomId}`,
			userName: displayName,
			userColor: pickRealmColor(displayName),
			onPeersChange: (peers) => setAwarenessPeers(peers),
			onStatusChange: (status) => setYjsSyncStatus(status),
			onDocMutation: ({ originName, originColor }) => {
				ctrl.notifyCodeEdited(originName, originColor);
			},
		});
		setCollabSession(session);

		return () => {
			unsub();
			session.destroy();
			setCollabSession(null);
			setQueueController(null);
		};
	}, [roomId, socket]);

	const handleEnqueueRoomRun = useCallback(
		(args: string[], stdin: string, customTrigger?: { name: string; color: string }) => {
			if (!editor || !queueController) return;
			const codeSnapshot = editor.getValue();
			const lang = editor.getModel()?.getLanguageId() || "python";
			const uid = storage.getUserId();
			const triggeredBy =
				customTrigger?.name || (uid ? userMap.get(uid) : undefined) || "Zeus";
			const triggeredByColor = customTrigger?.color || pickRealmColor(triggeredBy);

			const job = queueController.enqueueRun({
				triggeredBy,
				triggeredByColor,
				docVersion: collabSession?.getVersion() ?? 1,
				fileId: `room:${roomId}`,
				filePath: `sanctum.${lang}`,
				language: lang,
				codeSnapshot,
				stdin,
				args,
			});

			if (job.status === "QUEUED") {
				const queuedMsg: ExecutionResult = {
					language: "queue",
					version: "1.0.0",
					runId: `queued-${job.runId}`,
					runNumber: job.runNumber,
					triggeredBy,
					triggeredByColor,
					snapshotHash: job.snapshotHash,
					statusLabel: "Queued",
					queuePosition: job.queuePosition,
					run: {
						stdout: `⏳ Queued #${job.queuePosition} (FIFO) behind active Forge run...`,
						stderr: "",
						code: 0,
						signal: null,
						output: "",
					},
					timestamp: new Date(),
					type: ExecutionResultType.INFO,
				};
				setOutput((prev) => [...prev, queuedMsg]);
				socket.emit(CodeServiceMsg.UPDATE_TERM, queuedMsg);
			}
		},
		[editor, queueController, collabSession, roomId, socket],
	);

	const handleSimulateRoomQueuedRuns = useCallback(() => {
		handleEnqueueRoomRun([], "", { name: "Athena", color: "#38BDF8" });
		setTimeout(() => {
			handleEnqueueRoomRun([], "", { name: "Hermes", color: "#F97316" });
		}, 40);
	}, [handleEnqueueRoomRun]);

	return (
		<main
			aria-label="Code Editor Workspace"
			className="dark relative flex pb-5 h-full min-w-[821px] flex-col overflow-hidden bg-[#090B10] text-[#F4EFE6]"
		>
			{/* Top Olympian Sanctum Command Bar */}
			<header className="flex min-h-11 flex-wrap shrink-0 items-center justify-between gap-2 border-b border-[#D4AF37]/35 bg-[#0B0D12] px-3 py-1.5 shadow-[0_4px_20px_rgba(0,0,0,0.6)] select-none">
				<div className="flex items-center gap-3">
					<Link
						href="/"
						className="flex items-center gap-1.5 rounded border border-[#D4AF37]/30 bg-[#121620] px-2.5 py-1 text-xs font-['Cinzel',serif] font-bold text-[#F0CE68] hover:bg-[#D4AF37]/20 transition"
						title="Return to Olympian Sanctuary"
					>
						<ArrowLeft className="size-3.5" />
						<span className="hidden sm:inline">SANCTUARY</span>
					</Link>
					<div className="flex items-center gap-2">
						<OlympusEmblem size={20} />
						<div className="flex items-center gap-1.5 leading-none">
							<span className="font-['Cinzel',serif] text-xs font-black tracking-wider text-[#F0CE68]">
								RENKEI
							</span>
							<span className="text-[10px] text-[#D4AF37]/60">—</span>
							<span className="font-['Cinzel',serif] text-[11px] font-bold tracking-widest text-[#F4EFE6] uppercase">
								THE UNITY OF OLYMPUS
							</span>
						</div>
					</div>
					<div className="hidden md:flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[10px] font-mono text-[#F0CE68]">
						<span className="size-1.5 rounded-full bg-[#EAB308] animate-pulse" />
						<span>ACTIVE SANCTUM • {roomId}</span>
					</div>
				</div>

				<div className="flex items-center gap-3">
					<span className="hidden lg:inline font-mono text-[10px] tracking-wider text-[#D4AF37]/80">
						✦ AVISHKAR × ELECTROMANIA • INNODEV ✦
					</span>
					<div className="flex items-center gap-1.5 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[10px] font-mono text-[#38BDF8]">
						<span className="size-1.5 rounded-full bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]" />
						<span>OLYMPUS-LIVE</span>
					</div>
				</div>
			</header>

			<div className="relative flex flex-1 flex-col overflow-hidden">
				<RemotePointers />
				<div
					aria-label="Editor Controls"
					className="min-h-9 shrink-0"
					role="toolbar"
				>
					{monaco && editor && (
						<MemoizedToolbar
							editor={editor}
							monaco={monaco}
							onCancelActiveRun={() => queueController?.cancelActive()}
							onEnqueueRun={handleEnqueueRoomRun}
							queuedCount={queueSnapshot.queuedJobs.length}
							roomId={roomId || ""}
							setOutput={setOutput}
							setShowLivePreview={setShowLivePreview}
							setShowNotepad={setShowNotepad}
							setShowTerminal={setShowTerminal}
							setShowWebcam={setShowWebcam}
							showLivePreview={showLivePreview}
							showNotepad={showNotepad}
							showTerminal={showTerminal}
							showWebcam={showWebcam}
							users={users}
						/>
					)}
				</div>
				<AwarenessBar
					peers={awarenessPeers}
					syncStatus={yjsSyncStatus}
					onToggleSimulatedPeer={(name, color) => {
						collabSession?.toggleSimulatedPeer(name, color);
					}}
					onSimulateQueuedRuns={handleSimulateRoomQueuedRuns}
				/>
				{defaultCode !== null && mdContent !== null ? (
					<ResizablePanelGroup className="flex-1" direction="horizontal">
						<ResizablePanel
							aria-label="Notepad"
							className={cn(
								"animate-fade-in-left [&>div]:h-full",
								monaco && editor && "border-[#D4AF37]/25 border-t",
								!(monaco && editor) && "hidden",
								!showNotepad && "hidden",
							)}
							collapsible
							defaultSize={20}
							minSize={10}
							role="region"
						>
							<MemoizedNotepad markdown={mdContent} />
						</ResizablePanel>
						<ResizableHandle
							aria-label="Resize Handle"
							className={cn(
								"bg-[#D4AF37]/20 transition-colors duration-200 hover:bg-[#D4AF37]/50",
								!(monaco && editor) && "hidden",
								!showNotepad && "hidden",
							)}
						/>

						<ResizablePanel defaultSize={65} minSize={10}>
							<ResizablePanelGroup direction="vertical">
								<ResizablePanel
									aria-label="Code Editor"
									className="animate-fade-in"
									defaultSize={75}
									minSize={10}
									role="region"
								>
									<ResizablePanelGroup
										className={cn(
											monaco &&
												editor &&
												"border-[#D4AF37]/25 border-t",
										)}
										direction="horizontal"
									>
										<ResizablePanel defaultSize={60} minSize={10}>
											<CodeEditor
												collabSession={collabSession}
												cursorPosition={setCursorPosition}
												defaultCode={defaultCode}
												editorRef={handleEditorSetup}
												fileKey={`room:${roomId}`}
												monacoRef={handleMonacoSetup}
												setCode={setCode}
											/>
										</ResizablePanel>
										<ResizableHandle
											aria-label="Resize Handle"
											className={cn(
												"bg-[#D4AF37]/20 transition-colors duration-200 hover:bg-[#D4AF37]/50",
												!(monaco && editor) && "hidden",
												!showLivePreview && "hidden",
											)}
										/>
										<ResizablePanel
											className={cn(
												"animate-fade-in-right",
												!(monaco && editor) && "hidden",
												!showLivePreview && "hidden",
											)}
											collapsible
											defaultSize={40}
											minSize={10}
										>
											{editor && (
												<MemoizedLivePreview
													value={debouncedCode || defaultCode}
												/>
											)}
										</ResizablePanel>
									</ResizablePanelGroup>
								</ResizablePanel>
								<ResizableHandle
									aria-label="Resize Handle"
									className={cn(
										"bg-[#D4AF37]/20 transition-colors duration-200 hover:bg-[#D4AF37]/50",
										!(monaco && editor) && "hidden",
										!showTerminal && "hidden",
									)}
								/>
								<ResizablePanel
									aria-label="Terminal"
									className={cn(
										"animate-fade-in-bottom",
										!(monaco && editor) && "hidden",
										!showTerminal && "hidden",
									)}
									collapsible
									defaultSize={25}
									minSize={10}
									role="region"
								>
									<MemoizedTerminal
										queueSnapshot={queueSnapshot}
										results={output}
										setResults={setOutput}
									/>
								</ResizablePanel>
							</ResizablePanelGroup>
						</ResizablePanel>
						<ResizableHandle
							aria-label="Resize Handle"
							className={cn(
								"bg-[#D4AF37]/20 transition-colors duration-200 hover:bg-[#D4AF37]/50",
								!(monaco && editor) && "hidden",
								!showWebcam && "hidden",
							)}
						/>
						<ResizablePanel
							aria-label="Webcam Stream"
							className={cn(
								"animate-fade-in-right",
								monaco && editor && "border-[#D4AF37]/25 border-t",
								!(monaco && editor) && "hidden",
								!showWebcam && "hidden",
							)}
							collapsible
							defaultSize={15}
							minSize={10}
							role="region"
						>
							<MemoizedWebcamStream users={users} />
						</ResizablePanel>
					</ResizablePanelGroup>
				) : (
					<div
						aria-live="polite"
						className="fixed top-0 left-0 flex size-full items-center justify-center p-2"
						role="status"
					>
						<Alert className="flex max-w-md gap-x-2 bg-background/50 backdrop-blur">
							<Spinner className="size-6" />
							<div>
								<AlertTitle>Loading session</AlertTitle>
								<AlertDescription>
									Loading your coding session. Please wait...
								</AlertDescription>
							</div>
						</Alert>
					</div>
				)}
				{monaco && editor && (
					<MemoizedStatusBar
						cursorPosition={cursorPosition}
						editor={editor}
						monaco={monaco}
					/>
				)}
			</div>
		</main>
	);
}
