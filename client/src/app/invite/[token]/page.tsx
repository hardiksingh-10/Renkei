"use client";

import { Sparkles, UserCheck } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import StarCanvas from "@/components/star-canvas";

export default function InviteAcceptPage() {
	const params = useParams();
	const router = useRouter();
	const token = String(params.token || "");
	const { user, loading, demoLogin } = useAuth();
	const [status, setStatus] = useState("Authenticating sacred invitation...");
	const [error, setError] = useState<string | null>(null);
	const [displayName, setDisplayName] = useState("");
	const [projectName, setProjectName] = useState<string | null>(null);
	const [inviteRole, setInviteRole] = useState<string | null>(null);
	const [joining, setJoining] = useState(false);

	// Load invite preview & invited person's name (?as=... or stored invite name)
	useEffect(() => {
		if (!token) return;
		const urlAs =
			typeof window !== "undefined"
				? new URLSearchParams(window.location.search).get("as") || ""
				: "";
		if (urlAs.trim()) {
			setDisplayName(urlAs.trim());
		}

		void api
			.getInvitePreview(token)
			.then((preview) => {
				setProjectName(preview.projectName);
				setInviteRole(preview.role);
				if (preview.invitedName && !urlAs.trim()) {
					setDisplayName(preview.invitedName);
				}
			})
			.catch((err) => {
				setError(
					err instanceof Error ? err.message : "Invalid or revoked invite link.",
				);
			});
	}, [token]);

	const handleJoinSanctum = async (useDemo = false) => {
		if (joining || !token) return;
		setJoining(true);
		setError(null);
		try {
			if (useDemo && !user) {
				setStatus("Igniting demo session...");
				await demoLogin();
			}
			setStatus("Admitting to Olympian Sanctum...");
			const res = await api.acceptInvite(token);
			const chosenName =
				displayName.trim() || res.invitedName || user?.name || "Member";

			if (typeof window !== "undefined") {
				window.sessionStorage.setItem(
					`renkei_guest_name:${res.project.id}`,
					chosenName,
				);
			}

			toast.success(
				`Joined "${res.project.name}" as ${chosenName}!`,
			);
			router.replace(
				`/workspace/${res.project.id}?guestName=${encodeURIComponent(chosenName)}`,
			);
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Failed to accept sacred invite.",
			);
			setJoining(false);
		}
	};

	// Auto-redirect only if user is logged in AND there's no custom name prompt pending (or once preview loads without URL override)
	useEffect(() => {
		if (loading || !user || !token || joining || error) return;
		// Wait briefly so user sees or confirms the prefilled invited display name when present;
		// if no custom displayName was specified on the invite, admit immediately.
		const urlAs =
			typeof window !== "undefined"
				? new URLSearchParams(window.location.search).get("as")
				: null;
		if (!urlAs && projectName !== null && !displayName) {
			void handleJoinSanctum(false);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [loading, user, token, projectName]);

	return (
		<div className="relative flex min-h-screen items-center justify-center bg-[#090B10] p-3 sm:p-6 text-[#E6DEC8] overflow-x-hidden overflow-y-auto selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
			/>
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.06)_0%,transparent_60%)] pointer-events-none"
			/>
			<StarCanvas />

			<div className="relative w-full max-w-md rounded-2xl border border-[#D4AF37]/35 bg-[#121620]/95 p-5 sm:p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.18)] backdrop-blur-2xl">
				<OlympusEmblem size={36} className="mx-auto mb-3" />
				<p className="font-mono text-[10px] tracking-widest text-[#D4AF37] uppercase mb-1">
					✦ OLYMPIAN ALLIANCE
				</p>
				<h1 className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
					{projectName ? `Join "${projectName}"` : "Sacred Sanctuary Invitation"}
				</h1>
				{inviteRole && (
					<span className="mt-2 inline-block rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-0.5 font-mono text-[10px] font-semibold text-[#F0CE68]">
						Role Granted: {inviteRole}
					</span>
				)}

				{error ? (
					<div className="mt-5 space-y-4">
						<p className="text-xs text-red-400 bg-red-950/40 border border-red-500/20 p-3 rounded-xl">
							{error}
						</p>
						<Link href="/dashboard" className="block">
							<Button
								variant="outline"
								className="w-full border-[#D4AF37]/35 bg-[#0B0D12] text-[#F0CE68] hover:bg-[#D4AF37]/15"
							>
								Back to Dashboard
							</Button>
						</Link>
					</div>
				) : joining ? (
					<p className="mt-5 text-xs font-mono text-[#F0CE68] animate-pulse">
						{status}
					</p>
				) : (
					<div className="mt-5 space-y-4 text-left">
						<div className="space-y-1.5">
							<Label
								htmlFor="invite-display-name"
								className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase"
							>
								Your Live Cursor &amp; Presence Name
							</Label>
							<Input
								id="invite-display-name"
								placeholder="Enter your name (e.g. Prakhar)"
								value={displayName}
								onChange={(e) => setDisplayName(e.target.value)}
								className="h-11 rounded-xl border-[#D4AF37]/35 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37]"
							/>
							<p className="text-[11px] text-[#E6DEC8]/60">
								Teammates will see this name above your live cursor and in run logs.
							</p>
						</div>

						{user ? (
							<Button
								onClick={() => void handleJoinSanctum(false)}
								className="w-full min-h-[44px] rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:brightness-110"
							>
								<UserCheck className="mr-2 size-4" />
								Enter Sanctum as {displayName.trim() || user.name}
							</Button>
						) : (
							<div className="space-y-2.5">
								<Button
									onClick={() => void handleJoinSanctum(true)}
									className="w-full min-h-[44px] rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:brightness-110"
								>
									<Sparkles className="mr-2 size-4" />
									{displayName.trim()
										? `Enter Sanctum as ${displayName.trim()}`
										: "Instant Join & Accept Sanctum"}
								</Button>
								<Link href={`/login?next=/invite/${token}`} className="block">
									<Button
										variant="outline"
										className="w-full min-h-[44px] rounded-xl border-[#D4AF37]/35 bg-[#0B0D12]/80 text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]"
									>
										Sign In with Existing Account
									</Button>
								</Link>
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
