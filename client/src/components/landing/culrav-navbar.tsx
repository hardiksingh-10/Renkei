"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import { ArrowUpRight, Sparkles, UserPlus } from "lucide-react";
import { WebsiteInviteModal } from "./website-invite-modal";

export function CulravNavbar() {
	const [scrolled, setScrolled] = useState(false);
	const [inviteModalOpen, setInviteModalOpen] = useState(false);

	useEffect(() => {
		const handleScroll = () => {
			setScrolled(window.scrollY > 20);
		};
		window.addEventListener("scroll", handleScroll, { passive: true });
		return () => window.removeEventListener("scroll", handleScroll);
	}, []);

	return (
		<>
			<header
				className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
					scrolled
						? "h-16 border-b border-[#D4AF37]/30 bg-[#090B10]/95 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.8)]"
						: "h-20 border-b border-[#D4AF37]/15 bg-gradient-to-b from-[#090B10]/95 via-[#090B10]/60 to-transparent backdrop-blur-md"
				}`}
			>
				<div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
					{/* Left: Brand Emblem + Title */}
					<Link
						href="/"
						className="group flex items-center gap-2.5 transition shrink-0"
						title="RENKEI — The Unity of Olympus"
					>
						<OlympusEmblem size={28} className="shrink-0 transition-transform group-hover:scale-105" />
						<div className="flex items-center gap-2">
							<span className="font-['Cinzel',serif] text-base sm:text-lg font-black tracking-[0.18em] text-[#F0CE68] group-hover:text-[#FFF3B0] transition-colors whitespace-nowrap">
								RENKEI
							</span>
							<span className="hidden sm:inline font-['Cinzel',serif] text-[10px] tracking-widest text-[#D4AF37]/60 whitespace-nowrap">
								✦ OLYMPUS
							</span>
						</div>
					</Link>

					{/* Center: Clean Smooth-Scroll Links */}
					<nav className="hidden md:flex items-center gap-6 lg:gap-8 shrink-0">
						<a
							href="#sanctuary"
							className="font-['Cinzel',serif] text-xs font-semibold tracking-widest text-[#E6DEC8]/75 transition hover:text-[#F0CE68] hover:drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] whitespace-nowrap"
						>
							Sanctuary
						</a>
						<a
							href="#powers"
							className="font-['Cinzel',serif] text-xs font-semibold tracking-widest text-[#E6DEC8]/75 transition hover:text-[#F0CE68] hover:drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] whitespace-nowrap"
						>
							Pantheon Powers
						</a>
						<a
							href="#enter-realm"
							className="font-['Cinzel',serif] text-xs font-semibold tracking-widest text-[#E6DEC8]/75 transition hover:text-[#F0CE68] hover:drop-shadow-[0_0_8px_rgba(212,175,55,0.4)] whitespace-nowrap"
						>
							Enter Realm
						</a>
						<Link
							href="/dashboard"
							className="font-['Cinzel',serif] text-xs font-semibold tracking-widest text-[#F0CE68] transition hover:text-[#FFF3B0] flex items-center gap-1 whitespace-nowrap"
						>
							<span>Workspaces</span>
						</Link>
					</nav>

					{/* Right: Status Pill + Invite Button + Launch Workspace */}
					<div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
						{/* OLYMPUS-LIVE Pill */}
						<div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-1 text-[10px] font-mono font-medium text-[#34D399] shadow-[0_0_10px_rgba(52,211,153,0.15)] whitespace-nowrap shrink-0">
							<span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
							<span>OLYMPUS-LIVE</span>
						</div>

						{/* Prominent Invite / Share Trigger */}
						<button
							type="button"
							onClick={() => setInviteModalOpen(true)}
							className="inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#F0CE68] hover:bg-[#D4AF37]/30 shadow-[0_0_12px_rgba(212,175,55,0.2)] transition whitespace-nowrap shrink-0"
							title="Invite Collaborators & Share Room Link"
						>
							<UserPlus className="size-3.5 text-[#F0CE68]" />
							<span>Invite</span>
						</button>

						{/* Launch Workspace CTA Button */}
						<Link
							href="/workspace/proj-starter-1"
							className="group inline-flex min-h-[38px] sm:min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#D4AF37] px-3.5 sm:px-4 py-1.5 text-xs font-bold text-[#0B0D12] shadow-[0_0_18px_rgba(212,175,55,0.35)] transition-all hover:brightness-110 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
						>
							<span>Launch Workspace</span>
							<ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
						</Link>
					</div>
				</div>
			</header>

			{/* Website Global Invite Modal */}
			<WebsiteInviteModal open={inviteModalOpen} onOpenChange={setInviteModalOpen} />
		</>
	);
}
