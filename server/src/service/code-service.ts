import { CodeServiceMsg } from "../types/message.js";
import type { EditOp } from "../types/operation.js";
import type { Server, Socket } from "../types.js";

import { getUserRoom } from "./room-service.js";
import { getCustomId } from "./user-service.js";

interface RoomData {
	code: string;
	langId: string;
}

const roomData = new Map<string, RoomData>();

const DEFAULT_LANG_ID = "python";

const OLYMPIAN_INIT_CODE = `# ✦ RENKEI — THE UNITY OF OLYMPUS ✦
# Real-time multi-language cloud IDE

def olympian_status():
    return "⚡ All 14 Olympian Realms Synchronized"

print(olympian_status())
pantheon = ["Zeus (Aether)", "Athena (Oracle)", "Hephaestus (Forge)", "Apollo (Light)"]
for idx, node in enumerate(pantheon, 1):
    print(f"[{idx}] Active Node: {node}")
`;

export const roomExists = (roomID: string): boolean => {
	return roomData.has(roomID);
};

function initializeRoom(roomID: string): RoomData {
	let data = roomData.get(roomID);
	if (!data) {
		data = { code: OLYMPIAN_INIT_CODE, langId: DEFAULT_LANG_ID };
		roomData.set(roomID, data);
	}
	return data;
}

export const getCode = (roomID: string): string => {
	return roomData.get(roomID)?.code || "";
};

export const getLang = (roomID: string): string => {
	return roomData.get(roomID)?.langId || DEFAULT_LANG_ID;
};

export const setLang = (roomID: string, langId: string): void => {
	const data = initializeRoom(roomID);
	data.langId = langId;
};

export const syncCode = (socket: Socket, io: Server): void => {
	const customId = getCustomId(socket.id);
	const roomId = getUserRoom(socket);
	if (customId && roomId) {
		const code = getCode(roomId);
		io.to(socket.id).emit(CodeServiceMsg.SYNC_CODE, code);
	}
};

export const syncLang = (socket: Socket, io: Server): void => {
	const roomID = getUserRoom(socket);
	if (!roomID) {
		return;
	}

	const customId = getCustomId(socket.id);
	if (customId) {
		const langId = getLang(roomID);
		io.to(socket.id).emit(CodeServiceMsg.UPDATE_LANG, langId);
	}
};

export const updateLang = (socket: Socket, langId: string): void => {
	const roomID = getUserRoom(socket);
	if (!roomID) {
		return;
	}

	const customId = getCustomId(socket.id);
	if (customId) {
		setLang(roomID, langId);
		socket.to(roomID).emit(CodeServiceMsg.UPDATE_LANG, langId);
	}
};

const positionToOffset = (
	code: string,
	line: number,
	column: number,
): number => {
	let offset = 0;
	let currentLine = 1;

	while (currentLine < line) {
		const nextNewline = code.indexOf("\n", offset);
		if (nextNewline === -1) {
			offset = code.length;
			break;
		}
		offset = nextNewline + 1;
		currentLine++;
	}

	return Math.min(offset + column - 1, code.length);
};

export const updateCode = (socket: Socket, operation: EditOp): void => {
	const roomID = getUserRoom(socket);
	const customId = getCustomId(socket.id);

	if (!(customId && roomID)) {
		return;
	}

	socket.to(roomID).emit(CodeServiceMsg.UPDATE_CODE, operation);

	const currentCode = getCode(roomID);
	const [txt, startLnNum, startCol, endLnNum, endCol] = operation;

	const startOffset = positionToOffset(currentCode, startLnNum, startCol);
	const endOffset = positionToOffset(currentCode, endLnNum, endCol);

	const updatedCode =
		currentCode.substring(0, startOffset) +
		txt +
		currentCode.substring(endOffset);

	const data = initializeRoom(roomID);
	data.code = updatedCode;
};

export const deleteRoom = (roomID: string): void => {
	roomData.delete(roomID);
};
