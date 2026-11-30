"use client";

import React from "react";
import { CeremonialDivider } from "./ceremonial-divider";
import { ShowcaseGrid } from "@/components/showcase-grid";
import { motion } from "motion/react";

export function PantheonPowersSection() {
	return (
		<section
			id="powers"
			className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 overflow-x-clip"
		>
			{/* Section Ceremonial Divider */}
			<CeremonialDivider label="ACT I • THE SIX REALMS OF RENKEI" />

			{/* Section Header with Smooth Viewport Rise */}
			<motion.div
				initial={{ opacity: 0, y: 26 }}
				whileInView={{ opacity: 1, y: 0 }}
				viewport={{ once: true, margin: "-60px" }}
				transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
				className="mx-auto max-w-3xl text-center mb-12 sm:mb-16 min-w-0"
			>
				<p className="font-mono text-xs font-semibold tracking-[0.25em] text-[#D4AF37] uppercase">
					UNIFIED CLOUD ARCHITECTURE
				</p>
				<h2 className="mt-2 font-['Cinzel',serif] text-[clamp(1.75rem,3.8vw,2.85rem)] font-bold text-[#F4EFE6] leading-tight text-center">
					The Pantheon of Powers
				</h2>
				<p className="mt-3 text-sm sm:text-base text-[#E6DEC8]/75 leading-relaxed max-w-xl mx-auto px-2">
					Six sacred divine faculties synchronized in real-time for developers and deities alike.
				</p>
			</motion.div>

			{/* 3×2 Grid of Interactive Cards */}
			<ShowcaseGrid />
		</section>
	);
}
