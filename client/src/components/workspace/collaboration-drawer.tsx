"use client";

import { Copy, Shield, Trash2, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	api,
	type ProjectInvite,
	type ProjectMember,
	type Role,
} from "@/lib/api";

interface CollaborationDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projectId: string;
	currentUserRole: Role;
	members: ProjectMember[];
	invites: ProjectInvite[];
	onlineUsers: Record<string, string>;
	onMembersChanged: () => void;
}

const ROLES: Role[] = ["OWNER", "EDITOR", "EXECUTOR", "VIEWER"];

export function CollaborationDrawer({
	open,
	onOpenChange,
	projectId,
	currentUserRole,
	members,
	invites,
	onlineUsers,
	onMembersChanged,
}: CollaborationDrawerProps) {
	const [identifier, setIdentifier] = useState("");
	const [inviteRole, setInviteRole] = useState<Role>("EDITOR");
	const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const canManage = currentUserRole === "OWNER";
	const onlineNames = new Set(Object.values(onlineUsers));

	const handleInvite = async (e: React.FormEvent) => {
		e.preventDefault();
		setBusy(true);
		try {
			const res = await api.inviteCollaborator(projectId, {
				emailOrUsername: identifier || undefined,
				role: inviteRole,
			});
			const rawName = res.invitedName || identifier.trim();
			const link = rawName
				? `${window.location.origin}/invite/${res.invite.token}?as=${encodeURIComponent(rawName)}`
				: `${window.location.origin}/invite/${res.invite.token}`;
			setLastInviteLink(link);
			setIdentifier("");
			onMembersChanged();
			if (res.directAdded) {
				toast.success(`${rawName || "Collaborator"} added to workspace!`);
			} else {
				await navigator.clipboard.writeText(link).catch(() => {});
				toast.success(
					rawName
						? `Invite link for "${rawName}" created and copied!`
						: "Invite link created and copied to clipboard!",
				);
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to invite");
		} finally {
			setBusy(false);
		}
	};

	const handleRoleChange = async (userId: string, role: Role) => {
		try {
			await api.updateMemberRole(projectId, userId, role);
			onMembersChanged();
			toast.success(`Updated role to ${role}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to update role");
		}
	};

	const handleRemoveMember = async (userId: string) => {
		try {
			await api.removeMember(projectId, userId);
			onMembersChanged();
			toast.success("Member removed");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to remove member",
			);
		}
	};

	const handleRevokeInvite = async (inviteId: string) => {
		try {
			await api.revokeInvite(projectId, inviteId);
			onMembersChanged();
			toast.success("Invite revoked");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to revoke invite",
			);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-lg border-[#D4AF37]/35 bg-[#0B0D12] text-[#F4EFE6] shadow-[0_16px_50px_rgba(0,0,0,0.9)]">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2 font-['Cinzel',serif] text-base font-bold text-[#F0CE68]">
						<Users className="size-5 text-[#D4AF37]" />
						Collaborative Pantheon & Sharing
					</DialogTitle>
					<DialogDescription className="text-[#E6DEC8]/60 text-xs">
						Invite deities and developers to your workspace, copy invite links, and manage permissions.
					</DialogDescription>
				</DialogHeader>

				{/* RBAC Summary */}
				<div className="min-w-0 rounded-xl border border-[#D4AF37]/20 bg-[#121620] p-3 text-[11px] text-[#E6DEC8]">
					<div className="mb-1.5 flex items-center gap-1.5 font-['Cinzel',serif] font-bold text-[#F0CE68]">
						<Shield className="size-3.5 shrink-0 text-[#D4AF37]" />
						Olympian Role Permissions
					</div>
					<div className="grid grid-cols-1 gap-1.5 text-[#E6DEC8]/70 sm:grid-cols-2">
						<span className="min-w-0 break-words">
							<strong className="text-[#F0CE68]">✦ ZEUS (OWNER):</strong> Full control
						</span>
						<span className="min-w-0 break-words">
							<strong className="text-[#F97316]">⚒ FORGE (EDITOR):</strong> Code, Run, Git
						</span>
						<span className="min-w-0 break-words">
							<strong className="text-[#38BDF8]">⚡ EXECUTOR:</strong> View & Run Code
						</span>
						<span className="min-w-0 break-words">
							<strong className="text-[#A78BFA]">👁 ORACLE (VIEWER):</strong> Read-only
						</span>
					</div>
				</div>

				{/* Invite Form */}
				{canManage && (
					<form onSubmit={handleInvite} className="min-w-0 space-y-2 pt-1">
						<div className="text-[11px] font-['Cinzel',serif] font-semibold text-[#F0CE68] uppercase tracking-wider">
							Invite Collaborator or Generate Share Link:
						</div>
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
							<Input
								placeholder="Invitee name, username, or email (e.g. Prakhar)"
								value={identifier}
								onChange={(e) => setIdentifier(e.target.value)}
								className="h-9 min-w-0 flex-1 border-[#D4AF37]/30 bg-[#121620] text-xs text-[#F4EFE6] placeholder:text-[#E6DEC8]/40 focus:border-[#D4AF37]"
							/>
							<div className="flex shrink-0 items-center gap-2">
								<select
									value={inviteRole}
									onChange={(e) => setInviteRole(e.target.value as Role)}
									className="h-9 flex-1 rounded-md border border-[#D4AF37]/30 bg-[#121620] px-2.5 text-xs text-[#F0CE68] outline-none sm:flex-initial"
								>
									<option value="EDITOR">EDITOR</option>
									<option value="EXECUTOR">EXECUTOR</option>
									<option value="VIEWER">VIEWER</option>
								</select>
								<Button
									type="submit"
									size="sm"
									disabled={busy}
									className="h-9 shrink-0 bg-gradient-to-r from-[#D4AF37] to-[#F0CE68] px-3 font-['Cinzel',serif] font-bold text-[#0B0D12] hover:brightness-110 shadow-sm"
								>
									<UserPlus className="mr-1.5 size-3.5 shrink-0" />
									Invite
								</Button>
							</div>
						</div>
						{lastInviteLink && (
							<div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3 py-2 text-xs">
								<span className="min-w-0 flex-1 truncate font-mono text-[#F0CE68]">
									{lastInviteLink}
								</span>
								<Button
									type="button"
									size="sm"
									variant="ghost"
									className="h-7 shrink-0 px-2 text-xs font-mono text-[#F0CE68] hover:bg-[#D4AF37]/25"
									onClick={() => {
										void navigator.clipboard.writeText(lastInviteLink);
										toast.success("Copied invite link to clipboard!");
									}}
								>
									<Copy className="mr-1 size-3" />
									Copy Link
								</Button>
							</div>
						)}
					</form>
				)}

				{/* Members List */}
				<div className="max-h-56 min-w-0 space-y-2 overflow-y-auto pr-1">
					<div className="text-xs font-semibold text-slate-400 uppercase">
						Members ({members.length})
					</div>
					{members.map((m) => {
						const name = m.user?.name || m.userId;
						const isOnline = onlineNames.has(name);
						return (
							<div
								key={m.id}
								className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2"
							>
								<div className="flex min-w-0 flex-1 items-center gap-2.5">
									<div className="relative shrink-0">
										<img
											src={
												m.user?.avatar ||
												`https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${name}`
											}
											alt={name}
											className="size-7 rounded-full bg-slate-800"
										/>
										<span
											className={`absolute right-0 bottom-0 size-2 rounded-full ring-2 ring-slate-950 ${
												isOnline ? "bg-emerald-400" : "bg-slate-600"
											}`}
										/>
									</div>
									<div className="min-w-0 flex-1">
										<div className="truncate text-xs font-medium text-white">
											{name}
										</div>
										<div className="truncate text-[11px] text-slate-400">
											{m.user?.email || m.userId} •{" "}
											{isOnline ? "Online" : "Offline"}
										</div>
									</div>
								</div>

								<div className="flex shrink-0 items-center gap-1.5">
									{canManage && m.role !== "OWNER" ? (
										<>
											<select
												value={m.role}
												onChange={(e) =>
													void handleRoleChange(
														m.userId,
														e.target.value as Role,
													)
												}
												className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[11px] text-white"
											>
												{ROLES.filter((r) => r !== "OWNER").map((r) => (
													<option key={r} value={r}>
														{r}
													</option>
												))}
											</select>
											<Button
												size="icon"
												variant="ghost"
												className="size-6 shrink-0"
												onClick={() => void handleRemoveMember(m.userId)}
											>
												<Trash2 className="size-3.5 text-red-400" />
											</Button>
										</>
									) : (
										<span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
											{m.role}
										</span>
									)}
								</div>
							</div>
						);
					})}

					{canManage && invites.filter((i) => i.status === "pending").length > 0 && (
						<div className="min-w-0 space-y-1.5 pt-2">
							<div className="text-xs font-semibold text-slate-400 uppercase">
								Pending Invites
							</div>
							{invites
								.filter((i) => i.status === "pending")
								.map((inv) => (
									<div
										key={inv.id}
										className="flex min-w-0 items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/40 px-2.5 py-1.5 text-xs"
									>
										<span className="min-w-0 flex-1 truncate font-mono text-slate-300">
											{inv.email || inv.token.slice(0, 10)} ({inv.role})
										</span>
										<div className="flex shrink-0 items-center gap-1">
											<Button
												size="icon"
												variant="ghost"
												className="size-6"
												onClick={() => {
													void navigator.clipboard.writeText(
														`${window.location.origin}/invite/${inv.token}`,
													);
													toast.success("Copied invite link");
												}}
											>
												<Copy className="size-3" />
											</Button>
											<Button
												size="icon"
												variant="ghost"
												className="size-6"
												onClick={() => void handleRevokeInvite(inv.id)}
											>
												<Trash2 className="size-3 text-red-400" />
											</Button>
										</div>
									</div>
								))}
						</div>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
