/**
 * Minimal Hocuspocus Yjs WebSocket Server for RENKEI – The Unity of Olympus.
 *
 * Syncs Y.Doc binary updates & Yjs Awareness (cursors, selections, active file,
 * typing status) across connected browsers and bridges document snapshots into
 * PostgreSQL via Prisma `FileNode` / `InstantRoom`.
 *
 * Setup & Run:
 *   npm install @hocuspocus/server yjs
 *   npx tsx hocuspocus/server.ts
 *
 * Then set in client/.env:
 *   NEXT_PUBLIC_HOCUSPOCUS_URL=ws://localhost:1234
 */

import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { prisma } from "../src/db/prisma.js";
import * as authService from "../src/service/auth-service.js";

const HOCUSPOCUS_PORT = Number(process.env.HOCUSPOCUS_PORT) || 1234;

const server = new Server({
	port: HOCUSPOCUS_PORT,
	debounce: 1800,
	maxDebounce: 8000,

	async onAuthenticate({ token, documentName }) {
		// Allow anonymous Instant Sanctum rooms (`room:<id>`), enforce JWT on `workspace:<id>`
		if (documentName.startsWith("room:")) {
			return { user: { id: "guest", name: "Olympian Guest" } };
		}
		if (!token) {
			throw new Error("Unauthorized: missing Sanctum token");
		}
		const payload = authService.verifyToken(token);
		if (!payload) {
			throw new Error("Unauthorized: invalid token");
		}
		return {
			user: { id: payload.sub, name: payload.username },
		};
	},

	async onLoadDocument({ documentName, document }) {
		if (documentName.startsWith("workspace:")) {
			const workspaceId = documentName.slice("workspace:".length);
			const files = await prisma.fileNode.findMany({
				where: { workspaceId, type: "FILE" },
				select: { id: true, content: true },
			});
			document.transact(() => {
				for (const f of files) {
					const yText = document.getText(`file:${f.id}`);
					if (yText.length === 0 && f.content) {
						yText.insert(0, f.content);
					}
				}
			});
		} else if (documentName.startsWith("room:")) {
			const roomCode = documentName.slice("room:".length);
			const room = await prisma.instantRoom.findUnique({
				where: { roomCode },
				select: { code: true },
			});
			if (room?.code) {
				document.transact(() => {
					const yText = document.getText(`file:${documentName}`);
					if (yText.length === 0) {
						yText.insert(0, room.code);
					}
				});
			}
		}
		return document;
	},

	async onStoreDocument({ documentName, document }) {
		if (documentName.startsWith("workspace:")) {
			const workspaceId = documentName.slice("workspace:".length);
			const updates: ReturnType<typeof prisma.fileNode.updateMany>[] = [];

			for (const [key, shared] of document.share.entries()) {
				if (key.startsWith("file:") && shared instanceof Y.Text) {
					const fileId = key.slice("file:".length);
					updates.push(
						prisma.fileNode.updateMany({
							where: { id: fileId, workspaceId },
							data: {
								content: shared.toString(),
								version: { increment: 1 },
							},
						}),
					);
				}
			}

			if (updates.length > 0) {
				await prisma.$transaction(updates);
			}
		} else if (documentName.startsWith("room:")) {
			const roomCode = documentName.slice("room:".length);
			const yText = document.getText(`file:${documentName}`);
			await prisma.instantRoom.upsert({
				where: { roomCode },
				create: {
					id: `room-${roomCode.toLowerCase()}`,
					roomCode,
					code: yText.toString(),
					language: "python",
				},
				update: {
					code: yText.toString(),
					version: { increment: 1 },
				},
			});
		}
	},
});

void server.listen().then(() => {
	console.info(`[Hocuspocus] Olympian CRDT Server listening on ws://localhost:${HOCUSPOCUS_PORT}`);
});

