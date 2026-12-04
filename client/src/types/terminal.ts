export interface ExecutionResult {
	executionTime?: number;
	language: string;
	run: {
		stdout: string;
		stderr: string;
		compileOutput?: string;
		message?: string;
		code: number;
		signal: string | null;
		output: string;
	};
	timestamp?: Date;
	type?: ExecutionResultType;
	version: string;
	judge0Token?: string | null;
	judge0StatusId?: number;
	judge0Status?: string;
	time?: string | null;
	memory?: number | null;
	provider?: string;
	runId?: string;
	runNumber?: number;
	triggeredBy?: string;
	triggeredByColor?: string;
	filePath?: string;
	snapshotHash?: string;
	docVersion?: number;
	statusLabel?:
		| "Completed"
		| "Queued"
		| "Running"
		| "Compiling & Running"
		| "Error"
		| "Cancelled";
	queuePosition?: number;
}

export enum ExecutionResultType {
	INFO = "info",
	WARNING = "warning",
	ERROR = "error",
	OUTPUT = "output",
}
