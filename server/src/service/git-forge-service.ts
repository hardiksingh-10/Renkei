import fs from "node:fs";
import path from "node:path";
import type { ForgeProvider, GitForgeConnection } from "../db/types.js";

interface StoredForgeSession {
	provider: ForgeProvider;
	apiBaseUrl: string;
	token: string;
	username: string;
	avatarUrl?: string;
	name?: string;
	connectedAt: string;
}

export interface PublicForgeAuthStatus {
	connected: boolean;
	provider: ForgeProvider;
	username: string | null;
	avatarUrl: string | null;
	name: string | null;
	source: "session" | "env" | "none";
}

export interface ForgeRepoSummary {
	id: string;
	fullName: string;
	name: string;
	owner: string;
	private: boolean;
	defaultBranch: string;
	htmlUrl: string;
	description: string;
	updatedAt: string;
	provider: ForgeProvider;
}

export interface ForgePullRequestSummary {
	number: number;
	title: string;
	state: string;
	htmlUrl: string;
	author: string;
	headBranch: string;
	baseBranch: string;
	createdAt: string;
}

const FORGE_SESSION_PATH = path.resolve(
	process.cwd(),
	"data",
	"forge-sessions.json",
);

function loadForgeSessions(): Record<string, StoredForgeSession> {
	try {
		if (!fs.existsSync(FORGE_SESSION_PATH)) return {};
		const raw = fs.readFileSync(FORGE_SESSION_PATH, "utf-8");
		return JSON.parse(raw) as Record<string, StoredForgeSession>;
	} catch {
		return {};
	}
}

function saveForgeSessions(data: Record<string, StoredForgeSession>): void {
	try {
		fs.mkdirSync(path.dirname(FORGE_SESSION_PATH), { recursive: true });
		fs.writeFileSync(FORGE_SESSION_PATH, JSON.stringify(data, null, 2), "utf-8");
	} catch {
		// Non-fatal in read-only filesystems
	}
}

function sessionKey(userId: string, provider: ForgeProvider): string {
	return `${userId}:${provider}`;
}

function getEnvForgeToken(provider: ForgeProvider): string {
	if (provider === "github") {
		return (process.env.GITHUB_TOKEN || process.env.GIT_FORGE_TOKEN || "").trim();
	}
	if (provider === "gitlab") {
		return (process.env.GITLAB_TOKEN || process.env.GIT_FORGE_TOKEN || "").trim();
	}
	if (provider === "gitea") {
		return (process.env.GITEA_TOKEN || process.env.GIT_FORGE_TOKEN || "").trim();
	}
	return (process.env.GIT_FORGE_TOKEN || "").trim();
}

export function resolveTokenForUser(
	userId: string,
	provider: ForgeProvider = "github",
): { token: string; source: "session" | "env" | "none"; username: string | null } {
	const sessions = loadForgeSessions();
	const stored = sessions[sessionKey(userId, provider)];
	if (stored?.token) {
		return {
			token: stored.token,
			source: "session",
			username: stored.username,
		};
	}
	const envToken = getEnvForgeToken(provider);
	if (envToken) {
		return { token: envToken, source: "env", username: null };
	}
	return { token: "", source: "none", username: null };
}

export function parseForgeTarget(
	rawInput: string,
	providerHint?: ForgeProvider,
): GitForgeConnection {
	const trimmed = rawInput.trim().replace(/\/+$/, "").replace(/\.git$/, "");
	if (!trimmed) {
		throw new Error("Repository URL or owner/repo slug is required.");
	}

	// Plain "owner/repo" slug
	if (!trimmed.includes("://") && /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
		const [owner = "", repo = ""] = trimmed.split("/");
		const provider = providerHint || "github";
		if (provider === "gitlab") {
			return {
				provider,
				remoteUrl: `https://gitlab.com/${owner}/${repo}.git`,
				apiBaseUrl: "https://gitlab.com/api/v4",
				webBaseUrl: `https://gitlab.com/${owner}/${repo}`,
				owner,
				repo,
				fullName: `${owner}/${repo}`,
			};
		}
		return {
			provider: "github",
			remoteUrl: `https://github.com/${owner}/${repo}.git`,
			apiBaseUrl: "https://api.github.com",
			webBaseUrl: `https://github.com/${owner}/${repo}`,
			owner,
			repo,
			fullName: `${owner}/${repo}`,
		};
	}

	let parsedUrl: URL;
	try {
		parsedUrl = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
	} catch {
		throw new Error(
			"Invalid repository format. Use 'owner/repo' or 'https://github.com/owner/repo'.",
		);
	}

	const host = parsedUrl.hostname.toLowerCase();
	const segments = parsedUrl.pathname.split("/").filter(Boolean);
	if (segments.length < 2) {
		throw new Error(
			"Repository URL must include owner and repository name (e.g. https://github.com/owner/repo).",
		);
	}
	const owner = segments[0]!;
	const repo = segments[1]!;

	if (host === "github.com" || host === "www.github.com") {
		return {
			provider: "github",
			remoteUrl: `https://github.com/${owner}/${repo}.git`,
			apiBaseUrl: "https://api.github.com",
			webBaseUrl: `https://github.com/${owner}/${repo}`,
			owner,
			repo,
			fullName: `${owner}/${repo}`,
		};
	}

	if (host === "gitlab.com" || host.includes("gitlab")) {
		const fullPath = segments.join("/");
		return {
			provider: "gitlab",
			remoteUrl: `${parsedUrl.origin}/${fullPath}.git`,
			apiBaseUrl: `${parsedUrl.origin}/api/v4`,
			webBaseUrl: `${parsedUrl.origin}/${fullPath}`,
			owner,
			repo: segments[segments.length - 1] || repo,
			fullName: fullPath,
		};
	}

	const provider: ForgeProvider = providerHint || "gitea";
	return {
		provider,
		remoteUrl: `${parsedUrl.origin}/${owner}/${repo}.git`,
		apiBaseUrl: `${parsedUrl.origin}/api/v1`,
		webBaseUrl: `${parsedUrl.origin}/${owner}/${repo}`,
		owner,
		repo,
		fullName: `${owner}/${repo}`,
	};
}

function buildHeaders(
	provider: ForgeProvider,
	token?: string,
): Record<string, string> {
	const headers: Record<string, string> = {
		"User-Agent": "Renkei-Cloud-IDE/1.0",
		Accept: "application/json",
	};
	if (token) {
		if (provider === "github") {
			headers.Authorization = `Bearer ${token}`;
			headers["X-GitHub-Api-Version"] = "2022-11-28";
		} else if (provider === "gitlab") {
			headers["PRIVATE-TOKEN"] = token;
		} else {
			headers.Authorization = `token ${token}`;
		}
	}
	return headers;
}

async function parseForgeError(res: Response, provider: ForgeProvider): Promise<string> {
	let apiMsg = "";
	try {
		const data = (await res.json()) as { message?: string; error?: string };
		apiMsg = data.message || data.error || "";
	} catch {
		apiMsg = await res.text().catch(() => "");
	}

	if (res.status === 401) {
		return `${provider.toUpperCase()} authentication required or token expired. Reconnect your account or token.`;
	}
	if (res.status === 403 && /rate limit/i.test(apiMsg)) {
		return `${provider.toUpperCase()} API rate limit exceeded. Connect a Personal Access Token to raise your limit.`;
	}
	if (res.status === 403) {
		return apiMsg || `${provider.toUpperCase()} permission denied (check 'repo' scope or branch protection).`;
	}
	if (res.status === 404) {
		return apiMsg || `Repository or branch not found on ${provider.toUpperCase()} (if private, connect a token with repo access).`;
	}
	if (res.status === 409 || res.status === 422) {
		return apiMsg || `Conflict on ${provider.toUpperCase()} remote branch.`;
	}
	return apiMsg || `${provider.toUpperCase()} API error (${res.status})`;
}

export async function connectForgeToken(params: {
	userId: string;
	token: string;
	provider?: ForgeProvider;
	apiBaseUrl?: string;
}): Promise<PublicForgeAuthStatus> {
	const provider: ForgeProvider = params.provider || "github";
	const token = params.token.trim();
	if (!token) {
		throw new Error("Access token is required.");
	}

	const apiBaseUrl =
		params.apiBaseUrl?.trim().replace(/\/+$/, "") ||
		(provider === "gitlab"
			? "https://gitlab.com/api/v4"
			: provider === "gitea"
				? process.env.GITEA_API_URL || "https://gitea.com/api/v1"
				: "https://api.github.com");

	const verifyUrl =
		provider === "gitlab"
			? `${apiBaseUrl}/user`
			: provider === "gitea"
				? `${apiBaseUrl}/user`
				: `${apiBaseUrl}/user`;

	const res = await fetch(verifyUrl, {
		headers: buildHeaders(provider, token),
	});
	if (!res.ok) {
		throw new Error(await parseForgeError(res, provider));
	}

	const user = (await res.json()) as {
		login?: string;
		username?: string;
		avatar_url?: string;
		name?: string;
	};
	const username = user.login || user.username || "developer";

	const sessions = loadForgeSessions();
	sessions[sessionKey(params.userId, provider)] = {
		provider,
		apiBaseUrl,
		token,
		username,
		...(user.avatar_url ? { avatarUrl: user.avatar_url } : {}),
		...(user.name ? { name: user.name } : {}),
		connectedAt: new Date().toISOString(),
	};
	saveForgeSessions(sessions);

	return {
		connected: true,
		provider,
		username,
		avatarUrl: user.avatar_url || null,
		name: user.name || username,
		source: "session",
	};
}

export function disconnectForgeToken(
	userId: string,
	provider: ForgeProvider = "github",
): PublicForgeAuthStatus {
	const sessions = loadForgeSessions();
	delete sessions[sessionKey(userId, provider)];
	saveForgeSessions(sessions);
	return {
		connected: false,
		provider,
		username: null,
		avatarUrl: null,
		name: null,
		source: "none",
	};
}

export async function getForgeAuthStatus(
	userId: string,
	provider: ForgeProvider = "github",
): Promise<PublicForgeAuthStatus> {
	const sessions = loadForgeSessions();
	const stored = sessions[sessionKey(userId, provider)];
	if (stored?.token) {
		return {
			connected: true,
			provider,
			username: stored.username,
			avatarUrl: stored.avatarUrl || null,
			name: stored.name || stored.username,
			source: "session",
		};
	}

	const envToken = getEnvForgeToken(provider);
	if (envToken) {
		try {
			const apiBaseUrl =
				provider === "gitlab"
					? "https://gitlab.com/api/v4"
					: "https://api.github.com";
			const res = await fetch(`${apiBaseUrl}/user`, {
				headers: buildHeaders(provider, envToken),
			});
			if (res.ok) {
				const user = (await res.json()) as {
					login?: string;
					username?: string;
					avatar_url?: string;
					name?: string;
				};
				return {
					connected: true,
					provider,
					username: user.login || user.username || "token-user",
					avatarUrl: user.avatar_url || null,
					name: user.name || user.login || "token-user",
					source: "env",
				};
			}
		} catch {
			// Ignore network errors during passive auth check
		}
	}

	return {
		connected: false,
		provider,
		username: null,
		avatarUrl: null,
		name: null,
		source: "none",
	};
}

export async function listForgeRepos(
	userId: string,
	query = "",
	provider: ForgeProvider = "github",
): Promise<ForgeRepoSummary[]> {
	const { token } = resolveTokenForUser(userId, provider);
	if (!token) {
		throw new Error(
			"Connect GitHub (OAuth or Personal Access Token) to browse your repositories, or paste any public repository URL directly.",
		);
	}

	if (provider === "gitlab") {
		const url = query.trim()
			? `https://gitlab.com/api/v4/projects?membership=true&search=${encodeURIComponent(query.trim())}&order_by=updated_at&per_page=30`
			: `https://gitlab.com/api/v4/projects?membership=true&order_by=updated_at&per_page=30`;
		const res = await fetch(url, { headers: buildHeaders("gitlab", token) });
		if (!res.ok) throw new Error(await parseForgeError(res, "gitlab"));
		const items = (await res.json()) as Array<{
			id: number;
			path_with_namespace: string;
			name: string;
			namespace?: { full_path?: string };
			visibility?: string;
			default_branch?: string;
			web_url: string;
			description?: string | null;
			last_activity_at?: string;
		}>;
		return items.map((r) => ({
			id: String(r.id),
			fullName: r.path_with_namespace,
			name: r.name,
			owner: r.namespace?.full_path || r.path_with_namespace.split("/")[0] || "",
			private: r.visibility === "private",
			defaultBranch: r.default_branch || "main",
			htmlUrl: r.web_url,
			description: r.description || "",
			updatedAt: r.last_activity_at || new Date().toISOString(),
			provider: "gitlab",
		}));
	}

	const cleanQuery = query.trim();
	const url = cleanQuery
		? `https://api.github.com/search/repositories?q=${encodeURIComponent(cleanQuery)}+in:name+user:@me&sort=updated&order=desc&per_page=30`
		: `https://api.github.com/user/repos?sort=updated&direction=desc&per_page=50&affiliation=owner,collaborator,organization_member`;

	const res = await fetch(url, { headers: buildHeaders("github", token) });
	if (!res.ok) throw new Error(await parseForgeError(res, "github"));

	const raw = (await res.json()) as
		| Array<GitHubRepoPayload>
		| { items?: Array<GitHubRepoPayload> };
	const repos = Array.isArray(raw) ? raw : raw.items || [];
	return repos.map((r) => ({
		id: String(r.id),
		fullName: r.full_name,
		name: r.name,
		owner: r.owner?.login || r.full_name.split("/")[0] || "",
		private: Boolean(r.private),
		defaultBranch: r.default_branch || "main",
		htmlUrl: r.html_url,
		description: r.description || "",
		updatedAt: r.updated_at || new Date().toISOString(),
		provider: "github",
	}));
}

interface GitHubRepoPayload {
	id: number;
	name: string;
	full_name: string;
	private: boolean;
	default_branch?: string;
	html_url: string;
	description?: string | null;
	updated_at?: string;
	owner?: { login?: string };
}

export async function listForgeBranches(
	userId: string,
	repoInput: string,
	providerHint?: ForgeProvider,
): Promise<{
	forge: GitForgeConnection;
	defaultBranch: string;
	branches: string[];
}> {
	const forge = parseForgeTarget(repoInput, providerHint);
	const { token } = resolveTokenForUser(userId, forge.provider);
	const headers = buildHeaders(forge.provider, token || undefined);

	if (forge.provider === "gitlab") {
		const encodedId = encodeURIComponent(forge.fullName);
		const projRes = await fetch(`${forge.apiBaseUrl}/projects/${encodedId}`, { headers });
		if (!projRes.ok) throw new Error(await parseForgeError(projRes, "gitlab"));
		const proj = (await projRes.json()) as { default_branch?: string };
		const brRes = await fetch(
			`${forge.apiBaseUrl}/projects/${encodedId}/repository/branches?per_page=100`,
			{ headers },
		);
		if (!brRes.ok) throw new Error(await parseForgeError(brRes, "gitlab"));
		const brs = (await brRes.json()) as Array<{ name: string }>;
		const defaultBranch = proj.default_branch || "main";
		return {
			forge,
			defaultBranch,
			branches: brs.length > 0 ? brs.map((b) => b.name) : [defaultBranch],
		};
	}

	const repoRes = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}`,
		{ headers },
	);
	if (!repoRes.ok) throw new Error(await parseForgeError(repoRes, forge.provider));
	const repoMeta = (await repoRes.json()) as { default_branch?: string };
	const defaultBranch = repoMeta.default_branch || "main";

	const brRes = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/branches?per_page=100`,
		{ headers },
	);
	if (!brRes.ok) throw new Error(await parseForgeError(brRes, forge.provider));
	const branchesJson = (await brRes.json()) as Array<{ name: string }>;
	const branches = branchesJson.map((b) => b.name);

	return {
		forge,
		defaultBranch,
		branches: branches.length > 0 ? branches : [defaultBranch],
	};
}

const SKIPPED_PATH_RE =
	/(^|\/)(\.git|node_modules|\.next|dist|build|coverage|\.turbo|__pycache__)\//i;
const BINARY_EXT_RE =
	/\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|tar|gz|7z|rar|exe|dll|so|dylib|wasm|woff2?|ttf|eot|mp4|mp3|wav|mov|lockb)$/i;

export async function cloneForgeRepository(params: {
	userId: string;
	repoInput: string;
	branch?: string;
	providerHint?: ForgeProvider;
}): Promise<{
	forge: GitForgeConnection;
	branch: string;
	branches: string[];
	remoteHeadSha: string | null;
	latestCommitMessage: string;
	latestCommitAuthor: string;
	latestCommitEmail: string;
	latestCommitDate: string;
	files: Array<{ path: string; content: string }>;
}> {
	const info = await listForgeBranches(
		params.userId,
		params.repoInput,
		params.providerHint,
	);
	const targetBranch = params.branch?.trim() || info.defaultBranch || "main";
	const { forge } = info;
	const { token } = resolveTokenForUser(params.userId, forge.provider);
	const headers = buildHeaders(forge.provider, token || undefined);

	if (forge.provider === "gitlab") {
		const encodedId = encodeURIComponent(forge.fullName);
		const commitsRes = await fetch(
			`${forge.apiBaseUrl}/projects/${encodedId}/repository/commits?ref_name=${encodeURIComponent(targetBranch)}&per_page=1`,
			{ headers },
		);
		const commitsJson = commitsRes.ok
			? ((await commitsRes.json()) as Array<{
					id: string;
					title: string;
					author_name: string;
					author_email: string;
					created_at: string;
				}>)
			: [];
		const head = commitsJson[0];

		const treeRes = await fetch(
			`${forge.apiBaseUrl}/projects/${encodedId}/repository/tree?ref=${encodeURIComponent(targetBranch)}&recursive=true&per_page=100`,
			{ headers },
		);
		if (!treeRes.ok) throw new Error(await parseForgeError(treeRes, "gitlab"));
		const tree = (await treeRes.json()) as Array<{
			path: string;
			type: "blob" | "tree";
		}>;
		const blobPaths = tree
			.filter(
				(item) =>
					item.type === "blob" &&
					!SKIPPED_PATH_RE.test(item.path) &&
					!BINARY_EXT_RE.test(item.path),
			)
			.slice(0, 80)
			.map((i) => i.path);

		const files: Array<{ path: string; content: string }> = [];
		for (let i = 0; i < blobPaths.length; i += 8) {
			const batch = blobPaths.slice(i, i + 8);
			const loaded = await Promise.all(
				batch.map(async (filePath) => {
					const r = await fetch(
						`${forge.apiBaseUrl}/projects/${encodedId}/repository/files/${encodeURIComponent(filePath)}/raw?ref=${encodeURIComponent(targetBranch)}`,
						{ headers },
					);
					if (!r.ok) return null;
					return { path: filePath, content: await r.text() };
				}),
			);
			for (const entry of loaded) {
				if (entry) files.push(entry);
			}
		}

		return {
			forge,
			branch: targetBranch,
			branches: info.branches.includes(targetBranch)
				? info.branches
				: [targetBranch, ...info.branches],
			remoteHeadSha: head?.id || null,
			latestCommitMessage: head?.title || `Import ${forge.fullName}`,
			latestCommitAuthor: head?.author_name || forge.owner,
			latestCommitEmail: head?.author_email || "git@renkei.dev",
			latestCommitDate: head?.created_at || new Date().toISOString(),
			files,
		};
	}

	// GitHub (or Gitea) tree fetch
	const commitsRes = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/commits?sha=${encodeURIComponent(targetBranch)}&per_page=1`,
		{ headers },
	);
	if (!commitsRes.ok) {
		// Handle empty repository cleanly
		if (commitsRes.status === 409 || commitsRes.status === 404) {
			return {
				forge,
				branch: targetBranch,
				branches: [targetBranch],
				remoteHeadSha: null,
				latestCommitMessage: `Linked empty repository ${forge.fullName}`,
				latestCommitAuthor: forge.owner,
				latestCommitEmail: "git@renkei.dev",
				latestCommitDate: new Date().toISOString(),
				files: [],
			};
		}
		throw new Error(await parseForgeError(commitsRes, forge.provider));
	}

	const commitsJson = (await commitsRes.json()) as Array<{
		sha: string;
		commit?: {
			message?: string;
			author?: { name?: string; email?: string; date?: string };
		};
	}>;
	const head = commitsJson[0];
	const remoteHeadSha = head?.sha || null;

	const treeUrl = `${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/git/trees/${encodeURIComponent(remoteHeadSha || targetBranch)}?recursive=1`;
	const treeRes = await fetch(treeUrl, { headers });
	if (!treeRes.ok) throw new Error(await parseForgeError(treeRes, forge.provider));
	const treeJson = (await treeRes.json()) as {
		tree?: Array<{
			path: string;
			type: "blob" | "tree";
			sha: string;
			size?: number;
		}>;
	};

	const candidates = (treeJson.tree || [])
		.filter(
			(item) =>
				item.type === "blob" &&
				!SKIPPED_PATH_RE.test(item.path) &&
				!BINARY_EXT_RE.test(item.path) &&
				(item.size ?? 0) <= 220_000,
		)
		.slice(0, 90);

	const files: Array<{ path: string; content: string }> = [];
	for (let i = 0; i < candidates.length; i += 8) {
		const batch = candidates.slice(i, i + 8);
		const fetched = await Promise.all(
			batch.map(async (item) => {
				if (forge.provider === "github" && item.sha) {
					const blobRes = await fetch(
						`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/git/blobs/${item.sha}`,
						{ headers },
					);
					if (blobRes.ok) {
						const blob = (await blobRes.json()) as {
							content?: string;
							encoding?: string;
						};
						if (blob.encoding === "base64" && typeof blob.content === "string") {
							const text = Buffer.from(
								blob.content.replace(/\n/g, ""),
								"base64",
							).toString("utf-8");
							return { path: item.path, content: text };
						}
					}
				}
				const rawRes = await fetch(
					`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/contents/${item.path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(targetBranch)}`,
					{
						headers: {
							...headers,
							Accept: "application/vnd.github.v3.raw",
						},
					},
				);
				if (!rawRes.ok) return null;
				return { path: item.path, content: await rawRes.text() };
			}),
		);
		for (const item of fetched) {
			if (item) files.push(item);
		}
	}

	return {
		forge,
		branch: targetBranch,
		branches: info.branches.includes(targetBranch)
			? info.branches
			: [targetBranch, ...info.branches],
		remoteHeadSha,
		latestCommitMessage: head?.commit?.message?.split("\n")[0] || `Import ${forge.fullName}`,
		latestCommitAuthor: head?.commit?.author?.name || forge.owner,
		latestCommitEmail: head?.commit?.author?.email || "git@renkei.dev",
		latestCommitDate: head?.commit?.author?.date || new Date().toISOString(),
		files,
	};
}

export async function createForgeRepository(params: {
	userId: string;
	name: string;
	description?: string;
	isPrivate?: boolean;
	provider?: ForgeProvider;
}): Promise<ForgeRepoSummary> {
	const provider = params.provider || "github";
	const { token } = resolveTokenForUser(params.userId, provider);
	if (!token) {
		throw new Error(
			"Authentication required to create a repository. Connect your GitHub Personal Access Token or OAuth account first.",
		);
	}

	const cleanName = params.name.trim().replace(/\s+/g, "-");
	if (!cleanName) {
		throw new Error("Repository name is required.");
	}

	if (provider === "gitlab") {
		const res = await fetch("https://gitlab.com/api/v4/projects", {
			method: "POST",
			headers: { ...buildHeaders("gitlab", token), "Content-Type": "application/json" },
			body: JSON.stringify({
				name: cleanName,
				description: params.description || "Created from Renkei IDE",
				visibility: params.isPrivate ? "private" : "public",
			}),
		});
		if (!res.ok) throw new Error(await parseForgeError(res, "gitlab"));
		const r = (await res.json()) as {
			id: number;
			path_with_namespace: string;
			name: string;
			namespace?: { full_path?: string };
			visibility?: string;
			default_branch?: string;
			web_url: string;
			description?: string;
		};
		return {
			id: String(r.id),
			fullName: r.path_with_namespace,
			name: r.name,
			owner: r.namespace?.full_path || "",
			private: r.visibility === "private",
			defaultBranch: r.default_branch || "main",
			htmlUrl: r.web_url,
			description: r.description || "",
			updatedAt: new Date().toISOString(),
			provider: "gitlab",
		};
	}

	const res = await fetch("https://api.github.com/user/repos", {
		method: "POST",
		headers: { ...buildHeaders("github", token), "Content-Type": "application/json" },
		body: JSON.stringify({
			name: cleanName,
			description: params.description || "Created from Renkei Collaborative Cloud IDE",
			private: Boolean(params.isPrivate),
			auto_init: false,
		}),
	});
	if (!res.ok) throw new Error(await parseForgeError(res, "github"));
	const r = (await res.json()) as GitHubRepoPayload;
	return {
		id: String(r.id),
		fullName: r.full_name,
		name: r.name,
		owner: r.owner?.login || r.full_name.split("/")[0] || "",
		private: Boolean(r.private),
		defaultBranch: r.default_branch || "main",
		htmlUrl: r.html_url,
		description: r.description || "",
		updatedAt: r.updated_at || new Date().toISOString(),
		provider: "github",
	};
}

export async function fetchRemoteCommits(params: {
	userId: string;
	forge: GitForgeConnection;
	branch: string;
}): Promise<
	Array<{
		sha: string;
		message: string;
		authorName: string;
		authorEmail: string;
		timestamp: string;
	}>
> {
	const { forge, branch } = params;
	const { token } = resolveTokenForUser(params.userId, forge.provider);
	const headers = buildHeaders(forge.provider, token || undefined);

	if (forge.provider === "gitlab") {
		const res = await fetch(
			`${forge.apiBaseUrl}/projects/${encodeURIComponent(forge.fullName)}/repository/commits?ref_name=${encodeURIComponent(branch)}&per_page=15`,
			{ headers },
		);
		if (!res.ok) {
			if (res.status === 404) return [];
			throw new Error(await parseForgeError(res, "gitlab"));
		}
		const items = (await res.json()) as Array<{
			id: string;
			title: string;
			author_name: string;
			author_email: string;
			created_at: string;
		}>;
		return items.map((c) => ({
			sha: c.id,
			message: c.title,
			authorName: c.author_name,
			authorEmail: c.author_email,
			timestamp: c.created_at,
		}));
	}

	const res = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/commits?sha=${encodeURIComponent(branch)}&per_page=15`,
		{ headers },
	);
	if (!res.ok) {
		if (res.status === 409 || res.status === 404) return [];
		throw new Error(await parseForgeError(res, forge.provider));
	}
	const items = (await res.json()) as Array<{
		sha: string;
		commit?: {
			message?: string;
			author?: { name?: string; email?: string; date?: string };
		};
	}>;
	return items.map((c) => ({
		sha: c.sha,
		message: c.commit?.message?.split("\n")[0] || "Commit",
		authorName: c.commit?.author?.name || forge.owner,
		authorEmail: c.commit?.author?.email || "git@renkei.dev",
		timestamp: c.commit?.author?.date || new Date().toISOString(),
	}));
}

export async function pushSnapshotToForge(params: {
	userId: string;
	forge: GitForgeConnection;
	branch: string;
	commitMessage: string;
	expectedRemoteHeadSha?: string | null;
	files: Array<{ path: string; content: string }>;
}): Promise<{
	commitSha: string;
	commitUrl: string;
	branch: string;
}> {
	const { forge, branch, commitMessage, expectedRemoteHeadSha, files } = params;
	const { token } = resolveTokenForUser(params.userId, forge.provider);
	if (!token) {
		throw new Error(
			`${forge.provider.toUpperCase()} authentication required to push. Connect your GitHub OAuth or Personal Access Token with 'repo' scope.`,
		);
	}
	if (files.length === 0) {
		throw new Error("Workspace has no files to push.");
	}

	const headers = {
		...buildHeaders(forge.provider, token),
		"Content-Type": "application/json",
	};

	if (forge.provider === "gitlab") {
		const encodedId = encodeURIComponent(forge.fullName);
		const remoteCommits = await fetchRemoteCommits({ userId: params.userId, forge, branch });
		const remoteSha = remoteCommits[0]?.sha || null;
		if (expectedRemoteHeadSha && remoteSha && expectedRemoteHeadSha !== remoteSha) {
			throw new Error(
				`Non-fast-forward conflict: remote branch '${branch}' advanced to ${remoteSha.slice(0, 7)}. Pull changes before pushing.`,
			);
		}
		const existingTreeRes = await fetch(
			`${forge.apiBaseUrl}/projects/${encodedId}/repository/tree?ref=${encodeURIComponent(branch)}&recursive=true&per_page=100`,
			{ headers },
		);
		const existingPaths = new Set<string>();
		if (existingTreeRes.ok) {
			const treeJson = (await existingTreeRes.json()) as Array<{
				path: string;
				type: string;
			}>;
			for (const entry of treeJson) {
				if (entry.type === "blob") existingPaths.add(entry.path);
			}
		}

		const actions: Array<{ action: "create" | "update" | "delete"; file_path: string; content?: string }> = [];
		const currentPaths = new Set(files.map((f) => f.path));
		for (const f of files) {
			actions.push({
				action: existingPaths.has(f.path) ? "update" : "create",
				file_path: f.path,
				content: f.content,
			});
		}
		for (const oldPath of existingPaths) {
			if (!currentPaths.has(oldPath)) {
				actions.push({ action: "delete", file_path: oldPath });
			}
		}

		const res = await fetch(
			`${forge.apiBaseUrl}/projects/${encodedId}/repository/commits`,
			{
				method: "POST",
				headers,
				body: JSON.stringify({
					branch,
					commit_message: commitMessage,
					...(remoteSha ? {} : { start_branch: branch }),
					actions,
				}),
			},
		);
		if (!res.ok) throw new Error(await parseForgeError(res, "gitlab"));
		const created = (await res.json()) as { id: string; web_url?: string };
		return {
			commitSha: created.id,
			commitUrl: created.web_url || `${forge.webBaseUrl}/-/commit/${created.id}`,
			branch,
		};
	}

	// GitHub Atomic Tree -> Commit -> Ref Push
	const encodedRepo = `${forge.owner}/${forge.repo}`;
	const refRes = await fetch(
		`${forge.apiBaseUrl}/repos/${encodedRepo}/git/ref/heads/${encodeURIComponent(branch)}`,
		{ headers },
	);

	let parentSha: string | null = null;
	if (refRes.ok) {
		const refData = (await refRes.json()) as { object?: { sha?: string } };
		parentSha = refData.object?.sha || null;
		if (
			expectedRemoteHeadSha &&
			parentSha &&
			expectedRemoteHeadSha !== parentSha
		) {
			throw new Error(
				`Non-fast-forward rejected: remote branch '${branch}' has new commits (${parentSha.slice(0, 7)}). Pull or Fetch first.`,
			);
		}
	} else if (refRes.status === 409) {
		// Empty GitHub repository (no commits yet) -> bootstrap with first file via Contents API
		const seedFile = files[0]!;
		const bootRes = await fetch(
			`${forge.apiBaseUrl}/repos/${encodedRepo}/contents/${seedFile.path.split("/").map(encodeURIComponent).join("/")}`,
			{
				method: "PUT",
				headers,
				body: JSON.stringify({
					message: files.length === 1 ? commitMessage : `chore: initialize ${branch}`,
					content: Buffer.from(seedFile.content, "utf-8").toString("base64"),
					branch,
				}),
			},
		);
		if (!bootRes.ok) throw new Error(await parseForgeError(bootRes, forge.provider));
		const bootJson = (await bootRes.json()) as { commit?: { sha?: string; html_url?: string } };
		parentSha = bootJson.commit?.sha || null;
		if (files.length === 1 && parentSha) {
			return {
				commitSha: parentSha,
				commitUrl: bootJson.commit?.html_url || `${forge.webBaseUrl}/commit/${parentSha}`,
				branch,
			};
		}
	} else if (refRes.status !== 404) {
		throw new Error(await parseForgeError(refRes, forge.provider));
	}

	// If creating a new branch that doesn't exist yet on remote, check default branch head if any
	if (!parentSha) {
		const repoRes = await fetch(`${forge.apiBaseUrl}/repos/${encodedRepo}`, { headers });
		if (repoRes.ok) {
			const repoMeta = (await repoRes.json()) as { default_branch?: string };
			const defBranch = repoMeta.default_branch;
			if (defBranch && defBranch !== branch) {
				const defRef = await fetch(
					`${forge.apiBaseUrl}/repos/${encodedRepo}/git/ref/heads/${encodeURIComponent(defBranch)}`,
					{ headers },
				);
				if (defRef.ok) {
					const defJson = (await defRef.json()) as { object?: { sha?: string } };
					parentSha = defJson.object?.sha || null;
				}
			}
		}
	}

	// Build full atomic tree containing exact current workspace snapshot
	const treePayload = files.map((f) => ({
		path: f.path,
		mode: "100644" as const,
		type: "blob" as const,
		content: f.content,
	}));

	const treeRes = await fetch(`${forge.apiBaseUrl}/repos/${encodedRepo}/git/trees`, {
		method: "POST",
		headers,
		body: JSON.stringify({ tree: treePayload }),
	});
	if (!treeRes.ok) throw new Error(await parseForgeError(treeRes, forge.provider));
	const treeData = (await treeRes.json()) as { sha: string };

	const commitRes = await fetch(
		`${forge.apiBaseUrl}/repos/${encodedRepo}/git/commits`,
		{
			method: "POST",
			headers,
			body: JSON.stringify({
				message: commitMessage,
				tree: treeData.sha,
				parents: parentSha ? [parentSha] : [],
			}),
		},
	);
	if (!commitRes.ok) throw new Error(await parseForgeError(commitRes, forge.provider));
	const commitData = (await commitRes.json()) as { sha: string; html_url?: string };

	if (refRes.ok || parentSha) {
		const updateOrCreateUrl = refRes.ok
			? `${forge.apiBaseUrl}/repos/${encodedRepo}/git/refs/heads/${encodeURIComponent(branch)}`
			: `${forge.apiBaseUrl}/repos/${encodedRepo}/git/refs`;
		const method = refRes.ok ? "PATCH" : "POST";
		const body = refRes.ok
			? { sha: commitData.sha, force: false }
			: { ref: `refs/heads/${branch}`, sha: commitData.sha };

		const finalRefRes = await fetch(updateOrCreateUrl, {
			method,
			headers,
			body: JSON.stringify(body),
		});
		if (!finalRefRes.ok) {
			throw new Error(await parseForgeError(finalRefRes, forge.provider));
		}
	}

	return {
		commitSha: commitData.sha,
		commitUrl: commitData.html_url || `${forge.webBaseUrl}/commit/${commitData.sha}`,
		branch,
	};
}

export async function listForgePullRequests(
	userId: string,
	forge: GitForgeConnection,
): Promise<ForgePullRequestSummary[]> {
	const { token } = resolveTokenForUser(userId, forge.provider);
	const headers = buildHeaders(forge.provider, token || undefined);

	if (forge.provider === "gitlab") {
		const res = await fetch(
			`${forge.apiBaseUrl}/projects/${encodeURIComponent(forge.fullName)}/merge_requests?state=opened&per_page=15`,
			{ headers },
		);
		if (!res.ok) throw new Error(await parseForgeError(res, "gitlab"));
		const mrs = (await res.json()) as Array<{
			iid: number;
			title: string;
			state: string;
			web_url: string;
			author?: { username?: string };
			source_branch: string;
			target_branch: string;
			created_at: string;
		}>;
		return mrs.map((m) => ({
			number: m.iid,
			title: m.title,
			state: m.state,
			htmlUrl: m.web_url,
			author: m.author?.username || "developer",
			headBranch: m.source_branch,
			baseBranch: m.target_branch,
			createdAt: m.created_at,
		}));
	}

	const res = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/pulls?state=open&per_page=15`,
		{ headers },
	);
	if (!res.ok) throw new Error(await parseForgeError(res, forge.provider));
	const prs = (await res.json()) as Array<{
		number: number;
		title: string;
		state: string;
		html_url: string;
		user?: { login?: string };
		head?: { ref?: string };
		base?: { ref?: string };
		created_at: string;
	}>;
	return prs.map((p) => ({
		number: p.number,
		title: p.title,
		state: p.state,
		htmlUrl: p.html_url,
		author: p.user?.login || "developer",
		headBranch: p.head?.ref || "",
		baseBranch: p.base?.ref || "main",
		createdAt: p.created_at,
	}));
}

export async function createForgePullRequest(params: {
	userId: string;
	forge: GitForgeConnection;
	title: string;
	body?: string;
	head: string;
	base: string;
}): Promise<ForgePullRequestSummary> {
	const { forge, title, body, head, base } = params;
	const { token } = resolveTokenForUser(params.userId, forge.provider);
	if (!token) {
		throw new Error("Authentication required to create a Pull Request.");
	}
	if (!title.trim()) {
		throw new Error("Pull Request title is required.");
	}
	if (head === base) {
		throw new Error("Head branch and base branch must be different to open a Pull Request.");
	}

	const headers = {
		...buildHeaders(forge.provider, token),
		"Content-Type": "application/json",
	};

	if (forge.provider === "gitlab") {
		const res = await fetch(
			`${forge.apiBaseUrl}/projects/${encodeURIComponent(forge.fullName)}/merge_requests`,
			{
				method: "POST",
				headers,
				body: JSON.stringify({
					title: title.trim(),
					description: body || "",
					source_branch: head,
					target_branch: base,
				}),
			},
		);
		if (!res.ok) throw new Error(await parseForgeError(res, "gitlab"));
		const m = (await res.json()) as {
			iid: number;
			title: string;
			state: string;
			web_url: string;
			author?: { username?: string };
			source_branch: string;
			target_branch: string;
			created_at: string;
		};
		return {
			number: m.iid,
			title: m.title,
			state: m.state,
			htmlUrl: m.web_url,
			author: m.author?.username || "developer",
			headBranch: m.source_branch,
			baseBranch: m.target_branch,
			createdAt: m.created_at,
		};
	}

	const res = await fetch(
		`${forge.apiBaseUrl}/repos/${forge.owner}/${forge.repo}/pulls`,
		{
			method: "POST",
			headers,
			body: JSON.stringify({
				title: title.trim(),
				body: body || "Opened from Renkei IDE",
				head,
				base,
			}),
		},
	);
	if (!res.ok) throw new Error(await parseForgeError(res, forge.provider));
	const p = (await res.json()) as {
		number: number;
		title: string;
		state: string;
		html_url: string;
		user?: { login?: string };
		head?: { ref?: string };
		base?: { ref?: string };
		created_at: string;
	};
	return {
		number: p.number,
		title: p.title,
		state: p.state,
		htmlUrl: p.html_url,
		author: p.user?.login || "developer",
		headBranch: p.head?.ref || head,
		baseBranch: p.base?.ref || base,
		createdAt: p.created_at,
	};
}
