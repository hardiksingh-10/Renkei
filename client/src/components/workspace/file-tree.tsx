"use client";

import {
	ChevronDown,
	ChevronRight,
	FileCode2,
	FilePlus,
	Folder,
	FolderOpen,
	FolderPlus,
	Pencil,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { api, type FileNode } from "@/lib/api";
import { cn } from "@/lib/utils";

interface FileTreeProps {
	projectId: string;
	files: FileNode[];
	activeFileId: string | null;
	canEdit: boolean;
	onSelectFile: (file: FileNode) => void;
	onFilesChanged: (files: FileNode[], broadcast?: boolean) => void;
}

export function FileTree({
	projectId,
	files,
	activeFileId,
	canEdit,
	onSelectFile,
	onFilesChanged,
}: FileTreeProps) {
	const [expanded, setExpanded] = useState<Record<string, boolean>>({});
	const [draggedId, setDraggedId] = useState<string | null>(null);

	const [createModal, setCreateModal] = useState<{
		type: "file" | "folder";
		parentId: string | null;
	} | null>(null);
	const [createName, setCreateName] = useState("");

	const [renameTarget, setRenameTarget] = useState<FileNode | null>(null);
	const [renameValue, setRenameValue] = useState("");

	const [deleteTarget, setDeleteTarget] = useState<FileNode | null>(null);

	const toggleFolder = (id: string) => {
		setExpanded((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
	};

	const handleCreate = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!createModal) return;
		try {
			const res = await api.createFile(projectId, {
				name: createName,
				type: createModal.type,
				parentId: createModal.parentId,
			});
			const updated = [...files, res.file];
			onFilesChanged(updated, true);
			if (res.file.type === "file") {
				onSelectFile(res.file);
			} else if (createModal.parentId) {
				setExpanded((prev) => ({
					...prev,
					[createModal.parentId as string]: true,
				}));
			}
			setCreateModal(null);
			setCreateName("");
			toast.success(`Created ${res.file.name}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to create");
		}
	};

	const handleRename = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!renameTarget) return;
		try {
			const res = await api.renameFile(
				projectId,
				renameTarget.id,
				renameValue,
			);
			onFilesChanged(res.files, true);
			setRenameTarget(null);
			toast.success("Renamed successfully");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to rename");
		}
	};

	const handleDelete = async () => {
		if (!deleteTarget) return;
		try {
			const res = await api.deleteFile(projectId, deleteTarget.id);
			onFilesChanged(res.files, true);
			setDeleteTarget(null);
			toast.success(`Deleted ${deleteTarget.name}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to delete");
		}
	};

	const handleDrop = async (targetParentId: string | null) => {
		if (!draggedId || !canEdit || draggedId === targetParentId) {
			setDraggedId(null);
			return;
		}
		try {
			const res = await api.moveFile(projectId, draggedId, targetParentId);
			onFilesChanged(res.files, true);
			toast.success("Moved item");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to move");
		} finally {
			setDraggedId(null);
		}
	};

	const renderNodes = (parentId: string | null, depth = 0) => {
		const children = files
			.filter((f) => f.parentId === parentId)
			.sort((a, b) => {
				if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
				return a.name.localeCompare(b.name);
			});

		return children.map((node) => {
			const isFolder = node.type === "folder";
			const isOpen = expanded[node.id] ?? true;
			const isActive = node.id === activeFileId;

			return (
				<div key={node.id}>
					<div
						draggable={canEdit}
						onDragStart={() => setDraggedId(node.id)}
						onDragOver={(e) => {
							if (isFolder && canEdit) e.preventDefault();
						}}
						onDrop={(e) => {
							if (isFolder && canEdit) {
								e.preventDefault();
								void handleDrop(node.id);
							}
						}}
						onClick={() => {
							if (isFolder) {
								toggleFolder(node.id);
							} else {
								onSelectFile(node);
							}
						}}
						style={{ paddingLeft: `${depth * 14 + 8}px` }}
						className={cn(
							"group flex cursor-pointer items-center justify-between rounded-md py-1 pr-1.5 text-xs transition",
							isActive
								? "bg-[#D4AF37]/15 text-[#F0CE68] border-l-2 border-[#D4AF37] font-semibold"
								: "text-[#E6DEC8]/70 hover:bg-[#191E2B] hover:text-[#F4EFE6]",
						)}
					>
						<div className="flex min-w-0 items-center gap-1.5">
							{isFolder ? (
								<>
									{isOpen ? (
										<ChevronDown className="size-3.5 shrink-0 text-slate-400" />
									) : (
										<ChevronRight className="size-3.5 shrink-0 text-slate-400" />
									)}
									{isOpen ? (
										<FolderOpen className="size-3.5 shrink-0 text-cyan-400" />
									) : (
										<Folder className="size-3.5 shrink-0 text-cyan-400" />
									)}
								</>
							) : (
								<FileCode2 className="ml-4 size-3.5 shrink-0 text-violet-300" />
							)}
							<span className="truncate">{node.name}</span>
						</div>

						{canEdit && (
							<div
								className="hidden items-center gap-0.5 group-hover:flex"
								onClick={(e) => e.stopPropagation()}
							>
								{isFolder && (
									<>
										<button
											type="button"
											title="New file inside"
											onClick={() => {
												setCreateModal({ type: "file", parentId: node.id });
												setCreateName("");
											}}
											className="rounded p-0.5 hover:bg-slate-700"
										>
											<FilePlus className="size-3 text-slate-300" />
										</button>
										<button
											type="button"
											title="New folder inside"
											onClick={() => {
												setCreateModal({ type: "folder", parentId: node.id });
												setCreateName("");
											}}
											className="rounded p-0.5 hover:bg-slate-700"
										>
											<FolderPlus className="size-3 text-slate-300" />
										</button>
									</>
								)}
								<button
									type="button"
									title="Rename"
									onClick={() => {
										setRenameTarget(node);
										setRenameValue(node.name);
									}}
									className="rounded p-0.5 hover:bg-slate-700"
								>
									<Pencil className="size-3 text-slate-300" />
								</button>
								<button
									type="button"
									title="Delete"
									onClick={() => setDeleteTarget(node)}
									className="rounded p-0.5 hover:bg-slate-700"
								>
									<Trash2 className="size-3 text-red-400" />
								</button>
							</div>
						)}
					</div>

					{isFolder && isOpen && renderNodes(node.id, depth + 1)}
				</div>
			);
		});
	};

	return (
		<div className="flex h-full flex-col bg-[#121620]">
			<div className="flex items-center justify-between border-b border-[#D4AF37]/20 bg-[#121620] px-3 py-2">
				<span className="font-['Cinzel',serif] text-[11px] font-bold tracking-wider text-[#F0CE68] uppercase">
					Explorer Sanctuary ✦
				</span>
				{canEdit && (
					<div className="flex items-center gap-1">
						<Button
							size="icon"
							variant="ghost"
							className="size-6 text-[#E6DEC8]/60 hover:text-[#F0CE68]"
							title="New File"
							onClick={() => {
								setCreateModal({ type: "file", parentId: null });
								setCreateName("");
							}}
						>
							<FilePlus className="size-3.5" />
						</Button>
						<Button
							size="icon"
							variant="ghost"
							className="size-6"
							title="New Folder"
							onClick={() => {
								setCreateModal({ type: "folder", parentId: null });
								setCreateName("");
							}}
						>
							<FolderPlus className="size-3.5" />
						</Button>
					</div>
				)}
			</div>

			<div
				className="flex-1 overflow-y-auto p-1.5"
				onDragOver={(e) => {
					if (canEdit) e.preventDefault();
				}}
				onDrop={(e) => {
					if (canEdit && e.target === e.currentTarget) {
						void handleDrop(null);
					}
				}}
			>
				{renderNodes(null)}
			</div>

			{/* Create Dialog */}
			<Dialog
				open={Boolean(createModal)}
				onOpenChange={(open) => !open && setCreateModal(null)}
			>
				<DialogContent className="border-cyan-400/25 bg-slate-950 text-slate-100">
					<DialogHeader>
						<DialogTitle>
							New {createModal?.type === "folder" ? "Folder" : "File"}
						</DialogTitle>
					</DialogHeader>
					<form onSubmit={handleCreate} className="space-y-4">
						<Input
							autoFocus
							placeholder={
								createModal?.type === "folder" ? "components" : "app.ts"
							}
							value={createName}
							onChange={(e) => setCreateName(e.target.value)}
							required
							className="border-slate-700 bg-slate-900"
						/>
						<DialogFooter>
							<Button
								type="button"
								variant="ghost"
								onClick={() => setCreateModal(null)}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="bg-cyan-400 font-semibold text-slate-950"
							>
								Create
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Rename Dialog */}
			<Dialog
				open={Boolean(renameTarget)}
				onOpenChange={(open) => !open && setRenameTarget(null)}
			>
				<DialogContent className="border-cyan-400/25 bg-slate-950 text-slate-100">
					<DialogHeader>
						<DialogTitle>Rename {renameTarget?.name}</DialogTitle>
					</DialogHeader>
					<form onSubmit={handleRename} className="space-y-4">
						<Input
							autoFocus
							value={renameValue}
							onChange={(e) => setRenameValue(e.target.value)}
							required
							className="border-slate-700 bg-slate-900"
						/>
						<DialogFooter>
							<Button
								type="button"
								variant="ghost"
								onClick={() => setRenameTarget(null)}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								className="bg-cyan-400 font-semibold text-slate-950"
							>
								Rename
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Delete Dialog */}
			<Dialog
				open={Boolean(deleteTarget)}
				onOpenChange={(open) => !open && setDeleteTarget(null)}
			>
				<DialogContent className="border-red-500/30 bg-slate-950 text-slate-100">
					<DialogHeader>
						<DialogTitle className="text-red-400">
							Delete {deleteTarget?.name}
						</DialogTitle>
						<DialogDescription className="text-slate-400">
							{deleteTarget?.type === "folder"
								? "This will permanently delete the folder and all files inside it."
								: "This will permanently delete this file."}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="ghost" onClick={() => setDeleteTarget(null)}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={() => void handleDelete()}>
							Delete
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
