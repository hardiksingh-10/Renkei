<h1 align="center">Renkei</h1>

<h4 align="center">
  Real-Time Collaborative Cloud IDE built for the DevSync Challenge (InnoDev)
</h4>

## Architecture

Renkei is organized into a modular Next.js 16 + TypeScript frontend (`client/`) and a `uWebSockets.js` + Socket.IO backend (`server/`) with zero-friction local JSON persistence (`server/data/renkei-db.json`).

```
RENKEI/
├── client/                  # Next.js App Router + Monaco Editor + Tailwind CSS
│   └── src/
│       ├── app/             # Landing (/), Auth (/login, /register), Dashboard (/dashboard),
│       │                    # Invite (/invite/[token]), Cloud IDE (/workspace/[projectId]), Quick Room (/room/[roomId])
│       ├── components/
│       │   └── workspace/   # FileTree, CollaborationDrawer, ExecutionHistoryDrawer,
│       │                    # DebugPanel, GitPanel, EnvPanel, AiAssistantPanel, VoiceBar
│       └── lib/             # Typed REST API client (api.ts), Socket.IO client, constants
└── server/                  # uWebSockets.js HTTP REST API + Socket.IO Real-Time Server
    └── src/
        ├── db/              # Persistent store & seed data (store.ts, types.ts)
        ├── http/            # REST API router (router.ts)
        └── service/         # Auth, RBAC, Project/Files, Execution, Git, Env, Debug, AI, WebRTC
```

## Feature Checklist

### Basic Tier
- **User Authentication**: Registration, login, logout, HMAC-SHA256 JWT sessions, profile & editor preferences, plus 1-click Demo Login (`demo@renkei.dev` / `demo1234`).
- **Project Management**: Create, open, rename/configure, duplicate, and delete projects from `/dashboard`.
- **Browser-Based Code Editor**: Monaco Editor with multi-file tabs, unsaved/saved indicators, and `Ctrl+S` / `Cmd+S` shortcuts.
- **Syntax Highlighting & Multi-Language Support**: JavaScript, TypeScript, Python, C, C++, Java, Go, Rust, HTML, CSS, JSON, Markdown, SQL.
- **Code Execution**: Configurable Piston API execution with a safe local JS/TS VM sandbox and multi-language fallback runner.
- **Project Persistence**: Projects, nested files/folders, memberships, execution history, Git commits, and debug state persist across restarts.

### Advanced Tier
- **Collaborative Editing & Multi-User Workspaces**: Real-time document edits and shared project rooms via Socket.IO.
- **Live Cursor Tracking**: Remote cursor positions, selections, and colored collaborator name tags in Monaco.
- **Project Sharing & Collaboration Management**: Email/username invites, shareable invite links (`/invite/[token]`), online status, and member role management.
- **Integrated Terminal**: Interactive command prompt (`help`, `ls`, `run`, `env`, `git status`, `clear`) and live execution output stream.
- **File & Folder Management**: Nested tree with create, rename, drag-and-drop move, delete with confirmation, and real-time collaborator sync.
- **Execution History**: Filterable run history with duration, exit status, output inspection, and 1-click re-run.

### Mastermind Tier
- **Collaborative Debugging**: Shared Monaco breakpoint gutter, synced watch expressions, and runtime error/stack-trace diagnostics.
- **Git Version Control**: Branch creation/switching, staging/unstaging, commits, commit history/diffs, and GitHub integration.
- **Shared Development Environments**: Synced runtime versions, environment variables with secret masking for non-owners, and dependency manifest.
- **Real-Time Voice Communication**: WebRTC voice chat bar with mic mute/unmute, Push-to-Talk (PTT), speaker toggle, and live speaking indicator.
- **AI Coding Assistant**: Explain code, debug/fix, and generate snippets with copy/insert-into-editor actions (supports `OPENAI_API_KEY`, `GEMINI_API_KEY`, or deterministic local analyzer fallback).
- **Automated Code Suggestions**: On-demand smart refactor/snippet suggestions bar.
- **Team Permissions (RBAC)**: `OWNER`, `EDITOR`, `EXECUTOR`, and `VIEWER` roles enforced on both UI and server APIs/Socket events.

## Quick Start

### 1. Start the Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm run dev
```
The server starts on `http://localhost:3001` and automatically seeds demo user `demo@renkei.dev` (password `demo1234`) and a starter workspace.

### 2. Start the Frontend (`client/`)
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:3000` in your browser, click **Open Cloud Dashboard** or **Sign In / Demo**, and launch the **Renkei Starter Workspace**.

### Optional: Enable Full Containerized Multi-Language Execution (Piston)
Renkei includes a safe local JS/TS sandbox and fallback runner out of the box. To enable full containerized execution across 80+ languages via a self-hosted Piston instance:

```bash
# Clone Piston
git clone https://github.com/engineer-man/piston
cd piston

# Start the API
docker compose up -d api

# Install CLI dependencies
cd cli
npm install

# Install runtimes
node index.js ppman install python
node index.js ppman install node
node index.js ppman install typescript
node index.js ppman install java
```

Configure `PISTON_API_URL=http://localhost:2000/api/v2/execute` in both `server/.env` and `client/.env` (already pre-configured in `.env`). Once Piston is running, Renkei will execute code through your local Piston instance.
