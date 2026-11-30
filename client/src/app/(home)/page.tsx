import { Suspense } from "react";
import { AboutButton } from "@/components/about-button";
import { CulravNavbar } from "@/components/landing/culrav-navbar";
import { HeroSection } from "@/components/landing/hero-section";
import { PantheonPowersSection } from "@/components/landing/pantheon-powers-section";
import { SanctuaryGatewaySection } from "@/components/landing/sanctuary-gateway-section";
import { TrigScrollObserver } from "@/components/landing/trig-scroll-observer";
import StarCanvas from "@/components/star-canvas";
import { Status } from "@/components/status";
import { MotionConfig } from "motion/react";

export default async function Page({
	searchParams,
}: {
	searchParams: Promise<{ room?: string }>;
}) {
	const params = await searchParams;
	const roomId = params.room?.toString() || "";

	return (
		<MotionConfig reducedMotion="user">
			<div className="relative min-h-screen bg-[#090B10] text-[#E6DEC8] selection:bg-[#D4AF37]/30 selection:text-[#F0CE68] overflow-x-clip">
				{/* Deep Obsidian Radial Background Canvas (Clean & Atmospheric, NO green/cyan circular halo) */}
				<div
					aria-hidden="true"
					role="presentation"
					className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
				/>
				<div
					aria-hidden="true"
					role="presentation"
					className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_40%,rgba(212,175,55,0.04)_0%,transparent_60%)] pointer-events-none"
				/>

				{/* Trig.js CSS-Variable Scroll Observer */}
				<TrigScrollObserver />

				{/* Faint Constellation Stars */}
				<StarCanvas />

				{/* Minimal Floating Culrav-Avishkar Navbar */}
				<CulravNavbar />

				{/* ==============================================================
				    SECTION 1: Monumental Hero (Sanctuary)
				============================================================== */}
				<HeroSection />

				{/* ==============================================================
				    SECTION 2: The Pantheon of Powers — 6-Card Interactive Showcase
				============================================================== */}
				<PantheonPowersSection />

				{/* ==============================================================
				    SECTION 3: Enter the Sanctuary & Closing Chronicle
				============================================================== */}
				<SanctuaryGatewaySection roomId={roomId} />

				{/* Fixed Status & About Controls (Bottom Right) */}
				<div className="fixed right-3 bottom-2.5 z-50 flex items-center gap-x-3">
					<Status />
					<AboutButton />
				</div>
			</div>
		</MotionConfig>
	);
}
