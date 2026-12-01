/**
 * Welcome message component displayed in shared terminal.
 * Features:
 * - App logo and branding
 * - Usage instructions
 * - Terminal formatting
 *
 * By Kunal Das
 */

import { OlympusEmblem } from "@/components/olympus/olympus-emblem";

const WelcomeMsg = () => (
  <div className="mb-4 space-y-2 border-b border-[#D4AF37]/25 pb-3">
    <div className="flex items-center gap-2">
      <OlympusEmblem size={18} />
      <span className="font-['Cinzel',serif] text-xs font-bold tracking-wider text-[#F0CE68]">
        RENKEI — THE UNITY OF OLYMPUS
      </span>
      <span className="text-[10px] text-[#D4AF37]/60">•</span>
      <span className="font-mono text-[10px] text-[#38BDF8]">
        SHARED OLYMPIAN TERMINAL
      </span>
    </div>
    <div className="text-[#D4AF37]/60 font-mono text-xs">
      ◆◆◆◆✦------------------------------------------------✦◆◆◆◆
    </div>
    <div className="text-xs text-[#E6DEC8]/80 leading-relaxed font-mono">
      ✦ Shared Olympian Terminal active. All participants in this sanctum execute code and view output concurrently.
      {"\n"}
      ✦ Click <span className="text-[#F0CE68] font-bold">IGNITE</span> above to trigger code execution.
      {"\n"}
      ✦ Switch programming languages using the selector in the bottom status bar.
    </div>
  </div>
);

export { WelcomeMsg };
