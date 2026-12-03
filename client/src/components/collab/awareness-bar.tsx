"use client";

import type { AwarenessPeerState } from "@/lib/collab/yjs-sanctum";

interface AwarenessBarProps {
	peers: AwarenessPeerState[];
}

/**
 * Displays live collaborator presence badges while Yjs, y-monaco, and Hocuspocus
 * operate silently in the background without exposing internal sync engine labels.
 */
export function AwarenessBar({ peers }: AwarenessBarProps) {
	if (peers.length === 0) {
		return null;
	}

	return (
		<div className="flex flex-wrap items-center gap-1.5 border-b border-[#D4AF37]/20 bg-[#0B0D12]/95 px-3 py-1.5 text-xs">
			{peers.map((peer) => (
				<div
					key={peer.clientId}
					className="inline-flex items-center gap-1.5 rounded-full border bg-[#121620] px-2.5 py-0.5 text-[11px] whitespace-nowrap"
					style={{
						borderColor: `${peer.color}55`,
					}}
					title={`${peer.name}${peer.isLocal ? " (You)" : ""} • ${peer.status === "typing" ? "Typing" : `Active in ${peer.fileName}`}`}
				>
					<span
						className={`size-2 rounded-full shrink-0 ${peer.status === "typing" ? "animate-ping" : ""}`}
						style={{ backgroundColor: peer.color }}
					/>
					<span
						className="font-semibold text-[#F4EFE6]"
						style={{ color: peer.color }}
					>
						{peer.name}
						{peer.isLocal ? " (You)" : ""}
					</span>
					<span className="text-[10px] font-mono text-[#E6DEC8]/65">
						{peer.status === "typing"
							? "Typing..."
							: `Active in ${peer.fileName}`}
					</span>
				</div>
			))}
		</div>
	);
}
