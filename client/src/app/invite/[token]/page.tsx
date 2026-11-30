"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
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

	useEffect(() => {
		if (loading || !user || !token) return;
		let cancelled = false;
		void (async () => {
			try {
				setStatus("Admitting to Olympian Sanctum...");
				const res = await api.acceptInvite(token);
				if (cancelled) return;
				toast.success(`Joined sacred sanctuary "${res.project.name}"!`);
				router.replace(`/workspace/${res.project.id}`);
			} catch (err) {
				if (cancelled) return;
				setError(
					err instanceof Error ? err.message : "Failed to accept sacred invite.",
				);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [loading, user, token, router]);

	return (
		<div className="relative flex min-h-screen items-center justify-center bg-[#090B10] p-6 text-[#E6DEC8] overflow-hidden selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
			/>
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.06)_0%,transparent_60%)] pointer-events-none"
			/>
			<StarCanvas />

			<div className="relative w-full max-w-md rounded-2xl border border-[#D4AF37]/35 bg-[#121620]/95 p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.18)] backdrop-blur-2xl">
				<OlympusEmblem size={36} className="mx-auto mb-3" />
				<p className="font-mono text-[10px] tracking-widest text-[#D4AF37] uppercase mb-1">
					✦ OLYMPIAN ALLIANCE
				</p>
				<h1 className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
					Sacred Sanctuary Invitation
				</h1>

				{error ? (
					<div className="mt-5 space-y-4">
						<p className="text-xs text-red-400 bg-red-950/40 border border-red-500/20 p-3 rounded-xl">{error}</p>
						<Link href="/dashboard" className="block">
							<Button variant="outline" className="w-full border-[#D4AF37]/35 bg-[#0B0D12] text-[#F0CE68] hover:bg-[#D4AF37]/15">
								Back to Dashboard
							</Button>
						</Link>
					</div>
				) : !loading && !user ? (
					<div className="mt-5 space-y-3">
						<p className="text-xs text-[#E6DEC8]/70 leading-relaxed">
							Sign in with your account or demo key to accept this sanctuary invitation.
						</p>
						<Button
							onClick={() => void demoLogin()}
							className="w-full min-h-[44px] rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:brightness-110"
						>
							<Sparkles className="mr-2 size-4" />
							Demo Login & Accept Sanctum
						</Button>
						<Link href={`/login?next=/invite/${token}`} className="block">
							<Button variant="outline" className="w-full min-h-[44px] rounded-xl border-[#D4AF37]/35 bg-[#0B0D12]/80 text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]">
								Sign In with Account
							</Button>
						</Link>
					</div>
				) : (
					<p className="mt-5 text-xs font-mono text-[#F0CE68] animate-pulse">{status}</p>
				)}
			</div>
		</div>
	);
}
