import type {
	ClientToServerEvents,
	ServerToClientEvents,
} from "@/types/socket-events";
import { io, type Socket } from "socket.io-client";

import { BASE_SERVER_URL } from "./constants";

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: TypedSocket | null = null;

export const getSocket = (): TypedSocket => {
	if (!socketInstance) {
		socketInstance = io(BASE_SERVER_URL, {
			transports: ["websocket", "polling"],
			autoConnect: false,
			timestampRequests: false,
		}) as TypedSocket;
	}

	if (!socketInstance.connected && !socketInstance.active) {
		socketInstance.connect();
	}

	return socketInstance;
};
