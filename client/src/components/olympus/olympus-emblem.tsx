import React from "react";

interface OlympusEmblemProps {
	className?: string;
	size?: number;
	glow?: boolean;
}

export function OlympusEmblem({
	className = "w-8 h-8",
	size = 32,
	glow = true,
}: OlympusEmblemProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 100 100"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			className={`inline-block select-none ${glow ? "drop-shadow-[0_0_10px_rgba(212,175,55,0.65)]" : ""} ${className}`}
		>
			<defs>
				{/* Olympian Gold Gradient */}
				<linearGradient id="olympianGold" x1="0%" y1="0%" x2="100%" y2="100%">
					<stop offset="0%" stopColor="#FFF3B0" />
					<stop offset="35%" stopColor="#D4AF37" />
					<stop offset="70%" stopColor="#AA7C11" />
					<stop offset="100%" stopColor="#F0CE68" />
				</linearGradient>

				{/* Aether Cyan Glow Accent */}
				<linearGradient id="aetherCyan" x1="0%" y1="100%" x2="100%" y2="0%">
					<stop offset="0%" stopColor="#38BDF8" />
					<stop offset="100%" stopColor="#818CF8" />
				</linearGradient>

				<filter id="goldGlow" x="-20%" y="-20%" width="140%" height="140%">
					<feGaussianBlur stdDeviation="3" result="blur" />
					<feComposite in="SourceGraphic" in2="blur" operator="over" />
				</filter>
			</defs>

			{/* Temple Pediment (Triangular Gable) */}
			<polygon
				points="50,10 88,28 12,28"
				fill="url(#olympianGold)"
				stroke="#FFF3B0"
				strokeWidth="1.5"
			/>
			{/* Pediment Acroterion / Crown Finial */}
			<polygon
				points="50,3 54,9 46,9"
				fill="#FFF3B0"
			/>
			{/* Pediment Tympanum Inset Detail */}
			<polygon
				points="50,15 80,26 20,26"
				fill="#0B0D12"
				opacity="0.85"
			/>
			<circle cx="50" cy="22" r="2.5" fill="url(#olympianGold)" />

			{/* Entablature Beam */}
			<rect
				x="10"
				y="28"
				width="80"
				height="4.5"
				rx="1"
				fill="url(#olympianGold)"
				stroke="#AA7C11"
				strokeWidth="0.8"
			/>

			{/* Classical Columns (4 fluted pillars) */}
			{/* Column 1 */}
			<rect x="16" y="32.5" width="6" height="42" rx="1" fill="url(#olympianGold)" />
			<line x1="19" y1="35" x2="19" y2="72" stroke="#AA7C11" strokeWidth="1" />

			{/* Column 2 */}
			<rect x="36" y="32.5" width="6" height="42" rx="1" fill="url(#olympianGold)" />
			<line x1="39" y1="35" x2="39" y2="72" stroke="#AA7C11" strokeWidth="1" />

			{/* Column 3 */}
			<rect x="58" y="32.5" width="6" height="42" rx="1" fill="url(#olympianGold)" />
			<line x1="61" y1="35" x2="61" y2="72" stroke="#AA7C11" strokeWidth="1" />

			{/* Column 4 */}
			<rect x="78" y="32.5" width="6" height="42" rx="1" fill="url(#olympianGold)" />
			<line x1="81" y1="35" x2="81" y2="72" stroke="#AA7C11" strokeWidth="1" />

			{/* Crepidoma / Temple Steps (Base) */}
			<rect x="8" y="74.5" width="84" height="4" rx="1" fill="url(#olympianGold)" />
			<rect x="4" y="78.5" width="92" height="4.5" rx="1" fill="url(#olympianGold)" />
			<rect x="1" y="83" width="98" height="5" rx="1" fill="#AA7C11" />

			{/* Sacred Unity / Infinity Knot intertwined between columns */}
			<path
				d="M32,53 C32,45 42,43 50,53 C58,63 68,61 68,53 C68,45 58,43 50,53 C42,63 32,61 32,53 Z"
				fill="none"
				stroke="#FFF3B0"
				strokeWidth="4"
				strokeLinecap="round"
				filter="url(#goldGlow)"
			/>
			<path
				d="M32,53 C32,45 42,43 50,53 C58,63 68,61 68,53 C68,45 58,43 50,53 C42,63 32,61 32,53 Z"
				fill="none"
				stroke="url(#aetherCyan)"
				strokeWidth="2"
				strokeLinecap="round"
			/>

			{/* Central Celestial Core Diamond */}
			<polygon
				points="50,49 53,53 50,57 47,53"
				fill="#F0CE68"
			/>
		</svg>
	);
}
