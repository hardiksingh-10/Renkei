"use client";

import React, { useState } from "react";
import { Copy, Check, Users, Sparkles, ExternalLink, ShieldCheck, UserPlus, Flame } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import Link from "next/link";

interface WebsiteInviteModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function WebsiteInviteModal({ open, onOpenChange }: WebsiteInviteModalProps) {
	const [copied, setCopied] = useState(false);

	const getInviteLink = () => {
		if (typeof window !== "undefined") {
			return `${window.location.origin}/workspace/proj-starter-1`;
		}
		return "http://localhost:3000/workspace/proj-starter-1";
	};

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(getInviteLink());
			setCopied(true);
			toast.success("✦ Sacred Sanctuary invite link copied to clipboard!");
			setTimeout(() => setCopied(false), 2500);
		} catch {
			toast.error("Failed to copy link");
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="w-[calc(100vw-32px)] max-w-lg sm:max-w-xl border border-[#D4AF37]/50 bg-[#0B0D12]/95 p-6 sm:p-7 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.95),0_0_40px_rgba(212,175,55,0.25)] rounded-2xl">
				<DialogHeader className="text-left space-y-2">
					<div className="flex items-center gap-2 text-xs font-mono text-[#D4AF37]">
						<OlympusEmblem size={20} className="shrink-0" />
						<span className="font-['Cinzel',serif] tracking-widest font-bold">OLYMPIAN ALLIANCE</span>
					</div>
					<DialogTitle className="font-['Cinzel',serif] text-xl sm:text-2xl font-bold tracking-wide text-[#F4EFE6]">
						Invite Collaborators
					</DialogTitle>
					<DialogDescription className="text-xs text-[#E6DEC8]/70 leading-relaxed">
						Share real-time coding presence, synchronized terminal execution, and voice huddles across realms.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 pt-2 w-full min-w-0">
					{/* Instant Share Link */}
					<div className="space-y-2 w-full min-w-0">
						<label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase block">
							Instant Sanctuary Share Link
						</label>
						<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full min-w-0">
							<div className="flex-1 min-w-0 rounded-xl border border-[#D4AF37]/35 bg-[#121620] px-3.5 py-2.5 select-all overflow-hidden">
								<span className="truncate block font-mono text-xs text-[#38BDF8]">{getInviteLink()}</span>
							</div>
							<Button
								type="button"
								onClick={handleCopy}
								className="h-10 shrink-0 gap-2 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#D4AF37] px-5 text-xs font-bold text-[#0B0D12] hover:brightness-110 shadow-[0_0_12px_rgba(212,175,55,0.3)] whitespace-nowrap"
							>
								{copied ? <Check className="size-4 shrink-0" /> : <Copy className="size-4 shrink-0" />}
								<span>{copied ? "Copied!" : "Copy Link"}</span>
							</Button>
						</div>
					</div>

					{/* Olympian Roles Grid */}
					<div className="rounded-xl border border-[#D4AF37]/20 bg-[#121620]/70 p-3.5 space-y-2.5 w-full min-w-0">
						<span className="font-mono text-[10px] uppercase tracking-wider text-[#D4AF37] font-semibold block">
							✦ Realm Permissions Supported
						</span>
						<div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
							<div className="rounded-lg border border-[#D4AF37]/25 bg-[#0B0D12]/75 p-2.5 min-w-0">
								<span className="font-bold text-[#F0CE68] block truncate">Zeus / Owner</span>
								<p className="text-[10px] text-[#E6DEC8]/60 mt-0.5 leading-snug">Full control, invite & delete</p>
							</div>
							<div className="rounded-lg border border-[#F97316]/25 bg-[#0B0D12]/75 p-2.5 min-w-0">
								<span className="font-bold text-[#F97316] block truncate">Forge / Editor</span>
								<p className="text-[10px] text-[#E6DEC8]/60 mt-0.5 leading-snug">Live editing & Git push</p>
							</div>
							<div className="rounded-lg border border-[#38BDF8]/25 bg-[#0B0D12]/75 p-2.5 min-w-0">
								<span className="font-bold text-[#38BDF8] block truncate">Executor</span>
								<p className="text-[10px] text-[#E6DEC8]/60 mt-0.5 leading-snug">Terminal run & test</p>
							</div>
							<div className="rounded-lg border border-[#A78BFA]/25 bg-[#0B0D12]/75 p-2.5 min-w-0">
								<span className="font-bold text-[#A78BFA] block truncate">Oracle / Viewer</span>
								<p className="text-[10px] text-[#E6DEC8]/60 mt-0.5 leading-snug">Read-only live cursor view</p>
							</div>
						</div>
					</div>

					{/* Action Buttons - Perfectly Aligned, Fully Contained inside Card */}
					<div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#D4AF37]/20 w-full">
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] px-4 text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37] shrink-0"
						>
							Dismiss
						</Button>
						<Link
							href="/workspace/proj-starter-1"
							onClick={() => onOpenChange(false)}
							className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#D4AF37] px-5 text-xs font-bold text-[#0B0D12] hover:brightness-110 shadow-[0_0_16px_rgba(212,175,55,0.35)] whitespace-nowrap shrink-0"
						>
							<Flame className="size-4 fill-current shrink-0" />
							<span>Enter Sanctuary Now</span>
						</Link>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
