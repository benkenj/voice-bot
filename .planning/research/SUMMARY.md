# Project Research Summary

**Project:** Voice-bot — Voice-first AI Japanese Language Tutor
**Domain:** Real-time streaming voice pipeline with persistent learner memory
**Researched:** 2026-03-02
**Confidence:** MEDIUM-HIGH

## Executive Summary

This is a real-time, cascading voice pipeline product: browser mic audio flows through STT (Deepgram Nova 3) → LLM (GPT-4) → TTS (ElevenLabs multilingual v2), with a hard 700ms time-to-first-audio requirement. The architecture is well-understood — every stage must stream; waiting for any stage to complete before starting the next is fatal to the latency target. The recommended stack is Node.js 22 + TypeScript + Fastify, with direct SDK calls to each service (no abstraction layers like LangChain or the OpenAI Realtime API). SQLite via better-sqlite3 + Drizzle ORM handles the learner model; Qdrant handles episodic vector memory.

The primary differentiator — and the feature that makes this product worth building — is persistent memory across sessions. No current competitor at the personal-tutor depth does this well. Praktika demonstrated a 24% Day-1 retention lift from their memory system; this project aims to go deeper. The memory layer (Qdrant for episodic vectors, SQLite for structured learner model) must be built second, after the voice pipeline is validated end-to-end, because retrieved context is meaningless if you cannot hear whether it improves the conversation.

The largest risks are latency budget violations (solved by sentence-boundary streaming from LLM to TTS, and a persistent ElevenLabs WebSocket per session) and pipeline state corruption (solved by a `SessionManager` state machine with explicit `isProcessing` guards). Japanese-specific risks include ASCII-only sentence boundary detection that misses `。？！`, and sycophancy/kanji output from GPT-4 that require defensive system prompt constraints from day one. The voice pipeline phase concentrates the highest density of both critical and minor pitfalls, and must be built before anything else.

## Key Findings

### Recommended Stack

The stack is chosen for direct SDK access and minimal abstraction. Fastify 5 + `@fastify/websocket` serves both HTTP and WebSocket on one port. The three AI services each have official Node/TypeScript SDKs with streaming support. SQLite (better-sqlite3 + Drizzle ORM) is appropriate for single-user use and can be swapped to PostgreSQL later without changing schema code. Qdrant (Docker) provides vector similarity search with a first-party TypeScript REST client. The OpenAI SDK's `text-embedding-3-small` model handles embeddings, eliminating any additional embedding library dependency.

**Core technologies:**
- Node.js 22 LTS — runtime; native WebSocket, streaming support, all target SDKs primary-supported
- TypeScript 5.9.x — prevents silent type errors at WebSocket and audio boundaries
- Fastify 5.7.x + `@fastify/websocket` 11.2.x — HTTP + WebSocket on one port; 3x faster than Express
- `@deepgram/sdk` 4.11.x — streaming STT; `listen.live()` with Nova 3; handles reconnect
- `openai` 6.25.x — streaming LLM; async iterable chunk stream piped to TTS
- `@elevenlabs/elevenlabs-js` 1.59.x — streaming TTS; WebSocket API; best JP/EN code-switching latency
- `drizzle-orm` 0.45.x + `better-sqlite3` 12.6.x — learner model store; dialect-agnostic schema for future PostgreSQL migration
- `@qdrant/js-client-rest` 1.17.x — episodic memory vector store; first-party TypeScript client
- React + Vite — browser voice UI; fast HMR; no Next.js (SSR overhead has no benefit here)
- Vitest 4.0.x — zero-config TypeScript testing; 10-20x faster than Jest in watch mode

**Critical version constraints:**
- `@fastify/websocket` v11 requires Fastify v5 — do not mix
- `drizzle-orm` and `drizzle-kit` must stay on matching minors
- `elevenlabs` package is `@elevenlabs/elevenlabs-js` — not the old community `elevenlabs-node` package

See `.planning/research/STACK.md` for full alternatives considered and what not to use.

### Expected Features

The voice pipeline is a prerequisite for everything else. All conversation features, memory features, and quality features depend on an end-to-end pipeline that meets the 700ms latency target.

**Must have (table stakes):**
- Voice input with auto-stop — push-to-talk acceptable for v1; VAD preferred long-term
- Response under 700ms to first audio — hard requirement; every architecture decision serves this
- Natural-sounding TTS — solved by ElevenLabs multilingual v2
- Beginner-calibrated code-switching — English-dominant with Japanese woven in; N5 level
- Consistent tutor persona — same voice, personality, memory across all sessions
- Recast-based error correction — not mid-turn interruption; keep conversation flow
- Live transcript display — shows Japanese text as tutor speaks
- Post-session summary written to learner model — enables next-session continuity

**Should have (differentiators):**
- Session-start memory retrieval (episodic + learner model) — THE differentiator from every competitor
- Tutor knows you personally — name, job, hobbies, prior conversation topics
- Mixed initiative conversation — tutor asks follow-ups and changes topics, not just responds
- Vocabulary exposure tracking with spaced reintroduction
- Richer post-session feedback — specific mistakes, suggested review

**Defer (v2+):**
- Adaptive curriculum planner — PROJECT.md explicitly defers this
- Kanji/writing support — different modality, large scope
- Formal/casual register switching — N5 uses polite form only
- JLPT test prep mode — wrong usage pattern for this product's strength
- Per-message memory retrieval — adds 300-500ms per turn, blows the latency budget

**Anti-features to actively avoid:**
- Gamification (streaks, XP) — optimizes for engagement not learning
- Rigid lesson structure — destroys the conversational feel that is the product's entire value
- Sycophantic praise — erodes learner trust; GPT-4 does this by default without constraints
- Multiple tutor personas — destroys continuity and relationship-building

See `.planning/research/FEATURES.md` for the full competitor analysis and MVP definition.

### Architecture Approach

The architecture is a session-scoped pipeline with a central `SessionManager` state machine (`IDLE | LISTENING | PROCESSING | SPEAKING`). Three independent bridge components — `SttBridge` (Deepgram), `LlmOrchestrator` (GPT-4), `TtsBridge` (ElevenLabs) — are stateless workers owned by the session. The memory layer (Qdrant + SQLite) is never on the hot path: it reads at session start and writes async post-session. Browser audio flows as binary PCM frames over WebSocket; all other communication uses JSON text frames with shared protocol types.

**Major components:**
1. `SessionManager` — per-connection state machine; prevents race conditions; owns all pipeline coordination
2. `SttBridge` — proxies raw PCM to Deepgram; emits `transcript` events on `speech_final=true` only
3. `LlmOrchestrator` — builds system prompt from memory + history; streams GPT-4 tokens; detects sentence boundaries; feeds TTS
4. `TtsBridge` — maintains persistent ElevenLabs WebSocket per session; queues sentences with `flush: true`; forwards audio chunks to browser
5. `ContextBuilder` — assembles system prompt from learner model + top-5 episodic memories at session start
6. `EpisodicStore` + `LearnerModel` — vector and relational memory; read-at-start, write-async-post-session
7. Browser `AudioWorklet` — captures mic; converts Float32 to Int16 PCM; streams binary frames over WebSocket
8. Browser `Playback` — schedules audio chunks with `AudioContext.currentTime` to prevent underruns

See `.planning/research/ARCHITECTURE.md` for full data flow diagrams, ElevenLabs WebSocket protocol, and Deepgram endpointing configuration.

### Critical Pitfalls

1. **Triggering LLM on `is_final` instead of `speech_final`** — results in concurrent duplicate LLM calls and overlapping audio. Use `speech_final=true` as the sole trigger; guard with `isProcessing` boolean in a `try/finally`. Phase 1.

2. **Waiting for full LLM response before starting TTS** — adds 1–3 seconds, making 700ms TTFA impossible. Feed sentence-boundary chunks to ElevenLabs as LLM tokens arrive. Phase 1.

3. **ASCII-only sentence boundary detection** — misses Japanese punctuation (`。？！…`); one massive TTS chunk causes 500–1500ms delay. Regex must include both ASCII and Japanese sentence-ending characters from day one. Phase 1.

4. **New ElevenLabs WebSocket per turn** — TLS handshake + auth + voice init adds 180–280ms per turn. One persistent WS per session; reuse across turns. Phase 1.

5. **Unbounded memory injection into system prompt** — as episodic store grows, 3000-token prompts add 400–600ms to LLM time-to-first-token. Cap at topK=5, ~500 token budget for memory section. Phase 2.

6. **Post-session memory write lost on tab close** — background job never runs. Write partial session records every 5 turns; drain pending jobs on SIGTERM. Phase 2.

7. **Barge-in leaving `isProcessing` stuck** — if LLM stream abort throws, session is dead. Always reset in `finally` block; add 10-second watchdog. Phase 3 (but `finally` pattern belongs in Phase 1).

See `.planning/research/PITFALLS.md` for the full phase-specific warning table and mitigation code examples.

## Implications for Roadmap

The research across all four files converges on the same four-phase ordering. This order is dependency-driven, not arbitrary.

### Phase 1: Streaming Pipeline Core

**Rationale:** Nothing else can be evaluated without a working end-to-end voice pipeline. Memory retrieval cannot be validated without hearing whether retrieved context changes the conversation. Tutor persona cannot be tuned without actually talking to the tutor. Every other phase depends on this.

**Delivers:** End-to-end voice conversation at <700ms TTFA, no persistent memory

**Addresses features from FEATURES.md:**
- Voice pipeline (VAD/PTT, STT, LLM, TTS)
- Code-switching calibration (system prompt, N5 level)
- Consistent tutor persona (system prompt with anti-sycophancy constraints)
- Recast-based error correction philosophy
- Live transcript display

**Avoids from PITFALLS.md:**
- `speech_final` guard (not `is_final`) — Pitfall 1
- Sentence-boundary streaming to TTS — Pitfall 2
- Japanese punctuation in sentence splitter (`。？！`) — Pitfall 3
- Persistent ElevenLabs WebSocket per session — Pitfall 5
- Float32 → Int16 PCM conversion in AudioWorklet — Pitfall 15
- Deepgram KeepAlive (8s interval) — Pitfall 11
- Audio playback queue scheduling with `AudioContext.currentTime` — Pitfall 7
- Kanji-free, romaji-free system prompt constraints — Pitfalls 16, 18

**Research flag:** Standard patterns, well-documented. No additional research needed before planning this phase. Deepgram, ElevenLabs, and OpenAI streaming patterns are verified against official docs.

### Phase 2: Memory Layer

**Rationale:** The learner model must exist before episodic memory retrieval adds value — retrieval relevance depends on knowing the learner's level. The memory layer is the product's primary differentiator. Build it second, against a working pipeline, so you can hear whether it works.

**Delivers:** Tutor remembers you across sessions; session-start context injection; post-session summary writes

**Addresses features from FEATURES.md:**
- Session-start memory retrieval (episodic + learner model)
- Tutor knows you personally
- Consistent tutor identity across sessions
- Post-session summary to learner model

**Uses from STACK.md:**
- `drizzle-orm` + `better-sqlite3` for learner model CRUD
- `@qdrant/js-client-rest` for episodic vector store
- OpenAI `text-embedding-3-small` for summary embeddings

**Implements from ARCHITECTURE.md:**
- `ContextBuilder` — parallel Postgres + pgvector retrieval at session start
- `EpisodicStore` — async post-session summary write + embedding insert
- `LearnerModel` — structured learner profile CRUD

**Avoids from PITFALLS.md:**
- Memory injection token budget (cap ~500 tokens, topK=5) — Pitfall 6
- Async post-session write (never on hot path) — Pattern 4
- Partial session record writes every 5 turns + SIGTERM drain — Pitfall 14

**Research flag:** May need deeper research on Qdrant HNSW index configuration and embedding token budgeting for the memory context injection. Architecture patterns are documented but implementation details have moderate complexity.

### Phase 3: Conversation Quality

**Rationale:** With a working pipeline and memory, the focus shifts to the quality of the conversation itself — barge-in, VAD, transcript polish, and tutor initiative. These features require a working pipeline and are hard to design in isolation.

**Delivers:** Natural conversation feel; barge-in support; VAD; refined tutor behavior

**Addresses features from FEATURES.md:**
- Voice input with auto-stop (VAD upgrade from PTT)
- Mixed initiative conversation (tutor-initiated topic changes)
- Conversation feels unscripted

**Avoids from PITFALLS.md:**
- Barge-in `isProcessing` stuck in `finally` — Pitfall 8
- VAD false triggers — start with PTT; add VAD with minimum utterance filtering — Pitfall 13
- Persona drift in long sessions (bounded history, ~15 turns) — Pitfall 12

**Research flag:** Standard patterns for barge-in and VAD are documented. VAD library (`@ricky0123/vad-web`) has MEDIUM confidence; validate empirically in this phase.

### Phase 4: Polish and Resilience

**Rationale:** The last phase hardens the system for daily use. Network drops, session timeouts, and error states are not visible until you use the app regularly. Build these after the core is validated.

**Delivers:** Production-stable behavior; graceful degradation on network issues

**Addresses features from FEATURES.md:**
- Reliability expected by users ("doesn't crash on network blip")

**Implements from ARCHITECTURE.md:**
- Deepgram reconnection with 5-second audio replay
- ElevenLabs connection health monitoring
- Session timeout and cleanup
- Error states displayed in UI

**Research flag:** Standard patterns, well-documented. No additional research needed.

### Phase Ordering Rationale

- **Pipeline first** (Phase 1) is the universal dependency — confirmed by FEATURES.md ("Voice pipeline is the foundation"), ARCHITECTURE.md ("Suggested Build Order"), and every critical pitfall in PITFALLS.md occurring in Phase 1.
- **Memory second** (Phase 2) is confirmed by FEATURES.md feature dependencies: "Learner model must exist before episodic memory adds value." The memory layer also cannot be heard to work without a live pipeline.
- **Conversation quality third** (Phase 3) requires both pipeline and memory to be meaningful. Barge-in behavior changes depending on what the tutor was saying; VAD quality is only evaluable in real use.
- **Polish last** (Phase 4) follows naturally — you cannot know what needs hardening until you have used the working system.
- The memory layer (Phase 2) is the decisive differentiator. Reaching it quickly matters. This argues against over-engineering Phase 1 — get it working correctly, not perfectly.

### Research Flags

Phases likely needing additional research during planning:
- **Phase 2:** Qdrant HNSW index configuration for the episodic store; token budgeting strategy for memory injection; conversation summarization prompt design (GPT-4o-mini vs GPT-4o tradeoff)
- **Phase 3:** VAD library behavior in practice (`@ricky0123/vad-web` is MEDIUM confidence); barge-in UX patterns need empirical tuning

Phases with standard patterns (skip `/gsd:research-phase`):
- **Phase 1:** All Deepgram, OpenAI, and ElevenLabs streaming patterns are verified against official docs. AudioWorklet PCM patterns are well-documented. Build directly from research.
- **Phase 4:** Reconnection and health monitoring patterns are standard Node.js patterns. No additional research needed.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified against npm registry; SDK patterns verified against official docs and GitHub |
| Features | MEDIUM | Competitor features verified across multiple sources; Japanese-specific and memory findings extrapolated from related domains |
| Architecture | MEDIUM-HIGH | Core pipeline patterns verified against official docs and multiple production sources; memory layer patterns from community consensus |
| Pitfalls | MEDIUM-HIGH | Core pipeline pitfalls HIGH (from official docs); Japanese STT/TTS specifics MEDIUM (training data patterns); WebSocket edge cases HIGH |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- **Japanese STT accuracy for N5 learner utterances:** Deepgram's handling of short, hesitant Japanese utterances from a beginner is MEDIUM confidence. Plan to validate empirically in Phase 1 and log `detected_language` on every transcript event.
- **ElevenLabs pitch accent quality:** Pitch accent for Japanese TTS is LOW confidence — documented as a known weakness. Accept for v1 (tolerable at N5 level); subjective evaluation during Phase 1.
- **VAD false trigger rate in practice:** `@ricky0123/vad-web` is MEDIUM confidence. Push-to-talk in Phase 1 avoids this risk; VAD evaluation deferred to Phase 3.
- **Memory retrieval topK tuning:** The cap of topK=5 and ~500 token budget are educated estimates. Adjust during Phase 2 based on observed system prompt lengths and LLM latency.
- **Conversation summary prompt design:** The post-session summarizer (GPT-4o-mini recommended for cost) needs prompt work. No research specifically covers summarization quality for Japanese conversation logs. Plan to iterate during Phase 2.

## Sources

### Primary (HIGH confidence)
- [Deepgram Live Streaming Docs](https://developers.deepgram.com/docs/live-streaming-audio) — `listen.live()`, nova-3, endpointing, UtteranceEnd
- [ElevenLabs WebSocket TTS API](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input) — WS protocol, `flush: true`, audio chunk format
- [ElevenLabs JS SDK GitHub](https://github.com/elevenlabs/elevenlabs-js) — `textToSpeech.stream()`, `eleven_multilingual_v2`
- [OpenAI Node SDK GitHub](https://github.com/openai/openai-node) — streaming `chat.completions.create`, embedding API
- [Fastify WebSocket plugin](https://github.com/fastify/fastify-websocket) — v11 requires Fastify v5
- [Drizzle ORM SQLite Docs](https://orm.drizzle.team/docs/get-started-sqlite) — better-sqlite3 integration, drizzle-kit
- [Web Audio API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioScheduledSourceNode/start) — scheduled playback
- [web.dev microphone capture](https://web.dev/patterns/media/microphone-process) — AudioWorklet PCM
- npm registry — all version numbers verified 2026-03-02
- [Duolingo Video Call Blog](https://blog.duolingo.com/video-call/) — competitor feature baseline
- [Praktika case study — OpenAI](https://openai.com/index/praktika/) — 24% Day-1 retention from memory system

### Secondary (MEDIUM confidence)
- [Deepgram JS SDK GitHub](https://github.com/deepgram/deepgram-js-sdk) — V4 API patterns
- [Qdrant JS client](https://github.com/qdrant/qdrant-js) — TypeScript REST client
- [ricky0123/vad](https://github.com/ricky0123/vad) — VAD library; ONNX Runtime Web
- [Speak App Review — LanguaTalk](https://languatalk.com/blog/speak-app-review/) — competitor analysis
- [DEV: I Built an AI Language Tutor](https://dev.to/pocket_linguist/i-built-an-ai-language-tutor-heres-what-i-learned-about-nlp-1656) — latency and pedagogy data
- [Code-Switching in Japanese Classroom — ResearchGate](https://www.researchgate.net/publication/340481014_Analysis_of_Code-Switching_in_Japanese_Language_Classroom) — code-switching patterns
- [Bytebase: Drizzle vs Prisma 2026](https://www.bytebase.com/blog/drizzle-vs-prisma/) — ORM selection rationale
- [Speakeasy: Vitest vs Jest](https://www.speakeasy.com/blog/vitest-vs-jest) — testing framework rationale
- [Stateful AI Tutor with Long-Term Memory — MarkTechPost](https://www.marktechpost.com/2026/02/15/a-coding-implementation-to-design-a-stateful-tutor-agent-with-long-term-memory-semantic-recall-and-adaptive-practice-generation/) — memory architecture patterns

### Tertiary (LOW confidence)
- [Best AI Language Apps 2026 — Talkio AI](https://www.talkio.ai/blog/best-ai-language-speaking-practice-apps-in-2026) — vendor-written; used for competitor list only
- ElevenLabs pitch accent quality for Japanese — subjective; verify empirically in Phase 1

---
*Research completed: 2026-03-02*
*Ready for roadmap: yes*
