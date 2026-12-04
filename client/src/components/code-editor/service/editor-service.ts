import { CodeServiceMsg, ScrollServiceMsg } from "@/types/message";
import type { Cursor, EditOp } from "@/types/operation";
import type { Monaco } from "@monaco-editor/react";
import type * as monaco from "monaco-editor";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { StatusBarCursorPosition } from "@/components/status-bar";
import { EDITOR_SETTINGS_KEY } from "@/lib/constants";
import { storage } from "@/lib/services/storage";
import { getSocket } from "@/lib/socket";
import { MONACO_THEMES } from "@/lib/monaco-themes";
import { registerMonaco, OLYMPIAN_THEME_ID } from "@/lib/init-editor-theme";

export const handleBeforeMount = async (monaco: Monaco): Promise<void> => {
  registerMonaco(monaco);
  Object.entries(MONACO_THEMES).forEach(([name, theme]) => {
    monaco.editor.defineTheme(name, theme as never);
  });
  monaco.editor.setTheme(OLYMPIAN_THEME_ID);
};

export const handleOnMount = (
  editor: monaco.editor.IStandaloneCodeEditor,
  monaco: Monaco,
  disposablesRef: RefObject<monaco.IDisposable[]>,
  setCursorPosition: Dispatch<SetStateAction<StatusBarCursorPosition>>,
  defaultCode?: string,
): void => {
  const socket = getSocket();

  if (defaultCode) {
    editor.setValue(defaultCode);
  }
  editor.focus();

  editor.updateOptions({
    cursorSmoothCaretAnimation: "on",
    fontFamily: "GeistMono, Consolas, 'Courier New', monospace",
  });

  const savedSettings = localStorage.getItem(EDITOR_SETTINGS_KEY);

  if (savedSettings) {
    try {
      const parsed = JSON.parse(savedSettings) as Record<string, unknown>;
      editor.updateOptions(parsed);
    } catch (error) {
      console.error("Failed to load saved settings:", error);
    }
  }

  editor.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);

  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    diagnosticCodesToIgnore: [
      2792,
    ],
  });

  const cursorSelectionDisposable = editor.onDidChangeCursorSelection((e) => {
    setCursorPosition({
      line: e.selection.positionLineNumber,
      column: e.selection.positionColumn,
      selected: editor.getModel()?.getValueLengthInRange(e.selection) || 0,
    });

    if (
      e.selection.startLineNumber === e.selection.endLineNumber &&
      e.selection.startColumn === e.selection.endColumn
    ) {
      socket.emit(CodeServiceMsg.UPDATE_CURSOR, [
        e.selection.positionLineNumber,
        e.selection.positionColumn,
      ] as Cursor);
    } else {
      socket.emit(CodeServiceMsg.UPDATE_CURSOR, [
        e.selection.positionLineNumber,
        e.selection.positionColumn,
        e.selection.startLineNumber,
        e.selection.startColumn,
        e.selection.endLineNumber,
        e.selection.endColumn,
      ] as Cursor);
    }
  });

  const scrollDisposable = editor.onDidScrollChange((e) => {
    if (storage.getFollowUserId()) {
      return;
    }
    socket.emit(ScrollServiceMsg.UPDATE_SCROLL, [e.scrollLeft, e.scrollTop]);
  });

  disposablesRef.current.push(cursorSelectionDisposable);
  disposablesRef.current.push(scrollDisposable);
};

export const handleOnChange = (
  _value: string | undefined,
  ev: monaco.editor.IModelContentChangedEvent,
  skipUpdateRef: RefObject<boolean>,
): void => {
  if (skipUpdateRef.current) {
    return;
  }
  const socket = getSocket();

  for (const change of ev.changes) {
    socket.emit(CodeServiceMsg.UPDATE_CODE, [
      change.text,
      change.range.startLineNumber,
      change.range.startColumn,
      change.range.endLineNumber,
      change.range.endColumn,
    ] as EditOp);
  }
};
