import Image from "next/image";
import { ShowcaseImage } from "./showcase-grid";

const hexToRgb = (hex: string) => {
	const clean = hex.replace("#", "");
	const bigint = parseInt(clean, 16);
	return {
		r: (bigint >> 16) & 255,
		g: (bigint >> 8) & 255,
		b: bigint & 255,
	};
};

const ShowcaseCard = ({ image }: { image: ShowcaseImage }) => {
	const { r, g, b } = hexToRgb(image.color);

	return (
		<div className="group relative flex flex-col overflow-hidden rounded-[24px] border border-[#D4AF37]/25 bg-[#121620]/95 backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-[rgba(212,175,55,0.55)] hover:shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_30px_rgba(212,175,55,0.22)] min-w-0">
			{/* Hover border illumination + glow */}
			<div
				className="absolute inset-0 rounded-[24px] opacity-0 transition-opacity duration-300 group-hover:opacity-100 pointer-events-none"
				style={{
					border: `1px solid rgba(212, 175, 55, 0.55)`,
					boxShadow: `
            0 0 30px rgba(${r},${g},${b},0.22),
            0 16px 40px rgba(0,0,0,0.65),
            inset 0 0 20px rgba(212,175,55,0.08)
          `,
				}}
			/>

			{/* Colored ambient glow */}
			<div className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 pointer-events-none">
				<div
					className="absolute left-1/2 -top-32 size-64 -translate-x-1/2 rounded-full blur-3xl"
					style={{
						background: `rgba(${r},${g},${b},0.12)`,
					}}
				/>
				<div
					className="absolute bottom-0 right-0 size-48 rounded-full blur-3xl"
					style={{
						background: `rgba(${r},${g},${b},0.10)`,
					}}
				/>
			</div>

			{/* Preview Image with Aspect Ratio and Hairline Gold Border */}
			<div className="relative aspect-video w-full overflow-hidden border-b border-[#D4AF37]/15 shrink-0 bg-[#0B0D12]">
				<Image
					alt={image.alt}
					fill
					loading="eager"
					src={image.src}
					sizes="(min-width: 1189px) 33vw, (min-width: 640px) 50vw, 100vw"
					className="object-cover transition-all duration-700 group-hover:scale-105 opacity-90 group-hover:opacity-100"
				/>

				<div className="absolute inset-0 bg-gradient-to-t from-[#121620] via-[#121620]/35 to-transparent" />

				{/* Mythic Corner Glyph */}
				<div className="absolute top-3 right-3 font-serif text-[11px] text-[#D4AF37]/70 select-none">
					✦
				</div>
			</div>

			{/* Content Area with Generous Internal Padding (p-5 sm:p-6) */}
			<div className="relative flex flex-1 flex-col justify-between p-5 sm:p-6 min-w-0">
				<div>
					<div className="mb-2.5 flex items-center gap-3">
						<div
							className="flex size-8 shrink-0 items-center justify-center rounded-xl border transition-all duration-500 group-hover:scale-110 shadow-sm"
							style={{
								color: image.color,
								background: `rgba(${r},${g},${b},0.15)`,
								borderColor: `rgba(${r},${g},${b},0.35)`,
								boxShadow: `0 0 16px rgba(${r},${g},${b},0.25)`,
							}}
						>
							{image.icon}
						</div>

						<h3 className="font-['Cinzel',serif] text-sm sm:text-[15px] font-bold tracking-wide text-[#F4EFE6] group-hover:text-[#F0CE68] transition-colors truncate">
							{image.title}
						</h3>
					</div>

					<p className="text-xs sm:text-[13px] leading-relaxed text-[#E6DEC8]/75">
						{image.description}
					</p>
				</div>

				<div className="mt-4 pt-3 border-t border-[#D4AF37]/10 flex items-center justify-between text-[10px] font-mono text-[#D4AF37]/60">
					<span>SACRED FACULTY</span>
					<span>◆ OLYMPUS</span>
				</div>
			</div>
		</div>
	);
};

export default ShowcaseCard;
