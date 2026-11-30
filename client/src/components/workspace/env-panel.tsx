"use client";

import { Lock, Plus, Save, ServerCog, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type ProjectEnv } from "@/lib/api";

interface EnvPanelProps {
	projectId: string;
	env: ProjectEnv;
	canManageEnv: boolean;
	onEnvUpdated: (env: ProjectEnv) => void;
}

export function EnvPanel({
	projectId,
	env,
	canManageEnv,
	onEnvUpdated,
}: EnvPanelProps) {
	const [draft, setDraft] = useState<ProjectEnv>(env);
	const [newKey, setNewKey] = useState("");
	const [newVal, setNewVal] = useState("");
	const [newSecret, setNewSecret] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleSave = async () => {
		setSaving(true);
		try {
			const res = await api.updateEnv(projectId, draft);
			onEnvUpdated(res.env);
			toast.success("Shared environment saved & synced");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to save env");
		} finally {
			setSaving(false);
		}
	};

	const addVar = () => {
		if (!newKey.trim()) return;
		setDraft((prev) => ({
			...prev,
			variables: [
				...prev.variables,
				{
					id: `env-${Date.now()}`,
					key: newKey.trim(),
					value: newVal,
					isSecret: newSecret,
				},
			],
		}));
		setNewKey("");
		setNewVal("");
		setNewSecret(false);
	};

	return (
		<div className="flex h-full flex-col overflow-y-auto p-3 text-xs text-slate-200">
			<div className="mb-3 flex items-center justify-between">
				<span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
					<ServerCog className="size-3.5 text-cyan-400" />
					Shared Environment
				</span>
				{canManageEnv && (
					<Button
						size="sm"
						disabled={saving}
						onClick={() => void handleSave()}
						className="h-6 bg-cyan-400 px-2 text-[11px] font-semibold text-slate-950"
					>
						<Save className="mr-1 size-3" />
						Save
					</Button>
				)}
			</div>

			{/* Runtimes */}
			<div className="mb-4">
				<div className="mb-1.5 text-[11px] font-semibold text-slate-400">
					Runtime Versions
				</div>
				<div className="grid grid-cols-2 gap-1.5">
					{Object.entries(draft.runtimeVersions).map(([rt, ver]) => (
						<div
							key={rt}
							className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/60 px-2 py-1"
						>
							<span className="font-mono text-slate-300">{rt}</span>
							<input
								disabled={!canManageEnv}
								value={ver}
								onChange={(e) =>
									setDraft((prev) => ({
										...prev,
										runtimeVersions: {
											...prev.runtimeVersions,
											[rt]: e.target.value,
										},
									}))
								}
								className="w-14 bg-transparent text-right font-mono text-cyan-300 outline-none"
							/>
						</div>
					))}
				</div>
			</div>

			{/* Environment Variables */}
			<div className="mb-4">
				<div className="mb-1.5 text-[11px] font-semibold text-slate-400">
					Environment Variables
				</div>
				<div className="space-y-1.5">
					{draft.variables.map((v) => (
						<div
							key={v.id}
							className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900/50 px-2 py-1"
						>
							<span className="flex-1 truncate font-mono text-cyan-200">
								{v.isSecret && <Lock className="mr-1 inline size-3 text-amber-400" />}
								{v.key}
							</span>
							<span className="truncate font-mono text-slate-400">
								{v.isSecret && !canManageEnv ? "••••••••" : v.value}
							</span>
							{canManageEnv && (
								<button
									type="button"
									onClick={() =>
										setDraft((prev) => ({
											...prev,
											variables: prev.variables.filter((item) => item.id !== v.id),
										}))
									}
									className="text-slate-500 hover:text-red-400"
								>
									<Trash2 className="size-3" />
								</button>
							)}
						</div>
					))}
				</div>

				{canManageEnv && (
					<div className="mt-2 space-y-1.5 rounded border border-slate-800/80 bg-slate-900/40 p-2">
						<div className="flex gap-1">
							<Input
								placeholder="KEY"
								value={newKey}
								onChange={(e) => setNewKey(e.target.value)}
								className="h-7 border-slate-700 bg-slate-900 font-mono text-xs"
							/>
							<Input
								placeholder="value"
								value={newVal}
								onChange={(e) => setNewVal(e.target.value)}
								className="h-7 border-slate-700 bg-slate-900 font-mono text-xs"
							/>
						</div>
						<div className="flex items-center justify-between">
							<label className="flex items-center gap-1.5 text-[11px] text-slate-400">
								<input
									type="checkbox"
									checked={newSecret}
									onChange={(e) => setNewSecret(e.target.checked)}
								/>
								Mask as secret
							</label>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={addVar}
								className="h-6 border-slate-700 text-[11px]"
							>
								<Plus className="mr-1 size-3" />
								Add Var
							</Button>
						</div>
					</div>
				)}
			</div>

			{/* Dependencies */}
			<div>
				<div className="mb-1 text-[11px] font-semibold text-slate-400">
					Dependencies ({draft.packageManager})
				</div>
				<div className="space-y-1">
					{Object.entries(draft.dependencies).length === 0 ? (
						<div className="text-[11px] text-slate-500">
							No dependencies configured.
						</div>
					) : (
						Object.entries(draft.dependencies).map(([pkg, ver]) => (
							<div
								key={pkg}
								className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/50 px-2 py-1 font-mono text-[11px]"
							>
								<span>{pkg}</span>
								<span className="text-cyan-300">{ver}</span>
							</div>
						))
					)}
				</div>
			</div>
		</div>
	);
}
