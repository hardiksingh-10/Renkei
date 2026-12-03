/**
 * GitHub OAuth & Personal Access Token (PAT) API route handler.
 * Handles authentication flow with:
 * - OAuth callback processing
 * - PAT verification & httpOnly cookie setup
 * - Authentication status check & session cleanup
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { GITHUB_API_URL } from "@/lib/constants";
import { authCookie, githubAuthHandlers } from "@/lib/github";

export async function GET(req: NextRequest) {
	const code = new URL(req.url).searchParams.get("code");

	if (code) {
		const result = await githubAuthHandlers.callback(code);
		const baseUrl = new URL(req.url).origin;

		if (result.success) {
			return Response.redirect(`${baseUrl}/oauth/github?status=success`);
		}
		const redirectUrl = new URL(`${baseUrl}/oauth/github`);
		redirectUrl.searchParams.set("status", result.error);
		redirectUrl.searchParams.set("description", result.description);
		return Response.redirect(redirectUrl.toString());
	}

	return githubAuthHandlers.check();
}

export async function POST(req: NextRequest) {
	try {
		const body = (await req.json()) as { token?: string };
		const token = body.token?.trim();
		if (!token) {
			return NextResponse.json(
				{ error: "GitHub Personal Access Token is required." },
				{ status: 400 },
			);
		}

		const userRes = await fetch(`${GITHUB_API_URL}/user`, {
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: "application/vnd.github.v3+json",
			},
		});

		if (!userRes.ok) {
			return NextResponse.json(
				{ error: "Invalid or expired GitHub token." },
				{ status: 401 },
			);
		}

		const userData = (await userRes.json()) as {
			login: string;
			avatar_url: string;
		};
		await authCookie.set(token);

		return NextResponse.json({
			username: userData.login,
			avatarUrl: userData.avatar_url,
		});
	} catch {
		return NextResponse.json(
			{ error: "Failed to verify GitHub token." },
			{ status: 500 },
		);
	}
}

export function DELETE() {
	return githubAuthHandlers.logout();
}
