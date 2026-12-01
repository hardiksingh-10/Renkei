/**
 * GSAP + ScrollTrigger Bridge for Renkei.
 * Dynamically loads GSAP + ScrollTrigger in the browser if not present,
 * provides unified gsap.context() lifecycle with cleanup,
 * and graceful fallback so above-the-fold content is never stuck at opacity: 0.
 */

declare global {
	interface Window {
		gsap?: any;
		ScrollTrigger?: any;
	}
}

let gsapPromise: Promise<{ gsap: any; ScrollTrigger: any } | null> | null =
	null;

export async function loadGsap(): Promise<{
	gsap: any;
	ScrollTrigger: any;
} | null> {
	if (typeof window === "undefined") return null;

	if (window.gsap && window.ScrollTrigger) {
		return { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger };
	}

	if (gsapPromise) return gsapPromise;

	gsapPromise = new Promise((resolve) => {
		// Check prefers-reduced-motion
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			resolve(null);
			return;
		}

		const loadScript = (src: string): Promise<boolean> =>
			new Promise((res) => {
				const script = document.createElement("script");
				script.src = src;
				script.async = true;
				script.onload = () => res(true);
				script.onerror = () => res(false);
				document.head.appendChild(script);
			});

		Promise.all([
			loadScript(
				"https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
			),
			loadScript(
				"https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js",
			),
		])
			.then(([gOk, stOk]) => {
				if (gOk && stOk && window.gsap && window.ScrollTrigger) {
					window.gsap.registerPlugin(window.ScrollTrigger);
					resolve({ gsap: window.gsap, ScrollTrigger: window.ScrollTrigger });
				} else {
					resolve(null);
				}
			})
			.catch(() => resolve(null));
	});

	return gsapPromise;
}

/**
 * Runs the Initial Load Hero Sequence using GSAP if available,
 * or immediate settle if reduced motion / GSAP unavailable.
 */
export function runHeroSequence(
	scopeEl: HTMLElement,
	selectors: {
		eyebrow?: string;
		title?: string;
		subtitle?: string;
		description?: string;
		actions?: string;
		scrollPrompt?: string;
	},
): () => void {
	let isCleanedUp = false;
	let ctx: any = null;

	void loadGsap().then((instances) => {
		if (isCleanedUp || !instances || !scopeEl) return;
		const { gsap } = instances;

		ctx = gsap.context(() => {
			const tl = gsap.timeline({
				defaults: { ease: "power3.out", duration: 0.9 },
			});

			if (selectors.eyebrow) {
				tl.from(selectors.eyebrow, {
					opacity: 0,
					y: -16,
					scale: 0.95,
					duration: 0.6,
				});
			}

			if (selectors.title) {
				tl.from(
					selectors.title,
					{
						opacity: 0,
						y: 28,
						scale: 0.96,
						duration: 1.1,
						ease: "power4.out",
					},
					"-=0.3",
				);
			}

			if (selectors.subtitle) {
				tl.from(
					selectors.subtitle,
					{
						opacity: 0,
						y: 18,
						duration: 0.7,
					},
					"-=0.5",
				);
			}

			if (selectors.description) {
				tl.from(
					selectors.description,
					{
						opacity: 0,
						y: 16,
						duration: 0.7,
					},
					"-=0.4",
				);
			}

			if (selectors.actions) {
				tl.from(
					selectors.actions,
					{
						opacity: 0,
						y: 20,
						duration: 0.6,
						stagger: 0.1,
					},
					"-=0.3",
				);
			}

			if (selectors.scrollPrompt) {
				tl.from(
					selectors.scrollPrompt,
					{
						opacity: 0,
						y: 12,
						duration: 0.6,
					},
					"-=0.2",
				);
			}
		}, scopeEl);
	});

	return () => {
		isCleanedUp = true;
		if (ctx && typeof ctx.revert === "function") {
			ctx.revert();
		}
	};
}

/**
 * Scrollytelling word-by-word reveal / scrub on a target heading.
 */
export function runScrollScrubHeading(
	targetEl: HTMLElement,
	triggerEl: HTMLElement,
): () => void {
	let isCleanedUp = false;
	let ctx: any = null;

	void loadGsap().then((instances) => {
		if (isCleanedUp || !instances || !targetEl || !triggerEl) return;
		const { gsap, ScrollTrigger } = instances;

		ctx = gsap.context(() => {
			gsap.fromTo(
				targetEl,
				{
					opacity: 0.25,
					y: 24,
					letterSpacing: "0.08em",
				},
				{
					opacity: 1,
					y: 0,
					letterSpacing: "0.02em",
					ease: "power2.out",
					scrollTrigger: {
						trigger: triggerEl,
						start: "top 85%",
						end: "top 45%",
						scrub: 0.8,
					},
				},
			);
		});
	});

	return () => {
		isCleanedUp = true;
		if (ctx && typeof ctx.revert === "function") {
			ctx.revert();
		}
	};
}
