"use client";

import React, { useState } from "react";
import Image from "next/image";
import { OlympusEmblem } from "./olympus-emblem";
import {
	Flame,
	Zap,
	Plus,
	X,
	Sparkles,
	Maximize2,
	Eye,
	Layers,
	ShieldCheck,
} from "lucide-react";

interface OlympusTabBarProps {
	className?: string;
	showPreviewToggle?: boolean;
}

export function OlympusTabBar({
	className = "",
	showPreviewToggle = true,
}: OlympusTabBarProps) {
	const [activeTab, setActiveTab] = useState<"renkei" | "avishkar" | "electromania">("renkei");
	const [showBannerArt, setShowBannerArt] = useState(false);

	return (
		<div
			className={`w-full overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#0B0D12]/95 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl ${className}`}
		>
			{/* Top Window Meta Chrome */}
			<div className="flex h-9 items-center justify-between border-b border-[#D4AF37]/20 bg-[#121620]/90 px-4 text-xs">
				{/* Classical Window Dots */}
				<div className="flex items-center gap-2">
					<div className="h-2.5 w-2.5 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/30 shadow-[0_0_8px_rgba(212,175,55,0.4)]" />
					<div className="h-2.5 w-2.5 rounded-full border border-[#38BDF8]/60 bg-[#38BDF8]/30 shadow-[0_0_8px_rgba(56,189,248,0.4)]" />
					<div className="h-2.5 w-2.5 rounded-full border border-[#F97316]/60 bg-[#F97316]/30 shadow-[0_0_8px_rgba(249,115,22,0.4)]" />
				</div>

				{/* Center Sanctum Crest / Window Title */}
				<div className="flex items-center gap-2 font-mono text-[11px] tracking-widest text-[#E6DEC8]/70">
					<span className="text-[#D4AF37]">✦</span>
					<span className="font-['Cinzel',serif] tracking-wider text-[#F4EFE6]/90">
						ECHOES OF OLYMPUS
					</span>
					<span className="text-[#D4AF37]/50">•</span>
					<span>CULRAV-AVISHKAR REALM ARCHITECTURE</span>
					<span className="text-[#D4AF37]">✦</span>
				</div>

				{/* Right Quick Controls */}
				<div className="flex items-center gap-3 text-[11px] text-[#D4AF37]/80">
					{showPreviewToggle && (
						<button
							onClick={() => setShowBannerArt(!showBannerArt)}
							className="flex items-center gap-1.5 rounded-md border border-[#D4AF37]/30 bg-[#191E2B] px-2 py-0.5 text-[10px] text-[#F0CE68] transition hover:bg-[#D4AF37]/20"
							title="Toggle 4K Cinematic Olympus Mockup"
						>
							<Eye className="size-3" />
							<span>{showBannerArt ? "Hide Art" : "View 4K Banner Art"}</span>
						</button>
					)}
					<div className="flex items-center gap-1 font-mono text-[10px] text-[#34D399]">
						<ShieldCheck className="size-3" />
						<span>SYNCED</span>
					</div>
				</div>
			</div>

			{/* Main Horizontal Tab Strip */}
			<div className="flex items-center overflow-x-auto border-b border-[#D4AF37] bg-[#0E1118] px-3 pt-2 scrollbar-none">
				{/* Tab 1: Primary RENKEI — THE UNITY OF OLYMPUS */}
				<button
					onClick={() => setActiveTab("renkei")}
					className={`group relative flex items-center gap-3 rounded-t-lg px-4 py-2 text-xs transition-all ${activeTab === "renkei"
							? "border-t-2 border-x-2 border-[#D4AF37] bg-[#0B0D12] text-[#F4EFE6] shadow-[0_-4px_16px_rgba(212,175,55,0.2)]"
							: "border-t-2 border-x-2 border-transparent bg-transparent text-[#E6DEC8]/60 hover:bg-[#121620]/50 hover:text-[#E6DEC8]"
						}`}
				>
					<OlympusEmblem size={24} className="shrink-0" />
					<div className="flex flex-col items-start leading-tight text-left">
						<div className="flex items-center gap-1.5">
							<span className="font-['Cinzel',serif] text-[13px] font-black tracking-wider text-[#F0CE68]">
								RENKEI
							</span>
							<span className="text-xs font-serif text-[#D4AF37]">—</span>
							<span className="font-['Cinzel',serif] text-[11px] font-bold tracking-widest text-[#F4EFE6] uppercase">
								THE UNITY OF OLYMPUS
							</span>
						</div>
						<span className="mt-0.5 font-mono text-[10px] tracking-tight text-[#38BDF8]">
							Active Sanctum • Node Alpha
						</span>
					</div>

					{/* Golden active indicator pip */}
					{activeTab === "renkei" && (
						<span className="ml-4 inline-block size-2.5 rounded-full bg-[#EAB308] shadow-[0_0_10px_#F0CE68]" />
					)}
				</button>

				{/* Tab 2: Avishkar Fest (Culrav-Avishkar) */}
				<button
					onClick={() => setActiveTab("avishkar")}
					className={`group relative ml-1 flex items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs transition-all ${activeTab === "avishkar"
							? "border-t-2 border-x-2 border-[#F97316] bg-[#0B0D12] text-[#F4EFE6]"
							: "border-t-2 border-x-2 border-transparent bg-transparent text-[#E6DEC8]/60 hover:bg-[#121620]/50 hover:text-[#E6DEC8]"
						}`}
				>
					<div className="flex h-5 w-5 items-center justify-center rounded-md border border-[#F97316]/40 bg-[#F97316]/10 text-[#F97316]">
						<Flame className="size-3" />
					</div>
					<div className="flex flex-col items-start leading-none text-left">
						<span className="font-['Cinzel',serif] text-[11px] font-medium tracking-wide">
							Avishkar Fest
						</span>
						<span className="mt-0.5 font-mono text-[8.5px] text-[#F97316]/70">
							Tech Odyssey
						</span>
					</div>
					<X className="size-3 text-[#E6DEC8]/30 transition group-hover:text-[#E6DEC8]/70" />
				</button>

				{/* Tab 3: Electromania ✦ */}
				<button
					onClick={() => setActiveTab("electromania")}
					className={`group relative ml-1 flex items-center gap-2 rounded-t-lg px-3.5 py-2 text-xs transition-all ${activeTab === "electromania"
							? "border-t-2 border-x-2 border-[#38BDF8] bg-[#0B0D12] text-[#F4EFE6]"
							: "border-t-2 border-x-2 border-transparent bg-transparent text-[#E6DEC8]/60 hover:bg-[#121620]/50 hover:text-[#E6DEC8]"
						}`}
				>
					<div className="flex h-5 w-5 items-center justify-center rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]">
						<Zap className="size-3" />
					</div>
					<div className="flex flex-col items-start leading-none text-left">
						<span className="font-['Cinzel',serif] text-[11px] font-medium tracking-wide">
							Electromania ✦
						</span>
						<span className="mt-0.5 font-mono text-[8.5px] text-[#38BDF8]/70">
							Hardware & Logic
						</span>
					</div>
					<X className="size-3 text-[#E6DEC8]/30 transition group-hover:text-[#E6DEC8]/70" />
				</button>

				{/* Add New Tab Button */}
				<button
					title="Open new Olympian realm"
					className="ml-2 flex h-7 w-7 items-center justify-center rounded-lg border border-[#D4AF37]/20 text-[#D4AF37]/60 transition hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/10 hover:text-[#F0CE68]"
				>
					<Plus className="size-3.5" />
				</button>
			</div>

			{/* Sub-strip URL / Sanctuary Breadcrumb Bar */}
			<div className="flex items-center justify-between border-b border-[#D4AF37]/15 bg-[#121620]/60 px-4 py-2 text-xs">
				<div className="flex flex-1 items-center gap-2 rounded-lg border border-[#D4AF37]/20 bg-[#0B0D12]/80 px-3 py-1 font-mono text-[11px] text-[#E6DEC8]/80">
					<span className="text-[#D4AF37]">https://</span>
					<span className="text-[#F0CE68]">olympus.renkei.dev</span>
					<span className="text-[#38BDF8]">/sanctuary/main</span>
					<span className="ml-auto inline-flex items-center gap-1 rounded bg-[#D4AF37]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#F0CE68]">
						OLYMPUS-LIVE
					</span>
				</div>

				<div className="ml-4 flex items-center gap-3 text-[11px]">
					<div className="flex items-center gap-1.5 text-[#38BDF8]">
						<Sparkles className="size-3" />
						<span className="font-['Cinzel',serif] text-[10px] tracking-wider">
							THE UNITY ENGINE
						</span>
					</div>
				</div>
			</div>

			{/* Cinematic 4K Banner Art Overlay / Toggle Area */}
			{showBannerArt && (
				<div className="relative border-t border-[#D4AF37]/30 bg-[#0B0D12] p-4 animate-in fade-in zoom-in-95 duration-200">
					<div className="relative overflow-hidden rounded-xl border border-[#D4AF37]/40 shadow-[0_0_30px_rgba(212,175,55,0.25)]">
						<Image
							src="/images/olympus-banner.jpg"
							alt="RENKEI — The Unity of Olympus 4K Mockup"
							width={1600}
							height={900}
							className="h-auto w-full object-cover"
							priority
						/>
						<div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-transparent to-transparent opacity-60" />
						<div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs">
							<span className="font-['Cinzel',serif] text-sm font-bold text-[#F0CE68]">
								✦ RENKEI — The Unity of Olympus High-Precision Banner
							</span>
							<button
								onClick={() => setShowBannerArt(false)}
								className="rounded-md border border-[#D4AF37]/40 bg-[#0B0D12]/90 px-3 py-1 text-xs text-[#E6DEC8] hover:bg-[#D4AF37]/20"
							>
								Close Banner
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function OlympiumEmblemTab() {
	return <OlympusEmblem size={20} className="shrink-0" />;
}
