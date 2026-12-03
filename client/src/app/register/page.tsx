"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import StarCanvas from "@/components/star-canvas";

export default function RegisterPage() {
	const router = useRouter();
	const { register } = useAuth();

	const [name, setName] = useState("");
	const [username, setUsername] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmitting(true);
		try {
			await register({ name, username, email, password });
			toast.success("Account forged! Welcome to the Pantheon.");
			router.push("/dashboard");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Registration failed");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="relative flex min-h-screen items-center justify-center bg-[#090B10] p-3 sm:p-4 text-[#E6DEC8] overflow-x-hidden overflow-y-auto selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
			{/* Ambient Olympian Depth */}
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
						NEW INITIATE
					</span>
				</div>

				<h1 className="font-['Cinzel',serif] text-2xl font-bold tracking-wide text-[#F4EFE6]">
					Forge Your Olympian Identity
				</h1>
				<p className="mt-1.5 text-xs sm:text-sm text-[#E6DEC8]/70 leading-relaxed">
					Join the Pantheon and build real-time collaborative cloud architectures.
				</p>

				<form onSubmit={handleSubmit} className="mt-6 space-y-4">
					<div className="space-y-1.5">
						<Label htmlFor="name" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Full Name / Deific Title
						</Label>
						<Input
							id="name"
							placeholder="Athena Promachos"
							value={name}
							onChange={(e) => setName(e.target.value)}
							required
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="username" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Username Handle
						</Label>
						<Input
							id="username"
							placeholder="athena"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="email" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Sacred Email
						</Label>
						<Input
							id="email"
							type="email"
							placeholder="athena@olympus.dev"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							required
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="password" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
							Password Token (Min 4 chars)
						</Label>
						<Input
							id="password"
							type="password"
							placeholder="••••••••"
							value={password}
							onChange={(e) => setPassword(e.target.value)}
							required
							minLength={4}
							className="h-11 rounded-xl border border-[#D4AF37]/30 bg-[#0B0D12]/80 px-4 text-sm text-[#F4EFE6] placeholder:text-[#E6DEC8]/35 focus-visible:border-[#D4AF37] focus-visible:ring-[#D4AF37]/25"
						/>
					</div>

					<Button
						type="submit"
						disabled={submitting}
						className="min-h-[44px] h-11 w-full rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold tracking-wider text-[#0B0D12] shadow-[0_0_20px_rgba(212,175,55,0.35)] hover:brightness-110 transition mt-2"
					>
						{submitting ? "Forging Account..." : "Create Account"}
						<ArrowRight className="ml-2 size-4" />
					</Button>
				</form>

				<p className="mt-5 text-center text-xs text-[#E6DEC8]/60">
					Already an Olympian?{" "}
					<Link
						href="/login"
						className="font-semibold text-[#F0CE68] underline hover:text-[#FFF3B0] transition"
					>
						Sign into Sanctum
					</Link>
				</p>
			</div>
		</div>
	);
}
