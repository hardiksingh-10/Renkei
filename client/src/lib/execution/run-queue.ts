"use client";

import { computeSnapshotHash } from "@/lib/collab/yjs-sanctum";

export type QueuePriorityRule = "FIFO";

export type RunJobStatus =
	| "QUEUED"
	| "RUNNING"
	| "COMPLETED"
	| "ERROR"
	| "CANCELLED";

export interface QueuedRunJob {
	runNumber: number;
	runId: string;
	triggeredBy: string;
	triggeredByColor: string;
	timestamp: number;
	docVersion: number;
	snapshotHash: string;
	fileId: string;
	filePath: string;
	language: string;
	codeSnapshot: string;
	stdin: string;
	args: string[];
	status: RunJobStatus;
	queuePosition?: number;
	durationMs?: number;
	stdout?: string;
	stderr?: string;
	compileOutput?: string;
	message?: string;
	exitCode?: number;
	judge0Token?: string | null;
	judge0StatusId?: number;
	judge0Status?: string;
	time?: string | null;
	memory?: number | null;
	provider?: string;
}

export interface CodeDriftNotice {
	editorName: string;
	editorColor: string;
	sinceRunNumber: number;
	editedAt: number;
}

export interface RunQueueSnapshot {
	priorityRule: QueuePriorityRule;
	activeJob: QueuedRunJob | null;
	queuedJobs: QueuedRunJob[];
	completedJobs: QueuedRunJob[];
	latestCompletedJob: QueuedRunJob | null;
	driftNotice: CodeDriftNotice | null;
}

export type QueueJobRunner = (
	job: QueuedRunJob,
	signal: AbortSignal,
) => Promise<{
	stdout: string;
	stderr: string;
	compileOutput?: string;
	message?: string;
	exitCode: number;
	durationMs: number;
	detectedLanguage?: string;
	judge0Token?: string | null;
	judge0StatusId?: number;
	judge0Status?: string;
	time?: string | null;
	memory?: number | null;
	provider?: string;
}>;

/**
 * Deterministic Execution Priority & Queue Controller.
 *
 * Prevents concurrent multi-user Run collisions by:
 * 1. Freezing an immutable `codeSnapshot`, `docVersion`, `snapshotHash`, and `triggeredBy` attribution per Run click.
 * 2. Locking Judge0 / sandbox execution sequentially (`FIFO — First-Run First-Served`) so subsequent runs queue visibly instead of dropping or interleaving.
 * 3. Tracking stale-code edits ("Code updated by Zeus since Run #12") non-blockingly.
 */
export class ExecutionQueueController {
	private nextRunNumber = 1;
	private activeJob: QueuedRunJob | null = null;
	private queue: QueuedRunJob[] = [];
	private completed: QueuedRunJob[] = [];
	private driftNotice: CodeDriftNotice | null = null;
	private abortController: AbortController | null = null;
	private listeners = new Set<(snapshot: RunQueueSnapshot) => void>();
	private runner: QueueJobRunner;

	constructor(runner: QueueJobRunner) {
		this.runner = runner;
	}

	subscribe(listener: (snapshot: RunQueueSnapshot) => void): () => void {
		this.listeners.add(listener);
		listener(this.getSnapshot());
		return () => {
			this.listeners.delete(listener);
		};
	}

	getSnapshot(): RunQueueSnapshot {
		return {
			priorityRule: "FIFO",
			activeJob: this.activeJob,
			queuedJobs: this.queue.map((j, idx) => ({ ...j, queuePosition: idx + 1 })),
			completedJobs: [...this.completed],
			latestCompletedJob: this.completed[0] ?? null,
			driftNotice: this.driftNotice,
		};
	}

	private notify(): void {
		const snap = this.getSnapshot();
		for (const fn of this.listeners) {
			fn(snap);
		}
	}

	enqueueRun(params: {
		triggeredBy: string;
		triggeredByColor: string;
		docVersion: number;
		fileId: string;
		filePath: string;
		language: string;
		codeSnapshot: string;
		stdin?: string;
		args?: string[];
	}): QueuedRunJob {
		const runNumber = this.nextRunNumber;
		this.nextRunNumber += 1;

		const job: QueuedRunJob = {
			runNumber,
			runId: `run-${runNumber}-${Date.now().toString(36)}`,
			triggeredBy: params.triggeredBy,
			triggeredByColor: params.triggeredByColor,
			timestamp: Date.now(),
			docVersion: params.docVersion,
			snapshotHash: computeSnapshotHash(params.codeSnapshot),
			fileId: params.fileId,
			filePath: params.filePath,
			language: params.language,
			codeSnapshot: params.codeSnapshot,
			stdin: params.stdin ?? "",
			args: params.args ?? [],
			status: this.activeJob ? "QUEUED" : "RUNNING",
		};

		if (this.activeJob) {
			job.queuePosition = this.queue.length + 1;
			this.queue.push(job);
			this.notify();
			return job;
		}

		void this.startJob(job);
		return job;
	}

	notifyCodeEdited(editorName: string, editorColor: string): void {
		const refJob = this.activeJob ?? this.completed[0];
		if (!refJob) return;
		this.driftNotice = {
			editorName,
			editorColor,
			sinceRunNumber: refJob.runNumber,
			editedAt: Date.now(),
		};
		this.notify();
	}

	cancelActive(): void {
		if (!this.activeJob || !this.abortController) return;
		this.abortController.abort();
	}

	clearCompleted(): void {
		this.completed = [];
		this.driftNotice = null;
		this.notify();
	}

	private async startJob(job: QueuedRunJob): Promise<void> {
		job.status = "RUNNING";
		job.queuePosition = undefined;
		this.activeJob = job;
		this.driftNotice = null;
		this.abortController = new AbortController();
		this.notify();

		const startedAt = performance.now();

		try {
			const res = await this.runner(job, this.abortController.signal);
			const finishedJob: QueuedRunJob = {
				...job,
				language: res.detectedLanguage || job.language,
				status: res.exitCode === 0 ? "COMPLETED" : "ERROR",
				stdout: res.stdout,
				stderr: res.stderr,
				compileOutput: res.compileOutput,
				message: res.message,
				exitCode: res.exitCode,
				durationMs: res.durationMs || Math.round(performance.now() - startedAt),
				judge0Token: res.judge0Token,
				judge0StatusId: res.judge0StatusId,
				judge0Status:
					res.judge0Status ||
					(res.exitCode === 0 ? "Accepted" : "Runtime Error (NZEC)"),
				time: res.time ?? ((res.durationMs || Math.round(performance.now() - startedAt)) / 1000).toFixed(3),
				memory: res.memory ?? null,
				provider: res.provider,
			};
			this.completed = [finishedJob, ...this.completed].slice(0, 50);
		} catch (err) {
			const isAbort =
				err instanceof DOMException && err.name === "AbortError";
			const finishedJob: QueuedRunJob = {
				...job,
				status: isAbort ? "CANCELLED" : "ERROR",
				stdout: isAbort ? "Execution halted by user." : "",
				stderr: isAbort
					? ""
					: err instanceof Error
						? err.message
						: "Execution failed",
				exitCode: isAbort ? 0 : 1,
				durationMs: Math.round(performance.now() - startedAt),
				judge0StatusId: isAbort ? 13 : 11,
				judge0Status: isAbort ? "Cancelled" : "Runtime Error (NZEC)",
			};
			this.completed = [finishedJob, ...this.completed].slice(0, 50);
		} finally {
			this.activeJob = null;
			this.abortController = null;
			this.notify();

			// FIFO: Immediately dispatch next queued run if present
			const next = this.queue.shift();
			if (next) {
				void this.startJob(next);
			}
		}
	}
}
