"use client";

import { useEffect } from "react";

/**
 * Trig.js-compatible scroll observer.
 * Updates CSS custom properties on document.documentElement:
 * - --trig-scroll: 0 to 1 overall document scroll progress
 * - --trig-hero: 0 to 1 progress of hero section
 * - --trig-powers: 0 to 1 progress of powers section
 * - --trig-sanctuary: 0 to 1 progress of sanctuary section
 * - --trig-star-offset-y: parallax Y offset in px
 * Runs on requestAnimationFrame with zero layout thrashing.
 */
export function TrigScrollObserver() {
	useEffect(() => {
		// Respect prefers-reduced-motion
		const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		if (mediaQuery.matches) return;

		let ticking = false;

		const updateTrigVariables = () => {
			const scrollY = window.scrollY || window.pageYOffset;
			const docHeight =
				document.documentElement.scrollHeight - window.innerHeight;
			const scrollProgress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;

			const root = document.documentElement;
			root.style.setProperty("--trig-scroll", scrollProgress.toFixed(4));
			root.style.setProperty("--scroll-progress", `${(scrollProgress * 100).toFixed(1)}%`);
			root.style.setProperty("--trig-star-offset-y", `${-(scrollY * 0.15).toFixed(1)}px`);

			// Section-specific progress
			const heroEl = document.getElementById("sanctuary");
			const powersEl = document.getElementById("powers");
			const sanctuaryEl = document.getElementById("enter-realm");

			const getSectionProgress = (el: HTMLElement | null) => {
				if (!el) return 0;
				const rect = el.getBoundingClientRect();
				const vh = window.innerHeight;
				// 0 when section enters from bottom, 1 when it leaves top
				const progress = (vh - rect.top) / (vh + rect.height);
				return Math.min(1, Math.max(0, progress));
			};

			if (heroEl) {
				root.style.setProperty(
					"--trig-hero",
					getSectionProgress(heroEl).toFixed(3),
				);
			}
			if (powersEl) {
				root.style.setProperty(
					"--trig-powers",
					getSectionProgress(powersEl).toFixed(3),
				);
			}
			if (sanctuaryEl) {
				root.style.setProperty(
					"--trig-sanctuary",
					getSectionProgress(sanctuaryEl).toFixed(3),
				);
			}

			ticking = false;
		};

		const onScroll = () => {
			if (!ticking) {
				requestAnimationFrame(updateTrigVariables);
				ticking = true;
			}
		};

		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll, { passive: true });
		updateTrigVariables();

		return () => {
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, []);

	return null;
}
