import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { BASE_SERVER_URL } from "@/lib/constants";
import { authCookie } from "@/lib/github";

/**
 * Server-to-server bridge that forwards an OAuth `access_token` httpOnly cookie
 * to the Renkei backend Forge session without exposing raw GitHub tokens to browser JS.
 */
export async function POST(req: NextRequest) {
	try {
		const tokenCookie = await authCookie.get();
		if (!tokenCookie?.value) {
			return NextResponse.json({ synced: false, reason: "no-oauth-cookie" });
		}

		const authHeader = req.headers.get("authorization");
		if (!authHeader) {
			return NextResponse.json({ error: "Renkei auth required" }, { status: 401 });
		}

		const serverBase =
			process.env.NEXT_PUBLIC_API_BASE_URL ||
			BASE_SERVER_URL ||
			"http://localhost:3001";

		const res = await fetch(`${serverBase}/api/forge/auth`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: authHeader,
			},
			body: JSON.stringify({
				token: tokenCookie.value,
				provider: "github",
			}),
		});

		if (!res.ok) {
			const data = await res.json().catch(() => ({}));
			return NextResponse.json(data, { status: res.status });
		}

		const data = await res.json();
		return NextResponse.json({ synced: true, ...data });
	} catch {
		return NextResponse.json(
			{ error: "Failed to sync GitHub OAuth session." },
			{ status: 500 },
		);
	}
}
