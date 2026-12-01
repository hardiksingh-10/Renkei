"use client";

import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import {
	api,
	getStoredToken,
	type PublicUser,
	setStoredToken,
	type UserPreferences,
} from "@/lib/api";

interface AuthContextValue {
	user: PublicUser | null;
	token: string | null;
	loading: boolean;
	login: (emailOrUsername: string, password: string) => Promise<void>;
	register: (input: {
		name: string;
		email: string;
		username?: string;
		password: string;
	}) => Promise<void>;
	demoLogin: () => Promise<void>;
	logout: () => void;
	updateProfile: (updates: {
		name?: string;
		avatar?: string;
		preferences?: Partial<UserPreferences>;
	}) => Promise<void>;
	refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<PublicUser | null>(null);
	const [token, setToken] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);

	const refreshUser = useCallback(async () => {
		const saved = getStoredToken();
		if (!saved) {
			setUser(null);
			setToken(null);
			setLoading(false);
			return;
		}
		setToken(saved);
		try {
			const res = await api.me();
			setUser(res.user);
		} catch {
			setStoredToken(null);
			setUser(null);
			setToken(null);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refreshUser();
	}, [refreshUser]);

	const login = useCallback(
		async (emailOrUsername: string, password: string) => {
			const res = await api.login({ emailOrUsername, password });
			setStoredToken(res.token);
			setToken(res.token);
			setUser(res.user);
		},
		[],
	);

	const register = useCallback(
		async (input: {
			name: string;
			email: string;
			username?: string;
			password: string;
		}) => {
			const res = await api.register(input);
			setStoredToken(res.token);
			setToken(res.token);
			setUser(res.user);
		},
		[],
	);

	const demoLogin = useCallback(async () => {
		const res = await api.demoLogin();
		setStoredToken(res.token);
		setToken(res.token);
		setUser(res.user);
	}, []);

	const logout = useCallback(() => {
		setStoredToken(null);
		setToken(null);
		setUser(null);
	}, []);

	const updateProfile = useCallback(
		async (updates: {
			name?: string;
			avatar?: string;
			preferences?: Partial<UserPreferences>;
		}) => {
			const res = await api.updateProfile(updates);
			setUser(res.user);
		},
		[],
	);

	return (
		<AuthContext.Provider
			value={{
				user,
				token,
				loading,
				login,
				register,
				demoLogin,
				logout,
				updateProfile,
				refreshUser,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth() {
	const ctx = useContext(AuthContext);
	if (!ctx) {
		throw new Error("useAuth must be used inside AuthProvider");
	}
	return ctx;
}
