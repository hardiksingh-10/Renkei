/**
 * Showcase grid component for displaying feature highlights.
 * Features:
 * - Responsive 3x2 grid layout
 * - Exact Olympian feature descriptions
 * - Staggered smooth viewport entrance animations
 *
 * By Kunal Das & Renkei Team
 */

"use client";

import {
	Code2,
	GitPullRequestCreateArrow,
	LayoutTemplate,
	NotebookPen,
	Terminal,
	Video,
} from "lucide-react";
import type { ReactNode } from "react";
import ShowcaseCard from "./showcase-card";
import { motion } from "motion/react";

export interface ShowcaseImage {
	alt: string;
	description: string;
	icon: ReactNode;
	src: string;
	title: string;
	color: string;
}

const showcaseImages: ShowcaseImage[] = [
	{
		src: "/images/showcase/collaborate.png",
		alt: "Real-time collaboration",
		title: "Real-Time Collaboration",
		description:
			"Code together across Olympian realms with live cursor tracking, highlighting, and follow mode",
		icon: <Code2 className="size-4 shrink-0" />,
		color: "#38BDF8",
	},
	{
		src: "/images/showcase/terminal.png",
		alt: "Shared terminal",
		title: "Shared Olympian Terminal",
		description:
			"Execute code collaboratively with over 14 supported languages in real time",
		icon: <Terminal className="size-4 shrink-0" />,
		color: "#D4AF37",
	},
	{
		src: "/images/showcase/live-preview.png",
		alt: "Live preview",
		title: "Live Preview Sanctuary",
		description:
			"Instantaneous visual render with loaded libraries like Tailwind CSS, Lucide, and charts",
		icon: <LayoutTemplate className="size-4 shrink-0" />,
		color: "#34D399",
	},
	{
		src: "/images/showcase/github.png",
		alt: "GitHub integrated",
		title: "Hephaestus Git Forge",
		description:
			"Save, branch, commit, and push your sacred repositories directly from the cloud",
		icon: <GitPullRequestCreateArrow className="size-4 shrink-0" />,
		color: "#F97316",
	},
	{
		src: "/images/showcase/notepad.png",
		alt: "Shared scrolls documentation",
		title: "Olympian Shared Scrolls",
		description:
			"Rich text and markdown documentation synchronized simultaneously between teammates",
		icon: <NotebookPen className="size-4 shrink-0" />,
		color: "#F4EFE6",
	},
	{
		src: "/images/showcase/video.png",
		alt: "Video and voice",
		title: "Sanctum Voice & Video",
		description:
			"Zero-latency WebRTC huddle with spatial speaking auras across collaborators",
		icon: <Video className="size-4 shrink-0" />,
		color: "#A78BFA",
	},
];

const ShowcaseGrid = () => {
	return (
		<div className="relative w-full overflow-hidden">
			{/* Subtle ambient depth background glow */}
			<div className="pointer-events-none absolute inset-0 overflow-hidden">
				<div className="absolute left-1/4 top-20 h-72 w-72 rounded-full bg-cyan-400/5 blur-[140px]" />
				<div className="absolute bottom-20 right-1/4 h-72 w-72 rounded-full bg-[#D4AF37]/5 blur-[140px]" />
			</div>

			<div className="relative grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
				{showcaseImages.map((image, index) => (
					<motion.div
						key={image.title}
						initial={{ opacity: 0, y: 32, scale: 0.98 }}
						whileInView={{ opacity: 1, y: 0, scale: 1 }}
						viewport={{ once: true, margin: "-40px" }}
						transition={{
							duration: 0.65,
							delay: index * 0.08,
							ease: [0.16, 1, 0.3, 1],
						}}
						className="flex"
					>
						<ShowcaseCard image={image} />
					</motion.div>
				))}
			</div>
		</div>
	);
};

export { ShowcaseGrid };
