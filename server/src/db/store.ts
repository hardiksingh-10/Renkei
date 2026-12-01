import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { RenkeiDatabase } from "./types.js";

const DB_PATH =
	process.env.RENKEI_DB_PATH ||
	path.resolve(process.cwd(), "data", "renkei-db.json");

function hashPasswordSync(password: string): string {
	const salt = crypto.randomBytes(16).toString("hex");
	const derived = crypto.scryptSync(password, salt, 64).toString("hex");
	return `${salt}:${derived}`;
}

function createInitialDb(): RenkeiDatabase {
	const now = new Date().toISOString();
	const demoUserId = "user-demo-1";
	const alexUserId = "user-alex-2";
	const starterProjectId = "proj-starter-1";

	const starterHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Renkei Live Preview</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #070b1a; color: #dcf0ff; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .card { padding: 2rem; border-radius: 16px; border: 1px solid rgba(77,244,255,0.25); background: rgba(12, 18, 40, 0.85); text-align: center; }
    h1 { color: #4df4ff; margin-top: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Welcome to Renkei</h1>
    <p>Real-time collaborative cloud IDE for DevSync.</p>
  </div>
</body>
</html>`;

	const starterTs = `// Renkei Starter - TypeScript
interface Collaborator {
  name: string;
  role: "OWNER" | "EDITOR" | "EXECUTOR" | "VIEWER";
}

function greetTeam(team: Collaborator[]): string {
  return team.map((m) => \`\${m.name} (\${m.role})\`).join(", ");
}

const team: Collaborator[] = [
  { name: "Demo Developer", role: "OWNER" },
  { name: "Alex Rivera", role: "EDITOR" },
];

console.log("Active Renkei Team:", greetTeam(team));
`;

	const starterPy = `# Renkei Starter - Python
def fibonacci(n: int) -> list[int]:
    seq = [0, 1]
    for _ in range(2, n):
        seq.append(seq[-1] + seq[-2])
    return seq[:n]

if __name__ == "__main__":
    print("Fibonacci(8):", fibonacci(8))
`;

	const starterPkg = JSON.stringify(
		{
			name: "renkei-starter-workspace",
			version: "1.0.0",
			private: true,
			scripts: {
				start: "tsx src/main.ts",
			},
			dependencies: {
				typescript: "^5.7.0",
			},
		},
		null,
		2,
	);

	const starterReadme = `# Renkei Starter Workspace

Welcome to your collaborative cloud IDE workspace!

- Edit files together in real time with live cursors
- Run code in JavaScript, TypeScript, Python, C++, Go, Java, and more
- Use the integrated terminal, debugger, Git panel, voice chat, and AI assistant
`;

	return {
		users: [
			{
				id: demoUserId,
				name: "Demo Developer",
				email: "demo@renkei.dev",
				username: "demo",
				passwordHash: hashPasswordSync("demo1234"),
				avatar: "https://api.dicebear.com/9.x/bottts-neutral/svg?seed=demo",
				preferences: {
					theme: "vs-dark",
					fontSize: 14,
					tabSize: 2,
					keybindings: "standard",
				},
				createdAt: now,
			},
			{
				id: alexUserId,
				name: "Alex Rivera",
				email: "alex@renkei.dev",
				username: "alex",
				passwordHash: hashPasswordSync("demo1234"),
				avatar: "https://api.dicebear.com/9.x/bottts-neutral/svg?seed=alex",
				preferences: {
					theme: "Dracula",
					fontSize: 14,
					tabSize: 2,
					keybindings: "standard",
				},
				createdAt: now,
			},
		],
		projects: [
			{
				id: starterProjectId,
				name: "Renkei Starter Workspace",
				description:
					"Full-stack collaborative workspace with TypeScript, Python, and Live HTML preview.",
				ownerId: demoUserId,
				roomId: "RENK-0001",
				defaultLanguage: "typescript",
				createdAt: now,
				updatedAt: now,
				env: {
					runtimeVersions: {
						node: "20.x",
						python: "3.12",
						typescript: "5.7",
						go: "1.22",
					},
					variables: [
						{
							id: "env-1",
							key: "APP_ENV",
							value: "development",
							isSecret: false,
						},
						{
							id: "env-2",
							key: "API_SECRET",
							value: "renkei_demo_secret_token_99",
							isSecret: true,
						},
					],
					packageManager: "npm",
					dependencies: {
						typescript: "^5.7.0",
						zod: "^3.23.8",
					},
				},
				git: {
					initialized: true,
					branch: "main",
					branches: ["main", "feature/collab-debug"],
					stagedFiles: [],
					githubRepo: null,
					commits: [
						{
							hash: "a1b2c3d",
							message: "chore: initialize Renkei starter workspace",
							authorName: "Demo Developer",
							authorEmail: "demo@renkei.dev",
							timestamp: now,
							branch: "main",
							files: [
								{
									path: "src/main.ts",
									status: "added",
									content: starterTs,
									prevContent: "",
								},
								{
									path: "src/hello.py",
									status: "added",
									content: starterPy,
									prevContent: "",
								},
								{
									path: "index.html",
									status: "added",
									content: starterHtml,
									prevContent: "",
								},
							],
						},
					],
				},
			},
		],
		files: [
			{
				id: "folder-src",
				projectId: starterProjectId,
				path: "src",
				name: "src",
				type: "folder",
				parentId: null,
				content: "",
				language: "plaintext",
				updatedAt: now,
				updatedBy: demoUserId,
			},
			{
				id: "file-main-ts",
				projectId: starterProjectId,
				path: "src/main.ts",
				name: "main.ts",
				type: "file",
				parentId: "folder-src",
				content: starterTs,
				language: "typescript",
				updatedAt: now,
				updatedBy: demoUserId,
			},
			{
				id: "file-hello-py",
				projectId: starterProjectId,
				path: "src/hello.py",
				name: "hello.py",
				type: "file",
				parentId: "folder-src",
				content: starterPy,
				language: "python",
				updatedAt: now,
				updatedBy: demoUserId,
			},
			{
				id: "file-index-html",
				projectId: starterProjectId,
				path: "index.html",
				name: "index.html",
				type: "file",
				parentId: null,
				content: starterHtml,
				language: "html",
				updatedAt: now,
				updatedBy: demoUserId,
			},
			{
				id: "file-package-json",
				projectId: starterProjectId,
				path: "package.json",
				name: "package.json",
				type: "file",
				parentId: null,
				content: starterPkg,
				language: "json",
				updatedAt: now,
				updatedBy: demoUserId,
			},
			{
				id: "file-readme",
				projectId: starterProjectId,
				path: "README.md",
				name: "README.md",
				type: "file",
				parentId: null,
				content: starterReadme,
				language: "markdown",
				updatedAt: now,
				updatedBy: demoUserId,
			},
		],
		memberships: [
			{
				id: "mem-1",
				projectId: starterProjectId,
				userId: demoUserId,
				role: "OWNER",
				invitedBy: demoUserId,
				createdAt: now,
			},
			{
				id: "mem-2",
				projectId: starterProjectId,
				userId: alexUserId,
				role: "EDITOR",
				invitedBy: demoUserId,
				createdAt: now,
			},
		],
		invites: [],
		executions: [],
		debugStates: {
			[starterProjectId]: {
				breakpoints: { "src/main.ts": [11] },
				watchExpressions: [
					{ id: "w-1", expression: "team.length", value: "2" },
				],
				activeError: null,
			},
		},
	};
}

class Store {
	private db: RenkeiDatabase;

	constructor() {
		this.db = this.load();
	}

	private load(): RenkeiDatabase {
		try {
			const dir = path.dirname(DB_PATH);
			if (!fs.existsSync(dir)) {
				fs.mkdirSync(dir, { recursive: true });
			}
			if (!fs.existsSync(DB_PATH)) {
				const initial = createInitialDb();
				this.writeFileAtomic(initial);
				return initial;
			}
			const raw = fs.readFileSync(DB_PATH, "utf-8");
			const parsed = JSON.parse(raw) as Partial<RenkeiDatabase>;
			return {
				users: parsed.users ?? [],
				projects: parsed.projects ?? [],
				files: parsed.files ?? [],
				memberships: parsed.memberships ?? [],
				invites: parsed.invites ?? [],
				executions: parsed.executions ?? [],
				debugStates: parsed.debugStates ?? {},
			};
		} catch (error) {
			console.error("[Renkei Store] Failed to load DB, initializing fresh:", error);
			const initial = createInitialDb();
			this.writeFileAtomic(initial);
			return initial;
		}
	}

	private writeFileAtomic(data: RenkeiDatabase): void {
		const dir = path.dirname(DB_PATH);
		if (!fs.existsSync(dir)) {
			fs.mkdirSync(dir, { recursive: true });
		}
		const tmpPath = `${DB_PATH}.tmp`;
		fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
		fs.renameSync(tmpPath, DB_PATH);
	}

	get data(): RenkeiDatabase {
		return this.db;
	}

	save(): void {
		try {
			this.writeFileAtomic(this.db);
		} catch (error) {
			console.error("[Renkei Store] Failed to persist DB:", error);
		}
	}
}

export const store = new Store();
