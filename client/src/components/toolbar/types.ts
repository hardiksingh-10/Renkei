export interface MenuProps {
  actions: ToolbarActions;
  livePreview: boolean;
  modKey: string;
  notepad: boolean;
  terminal: boolean;
  webcam: boolean;
}

export interface ToolbarActions {
  about: () => void;
  addCursorAbove: () => void;
  addCursorBelow: () => void;
  commandPalette: () => void;
  copy: () => void;
  copyLineDown: () => void;
  copyLineUp: () => void;
  cut: () => void;
  duplicateSelection: () => void;
  expandSelection: () => void;
  find: () => void;
  foldAll: () => void;
  leaveRoom: () => void;
  lowercase: () => void;
  manual: () => void;
  moveLineDown: () => void;
  moveLineUp: () => void;
  openGitHub: () => void;
  openLocal: () => void;
  paste: () => void;
  redo: () => void;
  replace: () => void;
  saveGitHub: () => void;
  saveLocal: () => void;
  selectAll: () => void;
  selectHighlights: () => void;
  selectToBracket: () => void;
  settings: () => void;
  shrinkSelection: () => void;
  sortLinesAscending: () => void;
  sortLinesDescending: () => void;
  titleCase: () => void;
  toggleBlockComment: () => void;
  toggleFold: () => void;
  toggleLineComment: () => void;
  toggleNotepadPanel: () => void;
  toggleSandpackPanel: () => void;
  toggleTerminalPanel: () => void;
  toggleWebcamPanel: () => void;
  undo: () => void;
  unfoldAll: () => void;
  uppercase: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}
