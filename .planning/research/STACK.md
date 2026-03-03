# Stack Research

**Domain:** Voice-first AI language tutor (streaming audio pipeline, single-user, Node/TypeScript)
**Researched:** 2026-03-02
**Confidence:** HIGH (versions verified via npm registry; SDK patterns verified via official docs/GitHub)

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Node.js | 22 LTS | Runtime | LTS with native WebSocket, native SQLite module, first-class streaming support; all target SDKs (Deepgram, OpenAI, ElevenLabs) have primary Node support |
| TypeScript | 5.9.x | Language | Strict typing across the streaming pipeline prevents silent type errors at WebSocket/audio boundaries; required for confident refactoring |
| Fastify | 5.7.x | HTTP + WebSocket server | Route-based WebSocket support on the same port as REST; 3x faster than Express; first-class TypeScript types; built-in schema validation |
| `@fastify/websocket` | 11.2.x | WebSocket upgrade | Built on `ws`, integrates directly into Fastify routing; TypeScript-native; allows single network port for both HTTP and WS |
| `@deepgram/sdk` | 4.11.x | Streaming STT | Official Deepgram SDK; `listen.live()` opens a WebSocket to Deepgram with Nova 3; handles reconnect, events, binary audio forwarding |
| `openai` | 6.25.x | LLM (GPT-4o) | Official OpenAI SDK; `chat.completions.create({ stream: true })` yields async iterable chunks; pipe directly into TTS |
| `elevenlabs` (pkg: `@elevenlabs/elevenlabs-js`) | 1.59.x | Streaming TTS | Official ElevenLabs SDK; `textToSpeech.stream()` with `eleven_multilingual_v2` model; streams audio back as async iterable; lowest code-switching latency for JP/EN |
| `drizzle-orm` | 0.45.x | ORM (learner model DB) | SQL-close TypeScript ORM; zero runtime dependencies; 7.4kb; works with better-sqlite3 and PostgreSQL without changing schema code |
| `better-sqlite3` | 12.6.x | SQLite driver | Synchronous, fastest SQLite library for Node; appropriate for single-user where blocking is not a concern; simpler than async pg for this use case |
| `@qdrant/js-client-rest` | 1.17.x | Vector store client | REST client for Qdrant; strong TypeScript types; episodic memory retrieval with metadata filtering (time, topic, weak areas) |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@ricky0123/vad-web` | 0.0.30 | Browser VAD (voice activity detection) | Frontend: detect start/end of user speech to gate microphone streaming; uses Silero VAD via ONNX Runtime Web; only needed if implementing VAD mode (vs push-to-talk) |
| `tsx` | 4.21.x | TypeScript execution (dev) | Run `.ts` files directly in Node without compile step; faster DX than ts-node for scripts and dev server |
| `drizzle-kit` | 0.31.x | Schema migrations (dev) | Generate and run SQL migrations from Drizzle schema; `drizzle-kit generate` + `drizzle-kit migrate` |
| `@types/better-sqlite3` | 7.6.x | Types for better-sqlite3 | Required alongside better-sqlite3; provides full type coverage |
| `@types/node` | 22.x | Node.js types | Pin to major version matching your Node runtime |
| `vitest` | 4.0.x | Unit + integration testing | Native ESM/TypeScript with zero config; 10-20x faster than Jest in watch mode; `vi.fn()` for mocks; ideal for testing pipeline stages in isolation |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Vite + React | Frontend build + UI framework | For the browser voice UI; Vite provides fast HMR; React for managing recording state, transcript display, WebSocket lifecycle; do NOT use Next.js (server-rendering adds complexity with no benefit for this single-user local app) |
| `drizzle-kit` | Migration management | `drizzle-kit push` for dev (no migration files), `drizzle-kit generate` + `migrate` for prod |
| Qdrant (Docker) | Local vector store | Run `docker run -p 6333:6333 qdrant/qdrant` for local dev; no configuration needed; persists to `./qdrant_storage` |
| `dotenv` | Environment variable loading | Load `DEEPGRAM_API_KEY`, `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` from `.env` |

---

## Installation

```bash
# Core runtime
npm install fastify @fastify/websocket @deepgram/sdk openai elevenlabs drizzle-orm better-sqlite3 @qdrant/js-client-rest dotenv

# Frontend (separate package.json or monorepo workspace)
npm install react react-dom @ricky0123/vad-web

# Dev dependencies
npm install -D typescript tsx drizzle-kit vitest @types/node @types/better-sqlite3 @vitejs/plugin-react vite
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Fastify + `@fastify/websocket` | Raw `ws` library | If you need zero HTTP overhead and only serve WebSocket connections; ws is the underlying engine, so performance is identical |
| Fastify + `@fastify/websocket` | Socket.IO | Only if you need rooms, namespaces, or automatic fallback to long-polling; Socket.IO's overhead is not justified for a direct WS pipeline |
| `better-sqlite3` | PostgreSQL + `pg` | Switch to PostgreSQL when: (a) moving to multi-user, (b) adding pgvector instead of Qdrant, or (c) deploying to a cloud environment |
| Qdrant | pgvector | Use pgvector if you've already chosen PostgreSQL for the learner model and want to eliminate a second database process; operational simplicity wins over performance at this scale |
| Qdrant | ChromaDB | ChromaDB is Python-native; its Node.js client is community-maintained and lagged in features as of 2025; Qdrant has a first-party TypeScript client |
| Drizzle ORM | Prisma | Prisma's DX advantage matters for teams; Drizzle is lighter, closer to SQL, and more predictable for a solo TypeScript project; Prisma adds code generation overhead |
| Vitest | Jest | Jest requires Babel or ts-jest config for TypeScript + ESM; Vitest is zero-config and 10x faster in watch mode for this project's test style |
| React + Vite | Next.js | Next.js SSR/SSG complexity is wasted on a local single-user voice UI; Vite's dev server starts instantly and requires no framework-specific conventions |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| OpenAI Realtime API | Locks you to OpenAI TTS voices; English/Japanese code-switching quality is inferior to ElevenLabs multilingual v2; you lose control over the STT/TTS pipeline stages | Modular pipeline: Deepgram Nova 3 → GPT-4o → ElevenLabs |
| `ts-node` | Requires CommonJS/ESM interop workarounds; slower than tsx; project is abandoned relative to tsx in 2025 | `tsx` |
| `socket.io` | Unnecessary abstraction layer over WebSocket; adds reconnection/polling fallback logic the pipeline doesn't need; heavier bundle | `@fastify/websocket` (raw ws-based) |
| `langchain` (JS) | Heavy abstraction that hides latency hot spots; the streaming pipeline needs explicit control over when each stage flushes; LangChain's streaming API is not optimized for real-time audio pipelining | Direct SDK calls: `@deepgram/sdk`, `openai`, `elevenlabs` |
| ChromaDB (Node.js client) | Python-native; Node.js client is community-maintained and feature-incomplete relative to the Python version; poor TypeScript types | Qdrant with `@qdrant/js-client-rest` |
| TypeORM or Sequelize | Both require decorator metadata or verbose mapping; neither offers the TypeScript inference quality of Drizzle in 2025; TypeORM has known issues with modern ESM | `drizzle-orm` |

---

## Stack Patterns by Variant

**If switching from SQLite to PostgreSQL later (multi-user or cloud deployment):**
- Swap `better-sqlite3` for `pg` (`npm install pg @types/pg`)
- Change Drizzle config: `dialect: 'postgresql'` and update connection URL
- Schema definitions remain unchanged — Drizzle is dialect-agnostic for standard column types
- Consider replacing Qdrant with pgvector (`pgvector` npm package) to reduce infrastructure to a single Postgres instance

**If latency benchmarks show ElevenLabs time-to-first-audio > 700ms:**
- Try `optimizeStreamingLatency: 4` in ElevenLabs `textToSpeech.stream()` options
- Profile whether the bottleneck is LLM token generation (solution: shorter initial system prompt, stream first token ASAP) vs TTS (solution: flush smaller text chunks earlier)
- Do not switch TTS provider without re-evaluating JP/EN code-switching quality

**If push-to-talk is acceptable (vs VAD):**
- Drop `@ricky0123/vad-web` entirely; simpler browser recording with `MediaRecorder` API directly
- VAD adds ONNX model load time (~200ms); push-to-talk eliminates this on first session

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `drizzle-orm@0.45.x` | `better-sqlite3@12.x`, `drizzle-kit@0.31.x` | Must keep drizzle-orm and drizzle-kit on matching minor; check release notes on upgrade |
| `@fastify/websocket@11.x` | `fastify@5.x` | @fastify/websocket v11 requires Fastify v5; do not use v10 with Fastify v5 |
| `@deepgram/sdk@4.x` | Node.js 18+ | V4 is the current major; do not use V3 (different event API, no nova-3 default) |
| `elevenlabs@1.59.x` (pkg: `@elevenlabs/elevenlabs-js`) | Node.js 18+ | Package name changed from `elevenlabs-node` (community) to `@elevenlabs/elevenlabs-js` (official); do not use the community package |
| `vitest@4.x` | `typescript@5.x`, Node.js 22 | Vitest v4 drops Node 18 support; pin to Node 20+ if using Vitest v4 |

---

## Embedding Model

For episodic memory stored in Qdrant, generate embeddings via the OpenAI SDK (already a dependency):

```typescript
const response = await openai.embeddings.create({
  model: 'text-embedding-3-small',  // 1536 dimensions, $0.02/1M tokens
  input: conversationSummary,
});
const vector = response.data[0].embedding;
```

`text-embedding-3-small` is sufficient for semantic retrieval over conversation summaries. It is 5x cheaper than `text-embedding-3-large` with negligible quality difference at this scale (hundreds to low thousands of summaries). No additional embedding library needed.

---

## Sources

- npm registry (`npm show <pkg> version`) — version numbers for all packages (verified 2026-03-02)
- [Deepgram JS SDK GitHub](https://github.com/deepgram/deepgram-js-sdk) — V4 API, `listen.live()`, nova-3 model (MEDIUM confidence: GitHub README)
- [Deepgram Live Streaming Docs](https://developers.deepgram.com/docs/live-streaming-audio) — `createClient()`, `listen.live()`, nova-3 as latest model (HIGH confidence: official docs)
- [ElevenLabs JS SDK GitHub](https://github.com/elevenlabs/elevenlabs-js) — v2.37.0 (Feb 2026), `textToSpeech.stream()`, `eleven_multilingual_v2` model ID (HIGH confidence: official release)
- [ElevenLabs Streaming Docs](https://elevenlabs.io/docs/developer-guides/how-to-use-tts-with-streaming) — streaming API pattern (HIGH confidence: official docs)
- [OpenAI Node SDK GitHub](https://github.com/openai/openai-node) — streaming `chat.completions.create` pattern (HIGH confidence: official)
- [OpenAI Embeddings Docs](https://platform.openai.com/docs/guides/embeddings) — `text-embedding-3-small`, 1536 dims (HIGH confidence: official)
- [Drizzle ORM SQLite Docs](https://orm.drizzle.team/docs/get-started-sqlite) — better-sqlite3 integration, drizzle-kit migrations (HIGH confidence: official)
- [Qdrant JS client](https://github.com/qdrant/qdrant-js) — TypeScript REST client (MEDIUM confidence: official GitHub)
- [Fastify WebSocket plugin](https://github.com/fastify/fastify-websocket) — v11 requires Fastify v5 (HIGH confidence: official npm/GitHub)
- [ricky0123/vad](https://github.com/ricky0123/vad) — `@ricky0123/vad-web@0.0.30`, Silero VAD, ONNX Runtime Web (MEDIUM confidence: official GitHub)
- Bytebase: [Drizzle vs Prisma 2026](https://www.bytebase.com/blog/drizzle-vs-prisma/) — ORM comparison rationale (MEDIUM confidence: third-party, well-researched)
- Speakeasy: [Vitest vs Jest](https://www.speakeasy.com/blog/vitest-vs-jest) — TypeScript/ESM testing comparison (MEDIUM confidence: multiple corroborating sources)
- pgvector vs Qdrant: [Instaclustr comparison](https://www.instaclustr.com/education/vector-database/pgvector-vs-qdrant-5-key-differences-and-how-to-choose/) — single-DB simplicity rationale for pgvector (MEDIUM confidence)

---

*Stack research for: Voice-first Japanese language tutor (streaming audio pipeline)*
*Researched: 2026-03-02*
