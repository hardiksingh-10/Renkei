"use client";

import { Play, Radio, Sparkles, Users, Wifi } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import type {
	AwarenessPeerState,
	SyncTransportStatus,
} from "@/lib/collab/yjs-sanctum";

interface AwarenessBarProps {
	peers: AwarenessPeerState[];
	syncStatus: SyncTransportStatus;
	onToggleSimulatedPeer?: (
		name: "Zeus" | "Athena" | "Hermes",
		color: string,
	) => void;
	onSimulateQueuedRuns?: () => void;
}

const DEMO_DEITIES: { name: "Zeus" | "Athena" | "Hermes"; color: string }[] = [
	{ name: "Athena", color: "#38BDF8" },
	{ name: "Zeus", color: "#D4AF37" },
	{ name: "Hermes", color: "#F97316" },
];

export function AwarenessBar({
	peers,
	syncStatus,
	onToggleSimulatedPeer,
	onSimulateQueuedRuns,
}: AwarenessBarProps) {
	const [open, setOpen] = useState(false);

	const activePeerNames = new Set(peers.map((p) => p.name));

	return (
		<div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/20 bg-[#0B0D12]/95 px-3 py-1.5 text-xs">
			{/* Left: Yjs + Hocuspocus Transport Pill + Active Peer Awareness Badges */}
			<div className="flex flex-wrap items-center gap-2 min-w-0">
				<span
					className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap ${
						syncStatus === "hocuspocus-synced"
							? "border-[#34D399]/45 bg-[#34D399]/10 text-[#34D399]"
							: syncStatus === "connecting"
								? "border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#F0CE68]"
								: "border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]"
					}`}
				>
					<Wifi className="size-3 shrink-0" />
					<span>
						{syncStatus === "hocuspocus-synced"
							? "Yjs + Hocuspocus Synced"
							: syncStatus === "connecting"
								? "Connecting Hocuspocus..."
								: "Yjs CRDT • Awareness Live"}
					</span>
				</span>

				<div className="flex flex-wrap items-center gap-1.5 min-w-0">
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
			</div>

			{/* Right: Interactive Evaluation Controls (Live Cursor & Concurrent Queue Demo) */}
			{(onToggleSimulatedPeer || onSimulateQueuedRuns) && (
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger asChild>
						<Button
							size="sm"
							variant="outline"
							className="h-7 shrink-0 gap-1.5 rounded-lg border-[#D4AF37]/40 bg-[#121620] px-2.5 text-[11px] font-semibold text-[#F0CE68] hover:border-[#D4AF37] hover:bg-[#D4AF37]/15 whitespace-nowrap"
						>
							<Users className="size-3.5 text-[#D4AF37] shrink-0" />
							<span>Collab Simulator</span>
						</Button>
					</PopoverTrigger>
					<PopoverContent
						align="end"
						className="w-72 border-[#D4AF37]/45 bg-[#0B0D12]/95 p-3.5 text-[#E6DEC8] shadow-[0_16px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl"
					>
						<div className="space-y-3">
							<div>
								<p className="font-['Cinzel',serif] text-xs font-bold tracking-wider text-[#F0CE68]">
									YJS AWARENESS &amp; QUEUE DEMO
								</p>
								<p className="mt-0.5 text-[11px] text-[#E6DEC8]/65 leading-snug">
									Toggle simulated teammates editing simultaneously via Yjs CRDT or test FIFO queued execution.
								</p>
							</div>

							{onToggleSimulatedPeer && (
								<div className="space-y-1.5">
									<span className="block font-mono text-[10px] uppercase tracking-wider text-[#D4AF37]/80">
										Live Teammate Cursors
									</span>
									<div className="flex flex-wrap gap-1.5">
										{DEMO_DEITIES.map((d) => {
											const isOn = activePeerNames.has(d.name);
											return (
												<Button
													key={d.name}
													size="sm"
													variant="outline"
													onClick={() => onToggleSimulatedPeer(d.name, d.color)}
													className="h-7 gap-1.5 px-2.5 text-[11px]"
													style={{
														borderColor: isOn ? d.color : "rgba(212,175,55,0.25)",
														backgroundColor: isOn ? `${d.color}22` : "#121620",
														color: isOn ? d.color : "#E6DEC8",
													}}
												>
													<Radio className="size-3" />
													<span>{isOn ? `Stop ${d.name}` : d.name}</span>
												</Button>
											);
										})}
									</div>
								</div>
							)}

							{onSimulateQueuedRuns && (
								<div className="border-t border-[#D4AF37]/15 pt-2.5">
									<Button
										size="sm"
										onClick={() => {
											onSimulateQueuedRuns();
											setOpen(false);
										}}
										className="h-8 w-full gap-1.5 rounded-lg border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-xs font-bold text-[#0B0D12] hover:brightness-110"
									>
										<Play className="size-3.5 fill-current" />
										<span>Test Concurrent FIFO Runs (2 Peers)</span>
									</Button>
									<p className="mt-1 flex items-center gap-1 text-[10px] text-[#E6DEC8]/55">
										<Sparkles className="size-3 text-[#D4AF37] shrink-0" />
										<span>Enqueues Athena (#N) then Hermes (#N+1) deterministically.</span>
									</p>
								</div>
							)}
						</div>
					</PopoverContent>
				</Popover>
			)}
		</div>
	);
}

