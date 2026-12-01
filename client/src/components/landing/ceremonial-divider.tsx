"use client";

import React from "react";
import { motion } from "motion/react";

interface CeremonialDividerProps {
	label?: string;
	className?: string;
}

export function CeremonialDivider({
	label,
	className = "",
}: CeremonialDividerProps) {
	return (
		<motion.div
			initial={{ opacity: 0, scaleX: 0.94 }}
			whileInView={{ opacity: 1, scaleX: 1 }}
			viewport={{ once: true, margin: "-50px" }}
			transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
			className={`relative flex w-full items-center justify-center my-12 ${className}`}
		>
			{/* Left hairline gold rule */}
			<div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4AF37]/35 to-[#D4AF37]/70" />

			{/* Center ornamental diamond motif */}
			<div className="mx-4 flex items-center gap-2 select-none shrink-0">
				<span className="text-[10px] tracking-widest text-[#D4AF37]/60">◆◆◆◆</span>
				<span className="text-[#F0CE68] text-xs">✦</span>
				{label && (
					<span className="font-['Cinzel',serif] text-xs font-bold tracking-[0.25em] text-[#F0CE68] uppercase px-1">
						{label}
					</span>
				)}
				<span className="text-[#F0CE68] text-xs">✦</span>
				<span className="text-[10px] tracking-widest text-[#D4AF37]/60">◆◆◆◆</span>
			</div>

			{/* Right hairline gold rule */}
			<div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4AF37]/35 to-[#D4AF37]/70" />
		</motion.div>
	);
}
