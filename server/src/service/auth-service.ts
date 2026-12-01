import crypto from "node:crypto";
import { store } from "../db/store.js";
import type { PublicUser, UserPreferences, UserRecord } from "../db/types.js";

const JWT_SECRET =
	process.env.JWT_SECRET || "renkei-dev-secret-change-in-production";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function base64UrlEncode(input: string | Buffer): string {
	return Buffer.from(input)
		.toString("base64")
		.replace(/=/g, "")
		.replace(/\+/g, "-")
		.replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
	const padded = input.replace(/-/g, "+").replace(/_/g, "/");
	const padLength = (4 - (padded.length % 4)) % 4;
	return Buffer.from(padded + "=".repeat(padLength), "base64").toString(
		"utf-8",
	);
}

export function hashPassword(password: string): string {
	const salt = crypto.randomBytes(16).toString("hex");
	const derived = crypto.scryptSync(password, salt, 64).toString("hex");
	return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
	const [salt, key] = storedHash.split(":");
	if (!(salt && key)) {
		return false;
	}
	const keyBuf = Buffer.from(key, "hex");
	const derivedBuf = crypto.scryptSync(password, salt, 64);
	if (keyBuf.length !== derivedBuf.length) {
		return false;
	}
	return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface JwtPayload {
	sub: string;
	email: string;
	username: string;
	exp: number;
	iat: number;
}

export function signToken(user: UserRecord): string {
	const now = Math.floor(Date.now() / 1000);
	const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
	const payload = base64UrlEncode(
		JSON.stringify({
			sub: user.id,
			email: user.email,
			username: user.username,
			iat: now,
			exp: now + TOKEN_TTL_SECONDS,
		} satisfies JwtPayload),
	);
	const signature = base64UrlEncode(
		crypto
			.createHmac("sha256", JWT_SECRET)
			.update(`${header}.${payload}`)
			.digest(),
	);
	return `${header}.${payload}.${signature}`;
}

export function verifyToken(token: string): JwtPayload | null {
	try {
		const parts = token.split(".");
		if (parts.length !== 3) {
			return null;
		}
		const [header, payload, sig] = parts;
		if (!(header && payload && sig)) {
			return null;
		}
		const expectedSig = base64UrlEncode(
			crypto
				.createHmac("sha256", JWT_SECRET)
				.update(`${header}.${payload}`)
				.digest(),
		);
		const sigBuf = Buffer.from(sig);
		const expectedBuf = Buffer.from(expectedSig);
		if (
			sigBuf.length !== expectedBuf.length ||
			!crypto.timingSafeEqual(sigBuf, expectedBuf)
		) {
			return null;
		}
		const decoded = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
		if (decoded.exp < Math.floor(Date.now() / 1000)) {
			return null;
		}
		return decoded;
	} catch {
		return null;
	}
}

export function toPublicUser(user: UserRecord): PublicUser {
	const { passwordHash: _ignored, ...rest } = user;
	return rest;
}

export function getUserById(userId: string): UserRecord | undefined {
	return store.data.users.find((u) => u.id === userId);
}

export function registerUser(input: {
	name: string;
	email: string;
	username?: string;
	password: string;
}): { user: PublicUser; token: string } {
	const email = input.email.trim().toLowerCase();
	const name = input.name.trim();
	const username = (
		input.username?.trim() ||
		email.split("@")[0] ||
		"developer"
	)
		.toLowerCase()
		.replace(/[^a-z0-9_-]/g, "");

	if (!name || !email || !input.password || input.password.length < 4) {
		throw new Error(
			"Name, valid email, and password (min 4 characters) are required.",
		);
	}

	const existing = store.data.users.find(
		(u) => u.email === email || u.username === username,
	);
	if (existing) {
		throw new Error("A user with that email or username already exists.");
	}

	const user: UserRecord = {
		id: `user-${crypto.randomUUID().slice(0, 8)}`,
		name,
		email,
		username,
		passwordHash: hashPassword(input.password),
		avatar: `https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${encodeURIComponent(username)}`,
		preferences: {
			theme: "vs-dark",
			fontSize: 14,
			tabSize: 2,
			keybindings: "standard",
		},
		createdAt: new Date().toISOString(),
	};

	store.data.users.push(user);
	store.save();

	return { user: toPublicUser(user), token: signToken(user) };
}

export function loginUser(input: {
	emailOrUsername: string;
	password: string;
}): { user: PublicUser; token: string } {
	const identifier = input.emailOrUsername.trim().toLowerCase();
	const user = store.data.users.find(
		(u) => u.email === identifier || u.username === identifier,
	);
	if (!user || !verifyPassword(input.password, user.passwordHash)) {
		throw new Error("Invalid credentials.");
	}
	return { user: toPublicUser(user), token: signToken(user) };
}

export function demoLogin(): { user: PublicUser; token: string } {
	const demoUser = store.data.users.find((u) => u.email === "demo@renkei.dev");
	if (demoUser) {
		return { user: toPublicUser(demoUser), token: signToken(demoUser) };
	}
	return registerUser({
		name: "Demo Developer",
		email: "demo@renkei.dev",
		username: "demo",
		password: "demo1234",
	});
}

export function updateProfile(
	userId: string,
	updates: {
		name?: string;
		avatar?: string;
		preferences?: Partial<UserPreferences>;
	},
): PublicUser {
	const user = getUserById(userId);
	if (!user) {
		throw new Error("User not found.");
	}
	if (updates.name !== undefined && updates.name.trim()) {
		user.name = updates.name.trim();
	}
	if (updates.avatar !== undefined && updates.avatar.trim()) {
		user.avatar = updates.avatar.trim();
	}
	if (updates.preferences) {
		user.preferences = {
			...user.preferences,
			...updates.preferences,
		};
	}
	store.save();
	return toPublicUser(user);
}
