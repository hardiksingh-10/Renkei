"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { Flame, Zap } from "lucide-react";
import { CeremonialDivider } from "./ceremonial-divider";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import { RoomAccessForm } from "@/components/room-access-form";
import { motion } from "motion/react";

interface SanctuaryGatewaySectionProps {
	roomId: string;
}

export function SanctuaryGatewaySection({ roomId }: SanctuaryGatewaySectionProps) {
	return (
		<section
			id="enter-realm"
			className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 overflow-x-clip"
		>
			{/* Section Ceremonial Divider */}
			<CeremonialDivider label="ACT II • IGNITE YOUR REALM" />

			{/* Section Header with Smooth Viewport Rise */}
			<motion.div
				initial={{ opacity: 0, y: 26 }}
				whileInView={{ opacity: 1, y: 0 }}
				viewport={{ once: true, margin: "-60px" }}
				transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
				className="mx-auto max-w-3xl text-center mb-12 sm:mb-16 min-w-0"
			>
				<p className="font-mono text-xs font-semibold tracking-[0.25em] text-[#D4AF37] uppercase">
					GATEWAY TO OLYMPUS
				</p>
				<h2 className="mt-2 font-['Cinzel',serif] text-[clamp(1.75rem,3.8vw,2.75rem)] font-bold text-[#F4EFE6] leading-tight text-center">
					Enter the Sanctuary
				</h2>
				<p className="mt-3 text-sm sm:text-base text-[#E6DEC8]/75 leading-relaxed max-w-xl mx-auto px-2">
					Establish your presence or spawn a new coding sanctuary in seconds.
				</p>
			</motion.div>

			{/* Dual Pillar Cards + Central Gateway Form with Coordinated Stagger */}
			<div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
				{/* Left Pillar: Avishkar — Innovation */}
				<motion.div
					initial={{ opacity: 0, x: -30 }}
					whileInView={{ opacity: 1, x: 0 }}
					viewport={{ once: true, margin: "-50px" }}
					transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
					className="lg:col-span-3 flex flex-col justify-center rounded-2xl border border-[#F97316]/35 bg-[#121620]/90 p-6 sm:p-7 backdrop-blur-xl shadow-[0_10px_35px_rgba(0,0,0,0.6)] transition hover:border-[#F97316]/65 hover:-translate-y-1 min-w-0"
				>
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316] mb-4 shadow-[0_0_15px_rgba(249,115,22,0.2)]">
						<Flame className="size-5 shrink-0" />
					</div>
					<span className="font-mono text-[10px] sm:text-[11px] tracking-widest text-[#F97316] font-semibold">
						✦ CULRAV-AVISHKAR
					</span>
					<h3 className="mt-1 font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#F4EFE6]">
						Avishkar — Innovation
					</h3>
					<p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#E6DEC8]/70">
						Where ideas transcend mortal bounds. Culrav-Avishkar techno-cultural festival sanctuary celebrating cutting-edge algorithmic creativity and collaborative pair engineering.
					</p>
					<div className="mt-5 pt-3.5 border-t border-[#F97316]/20 flex items-center justify-between text-[11px] font-mono text-[#F97316]/80">
						<span>INNODEV CHALLENGE</span>
						<span>✦ 2026</span>
					</div>
				</motion.div>

				{/* Center Pillar: Interactive RoomAccessForm */}
				<motion.div
					initial={{ opacity: 0, y: 32, scale: 0.98 }}
					whileInView={{ opacity: 1, y: 0, scale: 1 }}
					viewport={{ once: true, margin: "-50px" }}
					transition={{ duration: 0.75, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
					className="lg:col-span-6 flex justify-center min-w-0"
				>
					<Suspense fallback={<div className="h-96 w-full max-w-[510px] animate-pulse rounded-2xl bg-[#121620]/60 border border-[#D4AF37]/20" />}>
						<RoomAccessForm roomId={roomId} />
					</Suspense>
				</motion.div>

				{/* Right Pillar: Electromania — Logic */}
				<motion.div
					initial={{ opacity: 0, x: 30 }}
					whileInView={{ opacity: 1, x: 0 }}
					viewport={{ once: true, margin: "-50px" }}
					transition={{ duration: 0.7, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
					className="lg:col-span-3 flex flex-col justify-center rounded-2xl border border-[#38BDF8]/35 bg-[#121620]/90 p-6 sm:p-7 backdrop-blur-xl shadow-[0_10px_35px_rgba(0,0,0,0.6)] transition hover:border-[#38BDF8]/65 hover:-translate-y-1 min-w-0"
				>
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8] mb-4 shadow-[0_0_15px_rgba(56,189,248,0.2)]">
						<Zap className="size-5 shrink-0" />
					</div>
					<span className="font-mono text-[10px] sm:text-[11px] tracking-widest text-[#38BDF8] font-semibold">
						✦ ELECTROMANIA
					</span>
					<h3 className="mt-1 font-['Cinzel',serif] text-lg sm:text-xl font-bold text-[#F4EFE6]">
						Electromania — Logic
					</h3>
					<p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#E6DEC8]/70">
						The sacred forge of logic, circuits, and high-performance compilation. Multi-language containerized execution engine supporting 14 languages with instant terminal streams.
					</p>
					<div className="mt-5 pt-3.5 border-t border-[#38BDF8]/20 flex items-center justify-between text-[11px] font-mono text-[#38BDF8]/80">
						<span>COMPUTATIONAL RIGOR</span>
						<span>✦ ENGINE</span>
					</div>
				</motion.div>
			</div>

			{/* Closing Ceremonial Divider */}
			<CeremonialDivider className="mt-20 sm:mt-24 mb-12" />

			{/* Antique Parchment / Obsidian Culrav-Avishkar Footer */}
			<motion.footer
				initial={{ opacity: 0, y: 20 }}
				whileInView={{ opacity: 1, y: 0 }}
				viewport={{ once: true, margin: "-40px" }}
				transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
				className="text-center space-y-6 pb-12 min-w-0"
			>
				<div className="flex items-center justify-center gap-3">
					<OlympusEmblem size={26} />
					<span className="font-['Cinzel',serif] text-lg sm:text-xl font-bold tracking-[0.2em] text-[#F0CE68]">
						RENKEI
					</span>
				</div>

				<p className="font-['Cinzel',serif] text-xs sm:text-sm font-semibold tracking-widest text-[#F4EFE6]/90 uppercase max-w-2xl mx-auto px-4 leading-relaxed">
					Forged in Myth, Powered by Unity • RENKEI — Avishkar × Electromania • Innodev
				</p>

				<p className="max-w-xl mx-auto text-xs text-[#E6DEC8]/55 leading-relaxed px-4">
					Inspired by Culrav-Avishkar (<a href="https://www.culrav-avishkar.com/" target="_blank" rel="noreferrer" className="text-[#D4AF37] underline hover:text-[#F0CE68] transition">culrav-avishkar.com</a>) &quot;Echoes of Olympus&quot; • Built for the DevSync Real-Time IDE Challenge.
				</p>

				<div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-2 text-xs font-mono text-[#E6DEC8]/70">
					<a href="#sanctuary" className="hover:text-[#F0CE68] transition whitespace-nowrap">Sanctuary</a>
					<span>•</span>
					<a href="#powers" className="hover:text-[#F0CE68] transition whitespace-nowrap">Pantheon Powers</a>
					<span>•</span>
					<Link href="/dashboard" className="hover:text-[#F0CE68] transition whitespace-nowrap">Cloud Dashboard</Link>
					<span>•</span>
					<Link href="/workspace/proj-starter-1" className="hover:text-[#F0CE68] transition whitespace-nowrap">Starter Workspace</Link>
					<span>•</span>
					<a href="https://github.com/kunaldasx/code-connect" target="_blank" rel="noreferrer" className="hover:text-[#F0CE68] transition whitespace-nowrap">GitHub Source</a>
				</div>

				<p className="text-[11px] font-mono text-[#E6DEC8]/40 pt-4">
					© 2026 RENKEI. All sacred realms synchronized.
				</p>
			</motion.footer>
		</section>
	);
}
