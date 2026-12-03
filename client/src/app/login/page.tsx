"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import StarCanvas from "@/components/star-canvas";

function LoginForm() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const nextUrl = searchParams.get("next") || "/dashboard";
	const { login, demoLogin } = useAuth();

	const [emailOrUsername, setEmailOrUsername] = useState("");
	const [password, setPassword] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmitting(true);
		try {
			await login(emailOrUsername, password);
			toast.success("Welcome back to the Renkei Sanctuary!");
			router.push(nextUrl);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Authentication failed");
		} finally {
			setSubmitting(false);
		}
	};

	const handleDemo = async () => {
		setSubmitting(true);
		try {
			await demoLogin();
			toast.success("Signed in as Demo Developer (Lead Zeus Sanctum)");
			router.push(nextUrl);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Demo login failed");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="relative flex min-h-screen items-center justify-center bg-[#090B10] p-3 sm:p-4 text-[#E6DEC8] overflow-x-hidden overflow-y-auto selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
			{/* Ambient Olympian Obsidian & Radial Gold Depth */}
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
			/>
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.06)_0%,transparent_60%)] pointer-events-none"
			/>
			<StarCanvas />

			<div className="relative w-full max-w-md rounded-2xl border border-[#D4AF37]/35 bg-[#121620]/95 p-5 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.18)] backdrop-blur-2xl">
				{/* Top Branding */}
				<div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-4">
					<Link href="/" className="group flex items-center gap-2.5 transition">
						<OlympusEmblem size={24} className="shrink-0 transition-transform group-hover:scale-105" />
						<div className="flex items-center gap-1.5">
							<span className="font-['Cinzel',serif] text-base font-black tracking-[0.18em] text-[#F0CE68] group-hover:text-[#FFF3B0] transition-colors">
								RENKEI
							</span>
							<span className="font-['Cinzel',serif] text-[10px] tracking-widest text-[#D4AF37]/60">
								✦ OLYMPUS
							</span>
						</div>
					</Link>
					<span className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[10px] font-mono text-[#F0CE68]">
						CLOUD SANCTUM
					</span>
				</div>

				{/* Engraved Serif Heading */}
				<h1 className="font-['Cinzel',serif] text-2xl font-bold tracking-wide text-[#F4EFE6]">
					Enter the Sacred Sanctum
				</h1>
				<p className="mt-1.5 text-xs sm:text-sm text-[#E6DEC8]/70 leading-relaxed">
					Authenticate with your credentials to access synchronized cloud workspaces.
				</p>

				<form onSubmit={handleSubmit} className="mt-6 space-y-4">
					<div className="space-y-1.5">
						<Label htmlFor="identifier" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Email or Divine Handle
						</Label>
						<Input
							id="identifier"
							placeholder="demo@renkei.dev or demo"
							value={emailOrUsername}
							onChange={(e) => setEmailOrUsername(e.target.value)}
							required
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="password" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Password Token
						</Label>
						<Input
							id="password"
							type="password"
							placeholder="••••••••"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							required
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<Button
						type="submit"
						disabled={submitting}
						className="min-h-[44px] h-11 w-full rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold tracking-wider text-[#0B0D12] shadow-[0_0_20px_rgba(212,175,55,0.35)] hover:brightness-110 transition"
					>
						{submitting ? "Igniting Link..." : "Sign In to Sanctum"}
						<ArrowRight className="ml-2 size-4" />
					</Button>
				</form>

				{/* Divider */}
				<div className="my-5 flex items-center gap-3">
					<div className="h-px flex-1 bg-[#D4AF37]/20" />
					<span className="font-serif text-[10px] text-[#D4AF37]/60 tracking-widest uppercase">
						◆ OR ◆
					</span>
					<div className="h-px flex-1 bg-[#D4AF37]/20" />
				</div>

				{/* Instant Demo Login Button */}
				<Button
					type="button"
					variant="outline"
					onClick={() => void handleDemo()}
					disabled={submitting}
					className="min-h-[44px] h-11 w-full rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 hover:border-[#38BDF8] shadow-[0_0_15px_rgba(56,189,248,0.12)] transition"
				>
					<Sparkles className="mr-2 size-4" />
					Instant Demo Login (demo@renkei.dev)
				</Button>

				{/* Register Link */}
				<p className="mt-5 text-center text-xs text-[#E6DEC8]/60">
					Don&apos;t have an account?{" "}
					<Link
						href="/register"
						className="font-semibold text-[#F0CE68] underline hover:text-[#FFF3B0] transition"
					>
						Forge one here
					</Link>
				</p>
			</div>
		</div>
	);
}

export default function LoginPage() {
	return (
		<Suspense fallback={<div className="min-h-screen bg-[#090B10] flex items-center justify-center text-[#F0CE68]">Summoning Sanctum...</div>}>
			<LoginForm />
		</Suspense>
	);
}
