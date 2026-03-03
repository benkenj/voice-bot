---
phase: 01-streaming-pipeline-persona-foundation
plan: 01
subsystem: infra
tags: [pnpm, monorepo, fastify, react, vite, tailwind, zod, websocket, typescript]

requires: []
provides:
  - pnpm monorepo with shared/server/client workspace packages
  - WebSocket message protocol (ClientMessage, ServerMessage zod schemas)
  - SessionState type for pipeline state machine
  - Shared constants (voice ID, sample rates, timeouts)
  - Fastify server with WebSocket and CORS on :3001
  - React 19 + Vite + Tailwind CSS v4 client on :5173
  - Zod-validated env config for API keys
affects: [01-02, 01-03, 01-04, 01-05, 01-06]

tech-stack:
  added: [pnpm, typescript, fastify, "@fastify/websocket", "@fastify/cors", react, react-dom, vite, "@vitejs/plugin-react", tailwindcss, "@tailwindcss/vite", zod, dotenv, tsx, vitest, openai, "@deepgram/sdk", ws]
  patterns: [pnpm-workspace, workspace-protocol-imports, zod-discriminated-unions, esm-modules]

key-files:
  created:
    - pnpm-workspace.yaml
    - package.json
    - tsconfig.base.json
    - packages/shared/src/types.ts
    - packages/shared/src/constants.ts
    - packages/server/src/index.ts
    - packages/server/src/env.ts
    - packages/client/src/main.tsx
    - packages/client/src/App.tsx
    - packages/client/src/index.css
    - packages/client/vite.config.ts
    - packages/client/index.html
    - .env.example
    - .gitignore
  modified: []

key-decisions:
  - "Server does not import env.ts at startup to avoid failing without .env during development"
  - "Shared package exports raw .ts files (not compiled) since both consumers use bundlers/tsx"
  - "zod is both a dependency and devDependency in shared to support both runtime and typecheck"

patterns-established:
  - "Workspace imports: from '@voice-bot/shared/types' and '@voice-bot/shared/constants'"
  - "Zod discriminated unions for all WebSocket JSON messages"
  - "ESM throughout: type=module in all package.json"

requirements-completed: [VOICE-01, UI-01]

duration: 2min
completed: 2026-03-03
---

# Phase 1 Plan 01: Monorepo Scaffold Summary

**pnpm monorepo with zod WebSocket protocol, Fastify server on :3001, React+Vite+Tailwind client on :5173**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-03T03:24:07Z
- **Completed:** 2026-03-03T03:26:42Z
- **Tasks:** 2
- **Files modified:** 21

## Accomplishments
- Complete pnpm workspace monorepo with shared, server, and client packages
- WebSocket message protocol defined with zod discriminated unions (4 client messages, 8 server messages)
- Fastify server boots with CORS, WebSocket, and /health endpoint
- React 19 client with Tailwind CSS v4 dark theme and workspace import of shared types

## Task Commits

Each task was committed atomically:

1. **Task 1: Create monorepo structure with all packages and dependencies** - `c0d8456` (feat)
2. **Task 2: Define shared types, env config, and bootstrap server and client shells** - `73aa7d4` (feat)

## Files Created/Modified
- `pnpm-workspace.yaml` - Workspace definition
- `package.json` - Root scripts (dev, build, test, typecheck)
- `tsconfig.base.json` - Shared TS config (ES2022, Node16, strict)
- `packages/shared/src/types.ts` - WebSocket message protocol with zod schemas
- `packages/shared/src/constants.ts` - Voice ID, sample rates, timeouts
- `packages/server/src/index.ts` - Fastify with CORS, WebSocket, /health
- `packages/server/src/env.ts` - Zod-validated env config
- `packages/client/src/main.tsx` - React 19 createRoot
- `packages/client/src/App.tsx` - Shell component importing SessionState from shared
- `packages/client/src/index.css` - Tailwind v4 with dark background
- `packages/client/vite.config.ts` - React plugin, Tailwind plugin, /ws proxy
- `packages/client/index.html` - HTML shell
- `.env.example` - API key placeholders
- `.gitignore` - node_modules, dist, .env, tsbuildinfo

## Decisions Made
- Server index.ts does not import env.ts at startup so it can boot without a .env file during early development. env.ts will be imported by session handler in plan 02.
- Shared package exports raw .ts source files rather than compiled JS since both server (tsx) and client (vite) handle TypeScript directly.
- zod placed in both dependencies and devDependencies in shared because it is needed at runtime for message validation and at build time for type inference.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- pnpm not installed globally; resolved via `corepack enable && corepack prepare pnpm@9.15.4`

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Monorepo fully scaffolded, all packages install and typecheck
- Plan 02 can add WebSocket session handler, AudioWorklet, and state machine
- Plans 03-05 can import shared types and add server-side pipeline stages
- Plan 06 can build on client shell for playback UI and live transcript

## Self-Check: PASSED

- All 14 created files verified present on disk
- Commit c0d8456 verified in git log
- Commit 73aa7d4 verified in git log
- `pnpm typecheck` passes across all 3 packages
- `curl localhost:3001/health` returns `{"status":"ok"}`

---
*Phase: 01-streaming-pipeline-persona-foundation*
*Completed: 2026-03-03*
