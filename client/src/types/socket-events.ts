import type {
  CodeServiceMsg,
  PointerServiceMsg,
  RoomServiceMsg,
  ScrollServiceMsg,
  StreamServiceMsg,
  WorkspaceServiceMsg,
} from "./message";
import type { Cursor, EditOp } from "./operation";
import type { Pointer } from "./pointer";
import type { Scroll } from "./scroll";
import type { ExecutionResult } from "./terminal";

export interface ClientToServerEvents {
  ping: () => void;

  // Room
  [RoomServiceMsg.CREATE]: (name: string) => void;
  [RoomServiceMsg.JOIN]: (roomID: string, name: string) => void;
  [RoomServiceMsg.LEAVE]: () => void;
  [RoomServiceMsg.TERMINATE]: () => void;
  [RoomServiceMsg.SYNC_USERS]: () => void;
  [RoomServiceMsg.SYNC_MD]: () => void;
  [RoomServiceMsg.UPDATE_MD]: (note: string) => void;

  // Code
  [CodeServiceMsg.SYNC_CODE]: () => void;
  [CodeServiceMsg.UPDATE_CODE]: (op: EditOp) => void;
  [CodeServiceMsg.UPDATE_CURSOR]: (cursor: Cursor) => void;
  [CodeServiceMsg.SYNC_LANG]: () => void;
  [CodeServiceMsg.UPDATE_LANG]: (langID: string) => void;
  [CodeServiceMsg.EXEC]: (isExecuting: boolean) => void;
  [CodeServiceMsg.UPDATE_TERM]: (data: ExecutionResult) => void;

  // Scroll
  [ScrollServiceMsg.UPDATE_SCROLL]: (scroll: Scroll) => void;

  // Stream (WebRTC)
  [StreamServiceMsg.STREAM_READY]: () => void;
  [StreamServiceMsg.SIGNAL]: (data: {
    signal: unknown;
    targetUserID: string;
  }) => void;
  [StreamServiceMsg.CAMERA_OFF]: () => void;
  [StreamServiceMsg.MIC_STATE]: (micOn: boolean) => void;
  [StreamServiceMsg.SPEAKER_STATE]: (speakersOn: boolean) => void;
  [StreamServiceMsg.SPEAKING_STATE]: (speaking: boolean) => void;

  // Pointer
  [PointerServiceMsg.POINTER]: (pointer: Pointer) => void;

  // Workspace
  [WorkspaceServiceMsg.JOIN_PROJECT]: (data: {
    projectId: string;
    token: string;
    displayName?: string;
  }) => void;
  [WorkspaceServiceMsg.FILE_TREE_UPDATED]: (projectId: string) => void;
  [WorkspaceServiceMsg.FILE_EDIT]: (data: {
    projectId: string;
    fileId: string;
    op: EditOp;
    content?: string;
  }) => void;
  [WorkspaceServiceMsg.FILE_CURSOR]: (data: {
    projectId: string;
    fileId: string;
    cursor: Cursor;
  }) => void;
  [WorkspaceServiceMsg.DEBUG_UPDATED]: (data: {
    projectId: string;
    action: "toggleBreakpoint" | "addWatch" | "removeWatch" | "setError";
    filePath?: string;
    line?: number;
    expression?: string;
    watchId?: string;
    errorInfo?: unknown;
  }) => void;
  [WorkspaceServiceMsg.GIT_UPDATED]: (projectId: string) => void;
  [WorkspaceServiceMsg.ENV_UPDATED]: (projectId: string) => void;
  [WorkspaceServiceMsg.EXECUTION_ADDED]: (data: {
    projectId: string;
    execution: unknown;
  }) => void;
  [WorkspaceServiceMsg.MEMBERS_UPDATED]: (projectId: string) => void;
}

export interface ServerToClientEvents {
  pong: () => void;

  // Room
  [RoomServiceMsg.CREATE]: (roomID: string, customId: string) => void;
  [RoomServiceMsg.JOIN]: (customId: string) => void;
  [RoomServiceMsg.NOT_FOUND]: (roomID: string) => void;
  [RoomServiceMsg.LEAVE]: (customId: string) => void;
  [RoomServiceMsg.TERMINATE]: () => void;
  [RoomServiceMsg.SYNC_USERS]: (users: Record<string, string>) => void;
  [RoomServiceMsg.UPDATE_MD]: (note: string) => void;

  // Code
  [CodeServiceMsg.SYNC_CODE]: (code: string) => void;
  [CodeServiceMsg.UPDATE_CODE]: (op: EditOp) => void;
  [CodeServiceMsg.UPDATE_CURSOR]: (customId: string, cursor: Cursor) => void;
  [CodeServiceMsg.UPDATE_LANG]: (langID: string) => void;
  [CodeServiceMsg.EXEC]: (isExecuting: boolean) => void;
  [CodeServiceMsg.UPDATE_TERM]: (data: ExecutionResult) => void;

  // Scroll
  [ScrollServiceMsg.UPDATE_SCROLL]: (customId: string, scroll: Scroll) => void;

  // Stream (WebRTC)
  [StreamServiceMsg.USER_READY]: (customId: string) => void;
  [StreamServiceMsg.SIGNAL]: (data: {
    userID: string;
    signal: unknown;
  }) => void;
  [StreamServiceMsg.CAMERA_OFF]: (customId: string) => void;
  [StreamServiceMsg.MIC_STATE]: (data: {
    userID: string;
    micOn: boolean;
  }) => void;
  [StreamServiceMsg.SPEAKER_STATE]: (data: {
    userID: string;
    speakersOn: boolean;
  }) => void;
  [StreamServiceMsg.SPEAKING_STATE]: (data: {
    userID: string;
    speaking: boolean;
  }) => void;

  // Pointer
  [PointerServiceMsg.POINTER]: (customId: string, pointer: Pointer) => void;

  // Workspace
  [WorkspaceServiceMsg.JOIN_PROJECT]: (data: {
    projectId: string;
    customId: string;
    role: string;
  }) => void;
  [WorkspaceServiceMsg.FILE_TREE_UPDATED]: () => void;
  [WorkspaceServiceMsg.FILE_EDIT]: (data: {
    fileId: string;
    op: EditOp;
    userId: string;
  }) => void;
  [WorkspaceServiceMsg.FILE_CURSOR]: (data: {
    customId: string;
    userName?: string;
    fileId: string;
    cursor: Cursor;
  }) => void;
  [WorkspaceServiceMsg.DEBUG_UPDATED]: (debugState: unknown) => void;
  [WorkspaceServiceMsg.GIT_UPDATED]: () => void;
  [WorkspaceServiceMsg.ENV_UPDATED]: () => void;
  [WorkspaceServiceMsg.EXECUTION_ADDED]: (execution: unknown) => void;
  [WorkspaceServiceMsg.MEMBERS_UPDATED]: () => void;
  [WorkspaceServiceMsg.PERMISSION_DENIED]: (message: string) => void;
}
