# iTermux IDE

Minimalist iOS-oriented mobile IDE and smart CLI terminal (`opeclax-sandbox $`) designed with a crisp Vercel-style monochrome aesthetic (`100%` sharp square corners, thin `1px` borders, `zoom: 0.75` compact scale, and dark/light theme support).

## Key Features

- **Authentication & Access Control**
  - Entry login screen supporting **Gmail + Password** (`Đăng nhập` / `Đăng ký mới` with email verification), **GitHub App OAuth**, **Google Sign-In**, and **Offline Sandbox** mode.
  - Repository linking (**Liên kết Repo**) in the GitHub page stays locked until signed in via GitHub App.
- **Standalone App Pages**
  - **Terminal (`opeclax-sandbox $`)**: Tap anywhere on the black terminal surface to focus and trigger the virtual keyboard—no separate command bar. Supports `ls`, `cd`, `mkdir`, `cat`, `echo >`, `node`, `git status/clone/pull/push`, and `ai <task>`.
  - **Editor**: Syntax-highlighted mobile code editor with multi-file tabs, smart selection tools, and one-tap **LLM Code Auto-Completion** (`Complete` / `Tab`).
  - **Files**: Virtual file system manager for creating, renaming, running, and deleting files/folders.
  - **GitHub**: GitHub App sign-in, repository browser (including installation repositories), clone/pull into workspace, and commit & push directly to GitHub.
  - **Themes**: Per-language syntax palette editor and dark/light presets.
  - **Shortcuts**: Customizable iOS virtual-keyboard **Quick Toolbar** (`Tab`, `Esc`, `Ctrl`, `Alt`, `AI`, `{}`, `[]`, `<>`, `;`, arrows, and custom commands) anchored cleanly above the mobile keyboard via `visualViewport`.
- **Cloud Sync (Firebase Auth & Firestore)**
  - Real-time synchronization of workspace files, theme preferences, and custom quick shortcuts for verified Firebase accounts, with automatic local `localStorage` fallback.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Vite 8
- **Backend**: Node.js 22 + Express (`server.ts`)
- **AI**: `@google/genai` (server-side proxy endpoints `/api/ai/complete` and `/api/ai/cli`)
- **Persistence & Auth**: Firebase Authentication, Cloud Firestore (`firestore.rules`), GitHub App OAuth (`cookie-parser`, HMAC-signed HTTP-only session cookies)

## Environment Variables

Configure the variables listed in `.env.example` (never commit real secrets):

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Server-side Gemini API key for code completion and AI CLI suggestions. |
| `APP_URL` | Base URL where the server is hosted (used for OAuth callback redirects). |
| `GITHUB_CLIENT_ID` / `GITHUB_APP_CLIENT_ID` | GitHub App (or OAuth App) Client ID. |
| `GITHUB_CLIENT_SECRET` / `GITHUB_APP_CLIENT_SECRET` | GitHub App (or OAuth App) Client Secret. |
| `GITHUB_APP_SLUG` | *(Optional)* GitHub App slug to surface the repository installation permissions link. |

**GitHub App Authorization Callback URL:**
```text
<APP_URL>/auth/callback
```
*(Local development default: `http://localhost:3000/auth/callback`)*

**Firebase Authentication:**
- Enable **Email/Password** and **Google** sign-in providers in Firebase Console.
- Email/Password accounts require email verification before Firestore cloud sync activates (`isVerified()` in `firestore.rules`); unverified sessions continue seamlessly in local storage mode.

## Scripts & Local Development

```bash
# Install dependencies
npm install

# Start development server (Express + Vite on port 3000)
npm run dev

# Run unit tests (VFS, CLI engine, editor actions, language tokenizer, GitHub helpers)
npx tsx --test src/utils/ide.test.ts

# Type-check & lint
npm run lint

# Build production client bundle
npm run build

# Start production server
npm start
```

## Project Structure

```text
├── server.ts                  # Express server, GitHub App OAuth, GitHub repo APIs, Gemini proxy
├── server/
│   └── oauthHelpers.ts        # Pure GitHub App / repo input & path validation helpers
├── firestore.rules            # Firestore security rules (verified owner-scoped access)
├── firebase-blueprint.json    # Firestore schema blueprint
├── src/
│   ├── App.tsx                # Workspace shell, page routing, auth & sync orchestration
│   ├── components/            # LoginScreen, TerminalPane, CodeEditor, QuickToolbar, GitHubPage, etc.
│   ├── services/              # cloudSync.ts & aiIde.ts
│   ├── utils/                 # vfs.ts, cliEngine.ts, editorActions.ts, languages.ts, ide.test.ts
│   └── types/                 # ide.ts shared TypeScript types
├── .env.example               # Environment variable template
└── package.json
```
