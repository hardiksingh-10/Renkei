"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Sparkles, UserPlus } from "lucide-react";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import { WebsiteInviteModal } from "./website-invite-modal";
import { runHeroSequence } from "@/lib/animations/gsap-bridge";
import { motion } from "motion/react";

export function HeroSection() {
	const containerRef = useRef<HTMLDivElement>(null);
	const [inviteModalOpen, setInviteModalOpen] = useState(false);

	useEffect(() => {
		// Ensure landing page starts at the top on initial load/reload unless a specific hash anchor was targeted
		if (typeof window !== "undefined" && !window.location.hash) {
			window.scrollTo({ top: 0, left: 0, behavior: "instant" });
		}

		if (!containerRef.current) return;
		const cleanup = runHeroSequence(containerRef.current, {
			eyebrow: ".hero-eyebrow",
			title: ".hero-title",
			subtitle: ".hero-subtitle",
			description: ".hero-description",
			actions: ".hero-actions > *",
			scrollPrompt: ".hero-scroll-prompt",
		});
		return cleanup;
	}, []);

	return (
		<section
			id="sanctuary"
			ref={containerRef}
			className="relative flex min-h-screen w-full flex-col items-center justify-center px-4 pt-28 pb-16 text-center sm:px-6 lg:px-8 overflow-x-clip"
		>
			{/* Classical Greek Hairline Ambient Depth Glow */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-12 left-1/2 -z-10 h-96 w-full max-w-[760px] -translate-x-1/2 rounded-full bg-[#D4AF37]/10 blur-[130px]"
			/>

			<div className="mx-auto flex w-full max-w-4xl flex-col items-center min-w-0">
				{/* Eyebrow Pill */}
				<div className="hero-eyebrow mb-6 inline-flex max-w-full items-center gap-2 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3.5 sm:px-5 py-1.5 text-[11px] sm:text-xs font-mono text-[#F0CE68] shadow-[0_0_20px_rgba(212,175,55,0.2)] whitespace-nowrap shrink-0">
					<OlympusEmblem size={15} className="shrink-0" />
					<span className="font-['Cinzel',serif] tracking-wider font-semibold truncate">
						AVISHKAR × ELECTROMANIA • INNODEV
					</span>
					<span className="text-[#D4AF37]">•</span>
					<span className="tracking-wider">ECHOES OF OLYMPUS</span>
				</div>

				{/* Main Display Title */}
				<h1 className="hero-title font-['Cinzel',serif] text-[clamp(2.75rem,7.5vw,5.5rem)] font-black leading-tight tracking-tight text-center">
					<span className="bg-gradient-to-b from-[#FFFDF0] via-[#F0CE68] to-[#AA7C11] bg-clip-text text-transparent drop-shadow-[0_4px_35px_rgba(212,175,55,0.4)]">
						RENKEI
					</span>
				</h1>

				{/* Subtitle */}
				<h2 className="hero-subtitle mt-3 font-['Cinzel',serif] text-[clamp(1.15rem,2.8vw,2.15rem)] font-bold tracking-[0.16em] sm:tracking-[0.22em] text-[#F4EFE6] uppercase drop-shadow-sm leading-tight text-center">
					The Unity of Olympus
				</h2>

				{/* Full Description Copy */}
				<p className="hero-description mt-6 max-w-2xl px-2 text-[15px] sm:text-base leading-relaxed text-[#E6DEC8]/80 font-normal">
					Where the gods coordinate their creations. A real-time collaborative cloud IDE featuring persistent multi-file workspaces, live multi-cursor presence, Hephaestus Git forge, Athena AI Oracle, and zero-latency Olympian voice huddles.
				</p>

				{/* Primary Action Row - Responsive, Never Overflowing or Clipped */}
				<div className="hero-actions mt-9 flex flex-wrap items-center justify-center gap-3 sm:gap-4 w-full max-w-3xl px-2">
					{/* Button 1: Enter Cloud Dashboard */}
					<motion.div
						whileHover={{ scale: 1.02, y: -2 }}
						whileTap={{ scale: 0.98 }}
						transition={{ type: "spring", stiffness: 400, damping: 25 }}
						className="shrink-0"
					>
						<Link
							href="/dashboard"
							className="group inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D4AF37]/80 bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#D4AF37] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#0B0D12] shadow-[0_0_24px_rgba(212,175,55,0.35)] transition-all hover:brightness-110 whitespace-nowrap"
						>
							<span>Enter Cloud Dashboard</span>
							<ArrowRight className="size-4 transition-transform group-hover:translate-x-1 shrink-0" />
						</Link>
					</motion.div>

					{/* Button 2: Demo Sanctuary */}
					<motion.div
						whileHover={{ scale: 1.02, y: -2 }}
						whileTap={{ scale: 0.98 }}
						transition={{ type: "spring", stiffness: 400, damping: 25 }}
						className="shrink-0"
					>
						<Link
							href="/workspace/proj-starter-1"
							className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#38BDF8]/45 bg-[#121620]/90 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#38BDF8] shadow-[0_0_20px_rgba(56,189,248,0.15)] transition-all hover:bg-[#38BDF8]/15 hover:border-[#38BDF8] whitespace-nowrap"
						>
							<Sparkles className="size-4 shrink-0" />
							<span>Demo Sanctuary</span>
						</Link>
					</motion.div>

					{/* Button 3: Sign In / Demo Key */}
					<motion.div
						whileHover={{ scale: 1.02, y: -2 }}
						whileTap={{ scale: 0.98 }}
						transition={{ type: "spring", stiffness: 400, damping: 25 }}
						className="shrink-0"
					>
						<Link
							href="/login"
							className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#0B0D12]/85 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium text-[#E6DEC8] transition-all hover:border-[#D4AF37]/70 hover:bg-[#D4AF37]/10 hover:text-[#F0CE68] whitespace-nowrap"
						>
							<span>Sign In / Demo Key</span>
						</Link>
					</motion.div>

					{/* Button 4: Invite & Share Button */}
					<motion.div
						whileHover={{ scale: 1.02, y: -2 }}
						whileTap={{ scale: 0.98 }}
						transition={{ type: "spring", stiffness: 400, damping: 25 }}
						className="shrink-0"
					>
						<button
							type="button"
							onClick={() => setInviteModalOpen(true)}
							className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-[#F0CE68] transition-all hover:bg-[#D4AF37]/30 hover:border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)] whitespace-nowrap"
							title="Invite Collaborators & Share Room Link"
						>
							<UserPlus className="size-4 shrink-0 text-[#F0CE68]" />
							<span>✦ Invite & Share</span>
						</button>
					</motion.div>
				</div>

				{/* Scroll Cue Indicator */}
				<div className="hero-scroll-prompt mt-14 sm:mt-16 pt-2">
					<a
						href="#powers"
						className="group inline-flex flex-col items-center gap-2 text-xs font-mono tracking-[0.16em] sm:tracking-[0.2em] text-[#D4AF37]/75 transition hover:text-[#F0CE68] select-none"
					>
						<span className="text-[10px] sm:text-[11px] whitespace-nowrap">
							◆◆◆◆ ✦ SCROLL TO EXPLORE THE PANTHEON ✦ ◆◆◆◆
						</span>
						<ArrowDown className="size-4 text-[#F0CE68] animate-bounce" />
					</a>
				</div>
			</div>

			<WebsiteInviteModal open={inviteModalOpen} onOpenChange={setInviteModalOpen} />
		</section>
	);
}
