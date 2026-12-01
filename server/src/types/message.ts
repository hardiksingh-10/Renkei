/**
 * Socket.IO message type enums for Renkei service communication.
 */

export enum RoomServiceMsg {
  CREATE = "A",
  JOIN = "B",
  LEAVE = "C",
  NOT_FOUND = "D",
  SYNC_USERS = "E",
  SYNC_MD = "F",
  UPDATE_MD = "G",
  TERMINATE = "Y",
}

export enum CodeServiceMsg {
  SYNC_CODE = "H",
  UPDATE_CODE = "I",
  UPDATE_CURSOR = "J",
  SYNC_LANG = "K",
  UPDATE_LANG = "L",
  EXEC = "M",
  UPDATE_TERM = "N",
}

export enum ScrollServiceMsg {
  UPDATE_SCROLL = "O",
}

export enum StreamServiceMsg {
  USER_READY = "P",
  STREAM_READY = "Q",
  SIGNAL = "R",
  STREAM = "S",
  USER_DISCONNECTED = "T",
  CAMERA_OFF = "U",
  MIC_STATE = "V",
  SPEAKER_STATE = "W",
  SPEAKING_STATE = "VS",
}

export enum PointerServiceMsg {
  POINTER = "X",
}

export enum WorkspaceServiceMsg {
  JOIN_PROJECT = "WJ",
  FILE_TREE_UPDATED = "WFT",
  FILE_EDIT = "WFE",
  FILE_CURSOR = "WFC",
  DEBUG_UPDATED = "WD",
  GIT_UPDATED = "WG",
  ENV_UPDATED = "WE",
  EXECUTION_ADDED = "WEX",
  MEMBERS_UPDATED = "WM",
  PERMISSION_DENIED = "WPD",
}
