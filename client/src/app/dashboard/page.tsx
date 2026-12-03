"use client";

import {
	Copy,
	FolderGit2,
	LogOut,
	Pencil,
	Plus,
	Settings,
	Sparkles,
	Trash2,
	UserPlus,
	Users,
	Flame,
	ArrowUpRight,
	ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type ProjectRecord } from "@/lib/api";
import { OlympusEmblem } from "@/components/olympus/olympus-emblem";
import StarCanvas from "@/components/star-canvas";

const SUPPORTED_LANGUAGES = [
	{ id: "typescript", label: "TypeScript (Aether)" },
	{ id: "javascript", label: "JavaScript (Apollo)" },
	{ id: "python", label: "Python (Athena)" },
	{ id: "html", label: "HTML / CSS / JS (Hermes)" },
	{ id: "cpp", label: "C++ (Hephaestus Core)" },
	{ id: "c", label: "C (Titan Foundation)" },
	{ id: "java", label: "Java (Olympus Enterprise)" },
	{ id: "go", label: "Go (Mercury Speed)" },
];

export default function DashboardPage() {
	const router = useRouter();
	const { user, loading, logout, demoLogin, updateProfile } = useAuth();
	const [projects, setProjects] = useState<ProjectRecord[]>([]);
	const [fetching, setFetching] = useState(false);
	const [demoLoading, setDemoLoading] = useState(false);

	const handleDemoLogin = async () => {
		setDemoLoading(true);
		try {
			await demoLogin();
			toast.success("Welcome, Demo Developer! Entered Olympus Sanctum.");
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Instant demo login failed",
			);
		} finally {
			setDemoLoading(false);
		}
	};

	// Create Project Modal
	const [createOpen, setCreateOpen] = useState(false);
	const [newName, setNewName] = useState("");
	const [newDesc, setNewDesc] = useState("");
	const [newLang, setNewLang] = useState("typescript");

	// Rename/Configure Project Modal
	const [editTarget, setEditTarget] = useState<ProjectRecord | null>(null);
	const [editName, setEditName] = useState("");
	const [editDesc, setEditDesc] = useState("");
	const [editLang, setEditLang] = useState("typescript");

	// Delete Confirmation
	const [deleteTarget, setDeleteTarget] = useState<ProjectRecord | null>(null);

	// Profile Modal
	const [profileOpen, setProfileOpen] = useState(false);
	const [profileName, setProfileName] = useState("");
	const [profileAvatar, setProfileAvatar] = useState("");
	const [profileFontSize, setProfileFontSize] = useState(14);
	const [profileTabSize, setProfileTabSize] = useState(2);

	// Join Invite Modal
	const [inviteOpen, setInviteOpen] = useState(false);
	const [inviteToken, setInviteToken] = useState("");

	const loadProjects = useCallback(async () => {
		if (!user) return;
		setFetching(true);
		try {
			const res = await api.listProjects();
			setProjects(res.projects);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to load sanctuaries",
			);
		} finally {
			setFetching(false);
		}
	}, [user]);

	useEffect(() => {
		void loadProjects();
	}, [loadProjects]);

	useEffect(() => {
		if (user) {
			setProfileName(user.name);
			setProfileAvatar(user.avatar);
			setProfileFontSize(user.preferences?.fontSize ?? 14);
			setProfileTabSize(user.preferences?.tabSize ?? 2);
		}
	}, [user]);

	const handleCreateProject = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			const res = await api.createProject({
				name: newName,
				description: newDesc,
				defaultLanguage: newLang,
			});
			toast.success(`Sanctuary "${res.project.name}" forged!`);
			setCreateOpen(false);
			setNewName("");
			setNewDesc("");
			await loadProjects();
			router.push(`/workspace/${res.project.id}`);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to forge sanctuary",
			);
		}
	};

	const handleEditProject = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editTarget) return;
		try {
			await api.updateProject(editTarget.id, {
				name: editName,
				description: editDesc,
				defaultLanguage: editLang,
			});
			toast.success("Sanctuary configuration sealed");
			setEditTarget(null);
			await loadProjects();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update sanctuary",
			);
		}
	};

	const handleDuplicate = async (p: ProjectRecord) => {
		try {
			const res = await api.createProject({
				name: `${p.name} (Copy)`,
				description: p.description,
				defaultLanguage: p.defaultLanguage,
			});
			toast.success(`Sanctuary replicated into "${res.project.name}"`);
			await loadProjects();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to replicate sanctuary",
			);
		}
	};

	const handleDelete = async () => {
		if (!deleteTarget) return;
		try {
			await api.deleteProject(deleteTarget.id);
			toast.success(`Dissolved "${deleteTarget.name}"`);
			setDeleteTarget(null);
			await loadProjects();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to dissolve sanctuary",
			);
		}
	};

	const handleSaveProfile = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await updateProfile({
				name: profileName,
				avatar: profileAvatar,
				preferences: {
					fontSize: Number(profileFontSize),
					tabSize: Number(profileTabSize),
				},
			});
			toast.success("Deific identity updated");
			setProfileOpen(false);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update profile",
			);
		}
	};

	const handleAcceptInvite = async (e: React.FormEvent) => {
		e.preventDefault();
		const token = inviteToken.trim().split("/").pop() || inviteToken.trim();
		try {
			const res = await api.acceptInvite(token);
			toast.success(`Admitted to "${res.project.name}"!`);
			setInviteOpen(false);
			setInviteToken("");
			router.push(`/workspace/${res.project.id}`);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Invalid sacred token",
			);
		}
	};

	if (loading) {
		return (
			<div className="flex min-h-screen items-center justify-center bg-[#090B10] text-[#F0CE68] font-mono text-sm">
				<OlympusEmblem size={32} className="animate-spin mr-3" />
				<span>Summoning Olympian Dashboard...</span>
			</div>
		);
	}

	if (!user) {
		return (
			<div className="relative flex min-h-screen flex-col items-center justify-center bg-[#090B10] p-6 text-[#E6DEC8] overflow-hidden selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
				<div
					aria-hidden="true"
					className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
				/>
				<div
					aria-hidden="true"
					className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.06)_0%,transparent_60%)] pointer-events-none"
				/>
				<StarCanvas />

				<div className="relative max-w-md w-full rounded-2xl border border-[#D4AF37]/35 bg-[#121620]/95 p-8 text-center backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.18)]">
					<OlympusEmblem size={44} className="mx-auto mb-3" />
					<p className="font-mono text-[10px] tracking-widest text-[#D4AF37] uppercase mb-1">
						✦ SACRED ALLIANCE
					</p>
					<h1 className="font-['Cinzel',serif] text-2xl font-bold tracking-wide text-[#F4EFE6]">
						Renkei Cloud Dashboard
					</h1>
					<p className="mt-2 text-xs sm:text-sm text-[#E6DEC8]/70 leading-relaxed">
						Sign in or ignite instant demo access to manage your persistent Olympian sanctuaries.
					</p>
					<div className="mt-6 flex flex-col gap-3">
						<Button
							onClick={() => void handleDemoLogin()}
							disabled={demoLoading}
							className="min-h-[44px] w-full rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] font-['Cinzel',serif] text-xs font-bold text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:brightness-110"
						>
							<Sparkles className="mr-2 size-4" />
							{demoLoading ? "Accessing Sanctum..." : "Instant Demo Login"}
						</Button>
						<div className="flex gap-2.5">
							<Link href="/login" className="flex-1">
								<Button variant="outline" className="min-h-[44px] w-full rounded-xl border-[#D4AF37]/30 bg-[#0B0D12]/80 text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]">
									Sign In
								</Button>
							</Link>
							<Link href="/register" className="flex-1">
								<Button variant="outline" className="min-h-[44px] w-full rounded-xl border-[#D4AF37]/30 bg-[#0B0D12]/80 text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]">
									Register
								</Button>
							</Link>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="relative min-h-screen bg-[#090B10] text-[#E6DEC8] overflow-x-clip selection:bg-[#D4AF37]/30 selection:text-[#F0CE68]">
			{/* Ambient Obsidian Radial Depth & Starfield */}
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-20 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,#191E2B_0%,#0F131C_45%,#090B10_100%)] pointer-events-none"
			/>
			<div
				aria-hidden="true"
				className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_35%,rgba(212,175,55,0.04)_0%,transparent_60%)] pointer-events-none"
			/>
			<StarCanvas />

			{/* Top Header - Olympian Obsidian & Gold */}
			<header className="sticky top-0 z-40 border-b border-[#D4AF37]/25 bg-[#090B10]/95 backdrop-blur-xl shadow-[0_4px_24px_rgba(0,0,0,0.7)]">
				<div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 sm:px-6 py-3">
					<div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
						<Link href="/" className="group flex items-center gap-2.5 transition shrink-0">
							<OlympusEmblem size={26} className="shrink-0 transition-transform group-hover:scale-105" />
							<div className="flex items-center gap-2">
								<span className="font-['Cinzel',serif] text-base sm:text-lg font-black tracking-[0.18em] text-[#F0CE68] group-hover:text-[#FFF3B0] transition-colors whitespace-nowrap">
									RENKEI
								</span>
								<span className="hidden sm:inline font-['Cinzel',serif] text-[10px] tracking-widest text-[#D4AF37]/60 whitespace-nowrap">
									✦ OLYMPUS
								</span>
							</div>
						</Link>
						<span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-0.5 text-[10px] font-mono text-[#34D399] whitespace-nowrap">
							<span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
							<span>CLOUD SANCTUM</span>
						</span>
					</div>

					<div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
						<Button
							variant="outline"
							size="sm"
							onClick={() => setInviteOpen(true)}
							className="h-9 rounded-xl border-[#D4AF37]/45 bg-[#D4AF37]/10 px-2.5 sm:px-3 text-xs font-semibold text-[#F0CE68] hover:bg-[#D4AF37]/25 whitespace-nowrap"
						>
							<UserPlus className="mr-1.5 size-3.5 text-[#F0CE68]" />
							<span>Join Sanctum</span>
						</Button>
						<Button
							size="sm"
							onClick={() => setCreateOpen(true)}
							className="h-9 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] px-3 sm:px-4 text-xs font-bold text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.35)] hover:brightness-110 whitespace-nowrap"
						>
							<Plus className="mr-1.5 size-3.5" />
							<span>Forge Sanctuary</span>
						</Button>

						<div className="flex items-center gap-1.5 sm:gap-2 border-l border-[#D4AF37]/20 pl-2 sm:pl-3">
							<button
								type="button"
								onClick={() => setProfileOpen(true)}
								className="flex items-center gap-2 rounded-xl border border-transparent px-2 py-1 text-left transition hover:border-[#D4AF37]/35 hover:bg-[#121620]/80"
								title="Manage Deific Identity"
							>
								<img
									src={user.avatar}
									alt={user.name}
									className="size-8 rounded-full border border-[#D4AF37]/50 bg-[#0B0D12] object-cover"
								/>
								<div className="hidden text-xs sm:block">
									<div className="font-['Cinzel',serif] font-bold text-[#F4EFE6] leading-none">{user.name}</div>
									<div className="font-mono text-[10px] text-[#D4AF37]/70 mt-0.5">@{user.username}</div>
								</div>
								<Settings className="size-3.5 text-[#D4AF37]/60 hidden sm:block" />
							</button>
							<Button
								variant="ghost"
								size="icon"
								onClick={logout}
								title="Depart Sanctum (Logout)"
								aria-label="Logout"
								className="text-[#E6DEC8]/60 hover:text-red-400 hover:bg-transparent"
							>
								<LogOut className="size-4" />
							</Button>
						</div>
					</div>
				</div>
			</header>

			{/* Main Content Area */}
			<main className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
				<div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/15 pb-5">
					<div>
						<p className="font-mono text-xs font-semibold tracking-[0.25em] text-[#D4AF37] uppercase">
							DIVINE ARCHIVES
						</p>
						<h1 className="mt-1 font-['Cinzel',serif] text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
							The Sacred Workspaces
						</h1>
						<p className="mt-1 text-xs sm:text-sm text-[#E6DEC8]/70">
							Open a persistent collaborative project or forge a new Olympian cloud sanctuary.
						</p>
					</div>
					<div className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 font-mono text-xs text-[#F0CE68] shadow-sm whitespace-nowrap">
						✦ {projects.length} SANCTUARY{projects.length === 1 ? "" : "S"} ACTIVE
					</div>
				</div>

				{fetching && projects.length === 0 ? (
					<div className="rounded-2xl border border-[#D4AF37]/20 bg-[#121620]/70 p-12 text-center text-[#E6DEC8]/60 font-mono text-sm">
						<OlympusEmblem size={32} className="animate-spin mx-auto mb-3" />
						Syncing sacred repositories...
					</div>
				) : projects.length === 0 ? (
					<div className="rounded-2xl border border-dashed border-[#D4AF37]/35 bg-[#121620]/60 p-12 text-center">
						<FolderGit2 className="mx-auto mb-3 size-12 text-[#D4AF37]/60" />
						<h2 className="font-['Cinzel',serif] text-xl font-bold text-[#F4EFE6]">
							No Sacred Sanctuaries Yet
						</h2>
						<p className="mt-2 text-xs sm:text-sm text-[#E6DEC8]/70 max-w-md mx-auto leading-relaxed">
							Forge your inaugural Renkei workspace to begin synchronizing code, terminals, and voice with your pantheon.
						</p>
						<Button
							onClick={() => setCreateOpen(true)}
							className="mt-5 min-h-[44px] rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] px-5 text-xs font-bold font-['Cinzel',serif] text-[#0B0D12] shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:brightness-110"
						>
							<Plus className="mr-1.5 size-4" />
							Forge First Sanctuary
						</Button>
					</div>
				) : (
					<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
						{projects.map((project) => {
							const isOwner = project.role === "OWNER";
							return (
								<div
									key={project.id}
									className="group flex flex-col justify-between rounded-2xl border border-[#D4AF37]/25 bg-[#121620]/95 p-5 sm:p-6 shadow-[0_15px_40px_rgba(0,0,0,0.7),0_0_20px_rgba(212,175,55,0.1)] transition-all duration-300 hover:border-[#D4AF37]/65 hover:shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_30px_rgba(212,175,55,0.22)] min-w-0"
								>
									<div>
										<div className="flex items-start justify-between gap-2">
											<h2 className="font-['Cinzel',serif] text-base sm:text-lg font-bold text-[#F4EFE6] group-hover:text-[#F0CE68] transition-colors truncate">
												{project.name}
											</h2>
											<span className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-mono font-bold text-[#F0CE68] shrink-0">
												{project.role || "OWNER"}
											</span>
										</div>

										<p className="mt-2 line-clamp-2 text-xs text-[#E6DEC8]/70 leading-relaxed min-h-[32px]">
											{project.description || "Olympian persistent cloud workspace."}
										</p>

										<div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-mono">
											<span className="rounded-md border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-2 py-0.5 text-[#38BDF8]">
												{project.defaultLanguage}
											</span>
											<span className="flex items-center gap-1 rounded-md border border-[#D4AF37]/20 bg-[#0B0D12] px-2 py-0.5 text-[#E6DEC8]/80">
												<Users className="size-3 text-[#D4AF37]" />
												{project.memberCount ?? 1}
											</span>
											<span className="rounded-md border border-[#D4AF37]/20 bg-[#0B0D12] px-2 py-0.5 text-[#E6DEC8]/80">
												{project.fileCount ?? 0} files
											</span>
										</div>
									</div>

									{/* Bottom Action Row - Perfectly Aligned, No Overflow */}
									<div className="mt-5 flex items-center justify-between gap-2 border-t border-[#D4AF37]/15 pt-3.5 w-full min-w-0">
										<Link href={`/workspace/${project.id}`} className="flex-1 min-w-0">
											<Button
												size="sm"
												className="h-9 w-full rounded-xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#D4AF37]/25 to-[#F0CE68]/20 font-['Cinzel',serif] text-xs font-bold text-[#F0CE68] hover:bg-[#D4AF37]/35 shadow-sm truncate flex items-center justify-center gap-1.5"
											>
												<Flame className="size-3.5 fill-current shrink-0" />
												<span className="truncate">Open Sanctum</span>
											</Button>
										</Link>

										<div className="flex items-center gap-1 shrink-0">
											{isOwner && (
												<Button
													size="icon"
													variant="outline"
													title="Invite Collaborators & Copy Share Link"
													onClick={async () => {
														try {
															const res = await api.inviteCollaborator(project.id, { role: "EDITOR" });
															const link = `${window.location.origin}/invite/${res.invite.token}`;
															await navigator.clipboard.writeText(link).catch(() => {});
															toast.success("Editor invite link copied to clipboard!");
														} catch {
															toast.error("Failed to generate invite link");
														}
													}}
													className="size-9 rounded-xl border border-[#D4AF37]/35 bg-[#0B0D12] text-[#F0CE68] hover:bg-[#D4AF37]/20"
												>
													<UserPlus className="size-3.5 text-[#F0CE68]" />
												</Button>
											)}

											{isOwner && (
												<Button
													size="icon"
													variant="outline"
													title="Configure Sanctuary"
													onClick={() => {
														setEditTarget(project);
														setEditName(project.name);
														setEditDesc(project.description);
														setEditLang(project.defaultLanguage);
													}}
													className="size-9 rounded-xl border border-[#D4AF37]/25 bg-[#0B0D12] text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]"
												>
													<Pencil className="size-3.5" />
												</Button>
											)}

											<Button
												size="icon"
												variant="outline"
												title="Duplicate Sanctuary"
												onClick={() => void handleDuplicate(project)}
												className="size-9 rounded-xl border border-[#D4AF37]/25 bg-[#0B0D12] text-[#E6DEC8] hover:text-[#F0CE68] hover:border-[#D4AF37]"
											>
												<Copy className="size-3.5" />
											</Button>

											{isOwner && (
												<Button
													size="icon"
													variant="outline"
													title="Dissolve Sanctuary"
													onClick={() => setDeleteTarget(project)}
													className="size-9 rounded-xl border border-red-500/25 bg-[#0B0D12] text-red-400 hover:bg-red-950/40 hover:border-red-500/50"
												>
													<Trash2 className="size-3.5" />
												</Button>
											)}
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</main>

			{/* =========================================================
			    MODALS & DIALOGS (Styled in Full Olympian Obsidian & Gold)
			========================================================= */}

			{/* Create Project Modal */}
			<Dialog open={createOpen} onOpenChange={setCreateOpen}>
				<DialogContent className="max-w-md w-[calc(100vw-32px)] sm:w-full border border-[#D4AF37]/45 bg-[#0B0D12]/95 p-6 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.2)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
							Forge New Sanctuary
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Establish a persistent multi-file cloud environment with live collaboration.
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleCreateProject} className="space-y-4 pt-2">
						<div className="space-y-1.5">
							<Label htmlFor="create-name" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Sanctuary Name
							</Label>
							<Input
								id="create-name"
								placeholder="e.g. Hephaestus Engine"
								value={newName}
								onChange={(e) => setNewName(e.target.value)}
								required
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="create-desc" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Sacred Purpose / Description
							</Label>
							<Input
								id="create-desc"
								placeholder="e.g. Distributed consensus simulation in C++"
								value={newDesc}
								onChange={(e) => setNewDesc(e.target.value)}
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="create-lang" className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Primary Elemental Language
							</Label>
							<select
								id="create-lang"
								value={newLang}
								onChange={(e) => setNewLang(e.target.value)}
								className="h-10 w-full rounded-xl border border-[#D4AF37]/35 bg-[#121620] px-3 font-mono text-xs text-[#F4EFE6] focus:border-[#D4AF37] focus:outline-none"
							>
								{SUPPORTED_LANGUAGES.map((l) => (
									<option key={l.id} value={l.id} className="bg-[#121620] text-[#F4EFE6]">
										{l.label}
									</option>
								))}
							</select>
						</div>

						<DialogFooter className="pt-3 gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => setCreateOpen(false)}
								className="h-10 rounded-xl border border-[#D4AF37]/30 bg-[#121620] text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68]"
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="h-10 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-xs font-bold font-['Cinzel',serif] text-[#0B0D12] hover:brightness-110 shadow-[0_0_15px_rgba(212,175,55,0.35)]"
							>
								Forge Sanctuary
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Edit Project Modal */}
			<Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
				<DialogContent className="max-w-md w-[calc(100vw-32px)] sm:w-full border border-[#D4AF37]/45 bg-[#0B0D12]/95 p-6 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.2)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
							Configure Sanctuary
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Update parameters and primary language settings.
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleEditProject} className="space-y-4 pt-2">
						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Sanctuary Title
							</Label>
							<Input
								value={editName}
								onChange={(e) => setEditName(e.target.value)}
								required
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Description
							</Label>
							<Input
								value={editDesc}
								onChange={(e) => setEditDesc(e.target.value)}
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Primary Language
							</Label>
							<select
								value={editLang}
								onChange={(e) => setEditLang(e.target.value)}
								className="h-10 w-full rounded-xl border border-[#D4AF37]/35 bg-[#121620] px-3 font-mono text-xs text-[#F4EFE6] focus:border-[#D4AF37] focus:outline-none"
							>
								{SUPPORTED_LANGUAGES.map((l) => (
									<option key={l.id} value={l.id} className="bg-[#121620] text-[#F4EFE6]">
										{l.label}
									</option>
								))}
							</select>
						</div>

						<DialogFooter className="pt-3 gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => setEditTarget(null)}
								className="h-10 rounded-xl border border-[#D4AF37]/30 bg-[#121620] text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68]"
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="h-10 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-xs font-bold font-['Cinzel',serif] text-[#0B0D12] hover:brightness-110 shadow-[0_0_15px_rgba(212,175,55,0.35)]"
							>
								Save Changes
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Join Invite Modal */}
			<Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
				<DialogContent className="max-w-md w-[calc(100vw-32px)] sm:w-full border border-[#D4AF37]/45 bg-[#0B0D12]/95 p-6 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.2)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
							Join Sanctuary Alliance
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Enter a shared invite token or invite URL to access a collaborator&apos;s workspace.
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleAcceptInvite} className="space-y-4 pt-2">
						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Invite Token or Link
							</Label>
							<Input
								placeholder="e.g. c0957559ebb21a0558c217a2 or paste invite link"
								value={inviteToken}
								onChange={(e) => setInviteToken(e.target.value)}
								required
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] font-mono text-xs text-[#38BDF8] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<DialogFooter className="pt-3 gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => setInviteOpen(false)}
								className="h-10 rounded-xl border border-[#D4AF37]/30 bg-[#121620] text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68]"
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="h-10 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-xs font-bold font-['Cinzel',serif] text-[#0B0D12] hover:brightness-110 shadow-[0_0_15px_rgba(212,175,55,0.35)]"
							>
								Enter Sanctuary
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Profile Settings Modal */}
			<Dialog open={profileOpen} onOpenChange={setProfileOpen}>
				<DialogContent className="max-w-md w-[calc(100vw-32px)] sm:w-full border border-[#D4AF37]/45 bg-[#0B0D12]/95 p-6 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(212,175,55,0.2)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-[#F4EFE6]">
							Olympian Identity & Preferences
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70">
							Customize your deific moniker and editor parameters.
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Display Moniker
							</Label>
							<Input
								value={profileName}
								onChange={(e) => setProfileName(e.target.value)}
								required
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="space-y-1.5">
							<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
								Avatar URL
							</Label>
							<Input
								value={profileAvatar}
								onChange={(e) => setProfileAvatar(e.target.value)}
								className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
							/>
						</div>

						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
									Font Size
								</Label>
								<Input
									type="number"
									min={10}
									max={24}
									value={profileFontSize}
									onChange={(e) => setProfileFontSize(Number(e.target.value))}
									className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
								/>
							</div>
							<div className="space-y-1.5">
								<Label className="font-mono text-[11px] font-semibold tracking-wider text-[#F0CE68] uppercase">
									Tab Spacing
								</Label>
								<Input
									type="number"
									min={2}
									max={8}
									value={profileTabSize}
									onChange={(e) => setProfileTabSize(Number(e.target.value))}
									className="h-10 rounded-xl border border-[#D4AF37]/35 bg-[#121620] text-sm text-[#F4EFE6] focus-visible:border-[#D4AF37]"
								/>
							</div>
						</div>

						<DialogFooter className="pt-3 gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => setProfileOpen(false)}
								className="h-10 rounded-xl border border-[#D4AF37]/30 bg-[#121620] text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68]"
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="h-10 rounded-xl border border-[#D4AF37] bg-gradient-to-r from-[#D4AF37] via-[#F0CE68] to-[#F97316] text-xs font-bold font-['Cinzel',serif] text-[#0B0D12] hover:brightness-110 shadow-[0_0_15px_rgba(212,175,55,0.35)]"
							>
								Seal Preferences
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Delete Confirmation Modal */}
			<Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
				<DialogContent className="max-w-md w-[calc(100vw-32px)] sm:w-full border border-red-500/40 bg-[#0B0D12]/95 p-6 backdrop-blur-2xl text-[#E6DEC8] shadow-[0_20px_60px_rgba(0,0,0,0.9)] rounded-2xl">
					<DialogHeader>
						<DialogTitle className="font-['Cinzel',serif] text-xl font-bold tracking-wide text-red-400">
							Dissolve Sacred Sanctuary?
						</DialogTitle>
						<DialogDescription className="text-xs text-[#E6DEC8]/70 leading-relaxed">
							Are you certain you wish to dissolve <strong className="text-[#F4EFE6] font-mono">{deleteTarget?.name}</strong>? All persistent files, commit chronicles, and active branches will be permanently erased.
						</DialogDescription>
					</DialogHeader>

					<DialogFooter className="pt-4 gap-2">
						<Button
							type="button"
							variant="outline"
							onClick={() => setDeleteTarget(null)}
							className="h-10 rounded-xl border border-[#D4AF37]/30 bg-[#121620] text-xs font-semibold text-[#E6DEC8] hover:text-[#F0CE68]"
						>
							Preserve Sanctuary
						</Button>
						<Button
							type="button"
							onClick={handleDelete}
							className="h-10 rounded-xl border border-red-500 bg-red-600/90 hover:bg-red-600 text-xs font-bold text-white shadow-[0_0_15px_rgba(239,68,68,0.4)]"
						>
							Dissolve Forever
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
