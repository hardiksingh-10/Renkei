"use client";

import {
	HocuspocusProvider,
	HocuspocusProviderWebsocket,
} from "@hocuspocus/provider";
import type { Monaco } from "@monaco-editor/react";
import type * as monaco from "monaco-editor";
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate } from "y-protocols/awareness";
import * as Y from "yjs";

/**
 * Olympian Realm Accent Colors assigned to collaborators in Yjs Awareness.
 */
export const OLYMPUS_REALM_COLORS = [
	"#D4AF37", // Zeus Burnished Gold
	"#38BDF8", // Aether Sky Cyan
	"#F97316", // Hephaestus Forge Orange
	"#A78BFA", // Athena Oracle Violet
	"#34D399", // Artemis Emerald
] as const;

export interface AwarenessCursorRange {
	lineNumber: number;
	column: number;
	selectionStartLineNumber?: number;
	selectionStartColumn?: number;
	selectionEndLineNumber?: number;
	selectionEndColumn?: number;
}

export interface AwarenessPeerState {
	clientId: number;
	name: string;
	color: string;
	fileId: string;
	fileName: string;
	status: "active" | "typing";
	isLocal?: boolean;
	isSimulated?: boolean;
	cursor?: AwarenessCursorRange;
	lastActiveAt: number;
}

export type SyncTransportStatus =
	| "connecting"
	| "hocuspocus-synced"
	| "local-crdt";

export interface SanctumSessionConfig {
	documentName: string;
	userName: string;
	userColor?: string;
	hocuspocusUrl?: string;
	token?: string | null;
	onPeersChange?: (peers: AwarenessPeerState[]) => void;
	onStatusChange?: (status: SyncTransportStatus) => void;
	onDocMutation?: (meta: {
		fileKey: string;
		originName: string;
		originColor: string;
		docVersion: number;
		isRemote: boolean;
	}) => void;
}

export function pickRealmColor(seed: string): string {
	let hash = 0;
	for (let i = 0; i < seed.length; i += 1) {
		hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
	}
	return OLYMPUS_REALM_COLORS[hash % OLYMPUS_REALM_COLORS.length];
}

export function computeSnapshotHash(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(16).padStart(8, "0").slice(0, 6);
}

function injectAwarenessCursorStyle(
	clientId: number | string,
	color: string,
	name: string,
	isFirstLine: boolean,
): void {
	if (typeof document === "undefined") return;
	const styleId = `yjs-awareness-style-${clientId}`;
	let el = document.getElementById(styleId);
	if (!el) {
		el = document.createElement("style");
		el.id = styleId;
		document.head.appendChild(el);
	}

	const escapedName = name.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
	el.textContent = `
		.yjs-remote-cursor-${clientId} {
			border-left: 2px solid ${color} !important;
			background-color: ${color}25 !important;
			position: relative;
		}
		.yjs-remote-cursor-${clientId}::after {
			content: "${escapedName}";
			position: absolute;
			left: -1px;
			${isFirstLine ? "top: 18px;" : "top: -19px;"}
			background-color: ${color};
			color: #090B10;
			font-family: "JetBrains Mono", monospace;
			font-size: 10px;
			font-weight: 700;
			line-height: 16px;
			height: 16px;
			padding: 0 6px;
			border-radius: ${isFirstLine ? "0 4px 4px 4px" : "4px 4px 4px 0"};
			white-space: nowrap;
			pointer-events: none;
			z-index: 40;
			box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
		}
		.yjs-remote-sel-${clientId} {
			background-color: ${color}33 !important;
			border-radius: 2px;
		}
	`;
}

function removeAwarenessCursorStyle(clientId: number | string): void {
	if (typeof document === "undefined") return;
	document.getElementById(`yjs-awareness-style-${clientId}`)?.remove();
}

/**
 * Real-time Yjs + Hocuspocus + Yjs Awareness Collaboration Session.
 * - Binds `Y.Text` per file key cleanly via `y-monaco`.
 * - Broadcasts live cursor position, selection range, active file, and typing badge via Yjs Awareness.
 * - Connects to Hocuspocus when available and automatically provides BroadcastChannel CRDT sync
 *   across tabs when Hocuspocus is offline or unconfigured during local demos.
 */
export class SanctumCollabSession {
	readonly yDoc: Y.Doc;
	readonly awareness: Awareness;
	readonly documentName: string;
	readonly localName: string;
	readonly localColor: string;
	private provider: HocuspocusProvider | null = null;
	private websocket: HocuspocusProviderWebsocket | null = null;
	private broadcastChannel: BroadcastChannel | null = null;
	private status: SyncTransportStatus = "local-crdt";
	private docVersion = 1;
	private activeBinding: { destroy: () => void } | null = null;
	private activeFileKey = "default";
	private activeFileName = "main";
	private typingResetTimer: ReturnType<typeof setTimeout> | null = null;
	private simulatedPeers = new Map<
		number,
		{
			state: AwarenessPeerState;
			timer: ReturnType<typeof setInterval> | null;
		}
	>();
	private remoteDecorations = new Map<
		number,
		monaco.editor.IEditorDecorationsCollection
	>();
	private currentEditor: monaco.editor.IStandaloneCodeEditor | null = null;
	private currentMonaco: Monaco | null = null;
	private config: SanctumSessionConfig;

	constructor(config: SanctumSessionConfig) {
		this.config = config;
		this.documentName = config.documentName;
		this.localName = config.userName.trim() || "Zeus";
		this.localColor = config.userColor || pickRealmColor(this.localName);
		this.yDoc = new Y.Doc();
		this.awareness = new Awareness(this.yDoc);

		this.awareness.setLocalStateField("user", {
			clientId: this.yDoc.clientID,
			name: this.localName,
			color: this.localColor,
			fileId: this.activeFileKey,
			fileName: this.activeFileName,
			status: "active",
			isLocal: true,
			lastActiveAt: Date.now(),
		} satisfies AwarenessPeerState);

		this.setupYDocListeners();
		this.setupAwarenessListeners();
		this.setupCrossTabBroadcast();
		this.tryConnectHocuspocus();
	}

	getVersion(): number {
		return this.docVersion;
	}

	getStatus(): SyncTransportStatus {
		return this.status;
	}

	private setStatus(next: SyncTransportStatus): void {
		this.status = next;
		this.config.onStatusChange?.(next);
	}

	private setupYDocListeners(): void {
		this.yDoc.on("update", (update: Uint8Array, origin: unknown) => {
			this.docVersion += 1;

			if (origin !== "broadcast-channel" && this.broadcastChannel) {
				try {
					this.broadcastChannel.postMessage({
						kind: "yjs-update",
						sender: this.yDoc.clientID,
						update: Array.from(update),
					});
				} catch {
					// Ignore channel errors on closed tabs
				}
			}

			const originMeta =
				origin && typeof origin === "object" && "name" in origin
					? (origin as { name: string; color: string; isRemote?: boolean })
					: null;

			this.config.onDocMutation?.({
				fileKey: this.activeFileKey,
				originName: originMeta?.name ?? this.localName,
				originColor: originMeta?.color ?? this.localColor,
				docVersion: this.docVersion,
				isRemote: Boolean(originMeta?.isRemote || origin === "broadcast-channel"),
			});
		});
	}

	private setupAwarenessListeners(): void {
		this.awareness.on(
			"update",
			(
				{ added, updated, removed }: {
					added: number[];
					updated: number[];
					removed: number[];
				},
				origin: unknown,
			) => {
				if (origin !== "broadcast-channel" && this.broadcastChannel) {
					const changed = [...added, ...updated, ...removed];
					if (changed.length > 0) {
						try {
							const encoded = encodeAwarenessUpdate(this.awareness, changed);
							this.broadcastChannel.postMessage({
								kind: "awareness-update",
								sender: this.yDoc.clientID,
								update: Array.from(encoded),
							});
						} catch {
							// Ignore broadcast errors
						}
					}
				}

				for (const removedId of removed) {
					this.remoteDecorations.get(removedId)?.clear();
					this.remoteDecorations.delete(removedId);
					removeAwarenessCursorStyle(removedId);
				}

				this.renderRemoteCursors();
				this.emitPeersSnapshot();
			},
		);
	}

	private setupCrossTabBroadcast(): void {
		if (typeof BroadcastChannel === "undefined") return;
		this.broadcastChannel = new BroadcastChannel(
			`renkei-yjs-${this.documentName}`,
		);
		this.broadcastChannel.onmessage = (event) => {
			const msg = event.data as
				| { kind: "yjs-update"; sender: number; update: number[] }
				| { kind: "awareness-update"; sender: number; update: number[] }
				| { kind: "sync-request"; sender: number };

			if (!msg || msg.sender === this.yDoc.clientID) return;

			if (msg.kind === "yjs-update") {
				Y.applyUpdate(
					this.yDoc,
					new Uint8Array(msg.update),
					"broadcast-channel",
				);
			} else if (msg.kind === "awareness-update") {
				applyAwarenessUpdate(
					this.awareness,
					new Uint8Array(msg.update),
					"broadcast-channel",
				);
			} else if (msg.kind === "sync-request") {
				const stateUpdate = Y.encodeStateAsUpdate(this.yDoc);
				this.broadcastChannel?.postMessage({
					kind: "yjs-update",
					sender: this.yDoc.clientID,
					update: Array.from(stateUpdate),
				});
				const awarenessUpdate = encodeAwarenessUpdate(this.awareness, [
					this.yDoc.clientID,
				]);
				this.broadcastChannel?.postMessage({
					kind: "awareness-update",
					sender: this.yDoc.clientID,
					update: Array.from(awarenessUpdate),
				});
			}
		};

		// Request existing state from any open sibling tab immediately
		this.broadcastChannel.postMessage({
			kind: "sync-request",
			sender: this.yDoc.clientID,
		});
	}

	private tryConnectHocuspocus(): void {
		const url =
			this.config.hocuspocusUrl ||
			process.env.NEXT_PUBLIC_HOCUSPOCUS_URL ||
			"";

		if (!url) {
			this.setStatus("local-crdt");
			return;
		}

		try {
			this.setStatus("connecting");
			this.websocket = new HocuspocusProviderWebsocket({
				url,
				maxAttempts: 2,
				delay: 1500,
			});

			this.provider = new HocuspocusProvider({
				websocketProvider: this.websocket,
				name: this.documentName,
				document: this.yDoc,
				awareness: this.awareness,
				token: this.config.token ?? null,
				onSynced: () => {
					this.setStatus("hocuspocus-synced");
				},
				onDisconnect: () => {
					this.setStatus("local-crdt");
				},
				onClose: () => {
					this.setStatus("local-crdt");
				},
			});
			this.provider.attach();
		} catch {
			this.setStatus("local-crdt");
		}
	}

	getPeers(): AwarenessPeerState[] {
		const list: AwarenessPeerState[] = [];

		for (const [clientId, state] of this.awareness.getStates().entries()) {
			const u = (state as { user?: AwarenessPeerState }).user;
			if (!u) continue;
			list.push({
				...u,
				clientId,
				isLocal: clientId === this.yDoc.clientID,
			});
		}

		for (const sim of this.simulatedPeers.values()) {
			list.push(sim.state);
		}

		return list;
	}

	private emitPeersSnapshot(): void {
		this.config.onPeersChange?.(this.getPeers());
	}

	updateLocalAwareness(partial: Partial<AwarenessPeerState>): void {
		const current =
			((this.awareness.getLocalState() as { user?: AwarenessPeerState } | null)
				?.user as AwarenessPeerState | undefined) ?? {
				clientId: this.yDoc.clientID,
				name: this.localName,
				color: this.localColor,
				fileId: this.activeFileKey,
				fileName: this.activeFileName,
				status: "active" as const,
				isLocal: true,
				lastActiveAt: Date.now(),
			};

		this.awareness.setLocalStateField("user", {
			...current,
			...partial,
			lastActiveAt: Date.now(),
		});
	}

	/**
	 * Binds a Monaco Editor instance to the Y.Text shared sequence for `fileKey`.
	 * Cleanly destroys any previous file binding so switching files/tabs never leaks observers.
	 */
	async bindEditor(params: {
		fileKey: string;
		fileName: string;
		editor: monaco.editor.IStandaloneCodeEditor;
		monacoInstance: Monaco;
		initialContent: string;
	}): Promise<void> {
		this.unbindEditor();

		this.activeFileKey = params.fileKey;
		this.activeFileName = params.fileName;
		this.currentEditor = params.editor;
		this.currentMonaco = params.monacoInstance;

		const model = params.editor.getModel();
		if (!model) return;

		const yText = this.yDoc.getText(`file:${params.fileKey}`);
		if (yText.length === 0 && params.initialContent.length > 0) {
			this.yDoc.transact(() => {
				if (yText.length === 0) {
					yText.insert(0, params.initialContent);
				}
			}, "initial-seed");
		} else if (yText.length > 0 && model.getValue() !== yText.toString()) {
			model.setValue(yText.toString());
		}

		const { MonacoBinding } = await import("y-monaco");
		const binding = new MonacoBinding(
			yText,
			model,
			new Set([params.editor]),
			this.awareness,
		);

		const cursorDisposable = params.editor.onDidChangeCursorSelection((e) => {
			this.updateLocalAwareness({
				fileId: params.fileKey,
				fileName: params.fileName,
				cursor: {
					lineNumber: e.selection.positionLineNumber,
					column: e.selection.positionColumn,
					selectionStartLineNumber: e.selection.startLineNumber,
					selectionStartColumn: e.selection.startColumn,
					selectionEndLineNumber: e.selection.endLineNumber,
					selectionEndColumn: e.selection.endColumn,
				},
			});
		});

		const contentDisposable = params.editor.onDidChangeModelContent((ev) => {
			// Skip if triggered by remote sync
			if (ev.isFlush) return;
			this.updateLocalAwareness({
				fileId: params.fileKey,
				fileName: params.fileName,
				status: "typing",
			});
			if (this.typingResetTimer) clearTimeout(this.typingResetTimer);
			this.typingResetTimer = setTimeout(() => {
				this.updateLocalAwareness({ status: "active" });
			}, 1400);
		});

		this.updateLocalAwareness({
			fileId: params.fileKey,
			fileName: params.fileName,
			status: "active",
		});

		this.activeBinding = {
			destroy: () => {
				cursorDisposable.dispose();
				contentDisposable.dispose();
				binding.destroy();
			},
		};

		this.renderRemoteCursors();
		this.emitPeersSnapshot();
	}

	unbindEditor(): void {
		if (this.typingResetTimer) {
			clearTimeout(this.typingResetTimer);
			this.typingResetTimer = null;
		}
		this.activeBinding?.destroy();
		this.activeBinding = null;
		for (const dec of this.remoteDecorations.values()) {
			dec.clear();
		}
		this.remoteDecorations.clear();
		this.currentEditor = null;
	}

	private renderRemoteCursors(): void {
		const editor = this.currentEditor;
		const monacoInst = this.currentMonaco;
		const model = editor?.getModel();
		if (!editor || !monacoInst || !model) return;

		const lineCount = model.getLineCount();

		const renderOnePeer = (peer: AwarenessPeerState) => {
			if (peer.isLocal || peer.fileId !== this.activeFileKey || !peer.cursor) {
				this.remoteDecorations.get(peer.clientId)?.clear();
				return;
			}

			const line = Math.min(Math.max(peer.cursor.lineNumber, 1), lineCount);
			const maxCol = model.getLineMaxColumn(line);
			const col = Math.min(Math.max(peer.cursor.column, 1), maxCol);

			injectAwarenessCursorStyle(peer.clientId, peer.color, peer.name, line === 1);

			const decorations: monaco.editor.IModelDeltaDecoration[] = [
				{
					range: new monacoInst.Range(line, col, line, col),
					options: {
						className: `yjs-remote-cursor-${peer.clientId}`,
						stickiness:
							monacoInst.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
						hoverMessage: {
							value: `**${peer.name}** (${peer.status === "typing" ? "Typing..." : "Active"})`,
						},
					},
				},
			];

			if (
				peer.cursor.selectionStartLineNumber !== undefined &&
				peer.cursor.selectionEndLineNumber !== undefined &&
				(peer.cursor.selectionStartLineNumber !== peer.cursor.selectionEndLineNumber ||
					peer.cursor.selectionStartColumn !== peer.cursor.selectionEndColumn)
			) {
				const sLine = Math.min(Math.max(peer.cursor.selectionStartLineNumber, 1), lineCount);
				const eLine = Math.min(Math.max(peer.cursor.selectionEndLineNumber, 1), lineCount);
				const sCol = Math.min(
					Math.max(peer.cursor.selectionStartColumn ?? 1, 1),
					model.getLineMaxColumn(sLine),
				);
				const eCol = Math.min(
					Math.max(peer.cursor.selectionEndColumn ?? 1, 1),
					model.getLineMaxColumn(eLine),
				);
				decorations.push({
					range: new monacoInst.Range(sLine, sCol, eLine, eCol),
					options: {
						className: `yjs-remote-sel-${peer.clientId}`,
					},
				});
			}

			this.remoteDecorations.get(peer.clientId)?.clear();
			this.remoteDecorations.set(
				peer.clientId,
				editor.createDecorationsCollection(decorations),
			);
		};

		for (const peer of this.getPeers()) {
			renderOnePeer(peer);
		}
	}

	/**
	 * Interactive Demo Helper:
	 * Simulates a collaborator (e.g. "Athena" or "Zeus") editing Y.Text via CRDT
	 * transactions while broadcasting live cursor movement & selection range.
	 */
	toggleSimulatedPeer(name: "Zeus" | "Athena" | "Hermes", color: string): boolean {
		const existingEntry = [...this.simulatedPeers.values()].find(
			(p) => p.state.name === name,
		);
		if (existingEntry) {
			if (existingEntry.timer) clearInterval(existingEntry.timer);
			this.simulatedPeers.delete(existingEntry.state.clientId);
			this.remoteDecorations.get(existingEntry.state.clientId)?.clear();
			this.remoteDecorations.delete(existingEntry.state.clientId);
			removeAwarenessCursorStyle(existingEntry.state.clientId);
			this.emitPeersSnapshot();
			return false;
		}

		const simId = 9000 + name.charCodeAt(0) * 10;
		const peerState: AwarenessPeerState = {
			clientId: simId,
			name,
			color,
			fileId: this.activeFileKey,
			fileName: this.activeFileName,
			status: "typing",
			isSimulated: true,
			cursor: { lineNumber: 1, column: 1 },
			lastActiveAt: Date.now(),
		};

		let step = 0;
		const timer = setInterval(() => {
			const yText = this.yDoc.getText(`file:${this.activeFileKey}`);
			const textStr = yText.toString();
			const lines = textStr.split("\n");
			const targetLineIdx = Math.min(
				Math.max(lines.length - 1, 0),
				Math.floor(Math.random() * Math.max(lines.length, 1)),
			);

			if (step % 2 === 0 && step < 8) {
				// Insert non-destructive CRDT comment at end of file on step 0
				if (step === 0) {
					const commentLine = `\n# [${name} @ Yjs CRDT] Live collaborative edit verified\n`;
					if (!textStr.includes(`[${name} @ Yjs CRDT]`)) {
						this.yDoc.transact(
							() => {
								yText.insert(yText.length, commentLine);
							},
							{ name, color, isRemote: true },
						);
					}
				}
			}

			const refreshedLines = yText.toString().split("\n");
			const lineNum = Math.min(targetLineIdx + 1, refreshedLines.length);
			const lineLen = refreshedLines[lineNum - 1]?.length ?? 0;
			const col = Math.max(1, Math.min(lineLen + 1, Math.floor(lineLen / 2) + 1));

			peerState.fileId = this.activeFileKey;
			peerState.fileName = this.activeFileName;
			peerState.status = step % 3 === 0 ? "typing" : "active";
			peerState.cursor = {
				lineNumber: lineNum,
				column: col,
				selectionStartLineNumber: lineNum,
				selectionStartColumn: Math.max(1, col - 4),
				selectionEndLineNumber: lineNum,
				selectionEndColumn: col,
			};
			peerState.lastActiveAt = Date.now();
			step += 1;

			this.renderRemoteCursors();
			this.emitPeersSnapshot();
		}, 1400);

		this.simulatedPeers.set(simId, { state: peerState, timer });
		this.renderRemoteCursors();
		this.emitPeersSnapshot();
		return true;
	}

	destroy(): void {
		for (const sim of this.simulatedPeers.values()) {
			if (sim.timer) clearInterval(sim.timer);
			removeAwarenessCursorStyle(sim.state.clientId);
		}
		this.simulatedPeers.clear();
		this.unbindEditor();

		// Clear awareness state cleanly so offline peers never remain stuck
		this.awareness.setLocalState(null);
		this.awareness.destroy();
		this.provider?.destroy();
		this.websocket?.destroy();
		this.broadcastChannel?.close();
		this.yDoc.destroy();
	}
}

