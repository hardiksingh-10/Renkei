import { RoomServiceMsg } from "@/types/message";
import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import { GITHUB_CLIENT_ID, GITHUB_OAUTH_URL } from "@/lib/constants";
import { getSocket } from "@/lib/socket";

import { storage } from "./services/storage";

declare global {
	interface Window {
		authWindow: Window | null;
	}
}

export const leaveRoom = (): void => {
	const socket = getSocket();

	socket.emit(RoomServiceMsg.LEAVE);
	storage.clear();
};

export const terminateRoom = (): void => {
	const socket = getSocket();

	socket.emit(RoomServiceMsg.TERMINATE);
	storage.clear();
};

export const cn = (...inputs: ClassValue[]) => {
	return twMerge(clsx(inputs));
};

export const parseError = (error: unknown): string => {
	if (error instanceof Error) {
		return error.message;
	}
	if (typeof error === "string") {
		return error;
	}

	return "An unknown error occurred";
};

export const loginWithGithub = () => {
	const width = 790;
	const height = 720;
	const left = window.screenX + (window.outerWidth - width) / 2;
	const top = window.screenY + (window.outerHeight - height) / 2;

	const clientId = GITHUB_CLIENT_ID;
	if (!clientId) {
		console.error("GitHub client ID is not configured.");
		return;
	}

	const redirectUri = `${window.location.origin}/api/github/auth`;
	const authUrl = new URL(`${GITHUB_OAUTH_URL}/authorize`);
	authUrl.searchParams.set("client_id", clientId);
	authUrl.searchParams.set("redirect_uri", redirectUri);
	authUrl.searchParams.set("scope", "repo");

	if (window.authWindow?.closed === false) {
		window.authWindow.focus();
	} else {
		window.authWindow = window.open(
			authUrl.toString(),
			"_blank",
			`width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=yes`,
		);
	}
};

const colorCache = new Map();

export const getBackgroundColor = (name: string): string => {
	if (colorCache.has(name)) {
		return colorCache.get(name);
	}

	let hash = 0;
	for (let i = 0; i < name.length; i++) {
		const char = name.charCodeAt(i);
		hash = ((hash << 5) - hash + char) >>> 0;
	}

	const golden_ratio_conjugate = 0.618_033_988_749_895;
	const golden_ratio_squared = 0.381_966_011_250_105;

	let hue = ((hash * golden_ratio_conjugate) % 1) * 360;

	const saturationBase = 85;
	const saturationRange = 15;
	const saturation =
		saturationBase + ((hash * golden_ratio_squared) % 1) * saturationRange;

	const lightnessBase = 55;
	const lightnessRange = 20;
	const lightness =
		lightnessBase +
		((hash * golden_ratio_conjugate * golden_ratio_squared) % 1) *
			lightnessRange;

	hue = (hue + name.length * 37) % 360;

	const backgroundColor = hslToHex(hue, saturation, lightness);
	colorCache.set(name, backgroundColor);
	return backgroundColor;
};

const hslToHex = (h: number, s: number, l: number): string => {
	const hNorm = h / 360;
	const sNorm = s / 100;
	const lNorm = l / 100;

	const a = sNorm * Math.min(lNorm, 1 - lNorm);
	const f = (n: number) => {
		const k = (n + hNorm * 12) % 12;
		const color = lNorm - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));

		return Math.round(color ** (1 / 2.2) * 255)
			.toString(16)
			.padStart(2, "0");
	};

	return `#${f(0)}${f(8)}${f(4)}`;
};

const getLuminance = (hexColor: string): number => {
	const hex = hexColor.replace("#", "");

	const toLinear = (v: number): number => {
		const vNorm = v / 255;
		return vNorm <= 0.039_28 ? vNorm / 12.92 : ((vNorm + 0.055) / 1.055) ** 2.4;
	};

	const r = toLinear(Number.parseInt(hex.substring(0, 2), 16));
	const g = toLinear(Number.parseInt(hex.substring(2, 4), 16));
	const b = toLinear(Number.parseInt(hex.substring(4, 6), 16));

	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const getTextColor = (backgroundColor: string): string => {
	const luminance = getLuminance(backgroundColor);
	return luminance < 0.5 ? "#fff" : "#000";
};

export const getContrastRatio = (color1: string, color2: string): number => {
	const l1 = getLuminance(color1);
	const l2 = getLuminance(color2);
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
};
