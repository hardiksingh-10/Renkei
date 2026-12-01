/**
 * Live preview component that renders HTML in a lightweight iframe.
 * Features:
 * - Real-time preview updates
 * - Tailwind CSS support
 * - Olympian Obsidian & Gold theme-aware rendering
 * - Pre-installed CDN libraries cached by the browser
 *
 * By Kunal Das & Renkei Team
 */
import { DISABLE_TAILWIND_CDN_WARN, PREVIEW_CDN } from "@/lib/constants";
import { HelpPopover } from "./components/help-popover";

interface LivePreviewProps {
	value: string;
}

const LivePreview = ({ value }: LivePreviewProps) => {
	const srcdoc = `<!DOCTYPE html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${DISABLE_TAILWIND_CDN_WARN}${PREVIEW_CDN}<style>body{background-color:#0B0D12;color:#E6DEC8;margin:0;padding:1rem;font-family:system-ui,-apple-system,sans-serif;}</style></head><body class="min-h-screen bg-[#0B0D12] text-[#E6DEC8]">${value}</body></html>`;

	return (
		<div className="relative size-full bg-[#0B0D12] overflow-hidden border-l border-[#D4AF37]/20">
			<iframe
				className="size-full border-none bg-[#0B0D12]"
				sandbox="allow-scripts allow-same-origin"
				srcDoc={srcdoc}
				title="Live Preview Sanctuary"
			/>
			<div className="absolute right-2 bottom-2 z-10">
				<HelpPopover />
			</div>
		</div>
	);
};

export { LivePreview };
