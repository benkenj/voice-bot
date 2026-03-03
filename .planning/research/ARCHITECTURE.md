# Architecture Research

**Domain:** Voice-first AI language tutor (STT → LLM → TTS streaming pipeline)
**Researched:** 2026-03-02
**Confidence:** MEDIUM-HIGH (core pipeline patterns verified against official docs and multiple production sources; memory layer patterns verified against community consensus)

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                            Browser (Frontend)                            │
│                                                                          │
│  ┌─────────────────┐   ┌──────────────────┐   ┌──────────────────────┐  │
│  │  Mic Capture    │   │  Audio Playback  │   │   Transcript UI      │  │
│  │  (AudioWorklet) │   │  (Web Audio API) │   │   (live display)     │  │
│  └────────┬────────┘   └────────▲─────────┘   └──────────▲───────────┘  │
│           │ PCM binary frames   │ base64 audio            │ transcript   │
│           │ over WebSocket      │ chunks                  │ events       │
└───────────┼─────────────────────┼─────────────────────────┼─────────────┘
            │                     │                         │
            ▼                     │                         │
┌─────────────────────────────────────────────────────────────────────────┐
│                         Node.js Server                                   │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                      Session Manager                              │   │
│  │  state: IDLE | LISTENING | PROCESSING | SPEAKING                 │   │
│  │  owns: STT socket, LLM stream, TTS socket, conversation history  │   │
│  └──────┬──────────────────────────────────────────────────┬────────┘   │
│         │                                                  │            │
│  ┌──────▼──────┐   ┌────────────────────┐   ┌─────────────▼──────────┐  │
│  │ STT Bridge  │   │   LLM Orchestrator │   │     TTS Bridge         │  │
│  │ (Deepgram)  │──▶│   (OpenAI GPT-4)   │──▶│  (ElevenLabs WS)      │  │
│  └─────────────┘   └────────────────────┘   └────────────────────────┘  │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐  │
│  │                     Memory Services                                │  │
│  │  ┌──────────────────┐           ┌─────────────────────────────┐   │  │
│  │  │  Learner Model   │           │   Episodic Memory           │   │  │
│  │  │  (Postgres CRUD) │           │   (pgvector similarity)     │   │  │
│  │  └──────────────────┘           └─────────────────────────────┘   │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
            │                     │                         │
┌───────────┼─────────────────────┼─────────────────────────┼─────────────┐
│           ▼                     ▼                         ▼             │
│  ┌──────────────┐    ┌──────────────────┐    ┌─────────────────────┐   │
│  │  Deepgram    │    │   OpenAI API     │    │   ElevenLabs API    │   │
│  │  Nova-3 WS   │    │   GPT-4 stream   │    │   Multilingual v2   │   │
│  └──────────────┘    └──────────────────┘    └─────────────────────┘   │
│                         External APIs                                    │
└─────────────────────────────────────────────────────────────────────────┘
            │
┌───────────▼──────────────────────────────────────────────┐
│                      Postgres + pgvector                   │
│   learner_profile | vocabulary | sessions | embeddings    │
└───────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| Mic Capture | Capture mic audio, convert Float32 → Int16 PCM, send binary WebSocket frames | AudioWorklet running off main thread |
| Audio Playback | Receive base64 audio chunks, decode, queue for smooth playback | Web Audio API AudioContext + queue |
| Session Manager | Owns per-connection state machine (IDLE/LISTENING/PROCESSING/SPEAKING); coordinates pipeline stages; prevents race conditions | Node.js class instantiated per WS connection |
| STT Bridge | Proxy raw PCM to Deepgram over upstream WebSocket; emit `transcript` events on `speech_final=true` or `UtteranceEnd` | Deepgram JS SDK `listen.live()` |
| LLM Orchestrator | Build system prompt (personality + retrieved memories + learner model); stream GPT-4 tokens; detect sentence boundaries; feed TTS Bridge | OpenAI streaming SDK |
| TTS Bridge | Accept text sentences; maintain ElevenLabs WS connection; send text with `flush:true`; forward audio chunks back to browser | ElevenLabs WebSocket API |
| Memory Services | (a) Load learner profile + retrieve relevant episodic memories at session start; (b) async post-session write of summary + learner model update | Postgres + pgvector, queued job |
| Learner Model | Structured record: level, vocab studied, session count, last seen | Postgres table, simple CRUD |
| Episodic Memory | Conversation summaries as vector embeddings, queried by semantic similarity | pgvector, cosine similarity |

---

## Recommended Project Structure

```
src/
├── server/
│   ├── index.ts               # Express + WebSocket server startup
│   ├── session/
│   │   ├── SessionManager.ts  # State machine, pipeline orchestration
│   │   ├── SessionState.ts    # State enum + transitions
│   │   └── types.ts           # Session-scoped TypeScript types
│   ├── pipeline/
│   │   ├── SttBridge.ts       # Deepgram streaming bridge
│   │   ├── LlmOrchestrator.ts # GPT-4 streaming + sentence splitting
│   │   └── TtsBridge.ts       # ElevenLabs WebSocket bridge
│   ├── memory/
│   │   ├── LearnerModel.ts    # Postgres learner profile CRUD
│   │   ├── EpisodicStore.ts   # pgvector similarity search + writes
│   │   └── ContextBuilder.ts  # Assemble system prompt from memory
│   └── db/
│       ├── client.ts          # Postgres connection pool
│       └── migrations/        # SQL migration files
├── frontend/
│   ├── index.html
│   ├── main.ts                # WebSocket client, state management
│   ├── audio/
│   │   ├── MicCapture.ts      # AudioWorklet bootstrap
│   │   ├── worklet.ts         # AudioWorkletProcessor (PCM conversion)
│   │   └── Playback.ts        # Audio chunk queue + Web Audio playback
│   └── ui/
│       └── Transcript.ts      # Live transcript display
├── shared/
│   └── protocol.ts            # WS message type definitions (shared client/server)
└── tests/
    ├── pipeline/              # Unit tests per pipeline stage
    └── integration/           # End-to-end session flow tests
```

### Structure Rationale

- **session/**: State machine lives here, not inside pipeline components. Pipeline components are stateless workers; Session owns the conversation.
- **pipeline/**: Three independent bridge files, each wrapping one external service. Swappable without touching other stages.
- **memory/**: Decoupled from the hot path. Called at session start and after session end, never mid-conversation.
- **shared/**: Protocol types prevent message shape drift between browser and server.

---

## Architectural Patterns

### Pattern 1: Session State Machine

**What:** A per-connection object tracking exactly one of four states: `IDLE`, `LISTENING`, `PROCESSING`, `SPEAKING`. State transitions are explicit; only valid transitions are allowed.

**When to use:** Every voice conversation — without this, barge-in events, duplicate transcripts, and stale audio buffers cause cascading bugs.

**Trade-offs:** Adds a small layer of indirection but prevents the most common class of runtime failures in voice pipelines (race conditions).

**Example:**
```typescript
type SessionState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING';

class SessionManager {
  private state: SessionState = 'IDLE';
  private isProcessing = false; // guard against duplicate LLM calls

  async onTranscript(text: string) {
    if (this.isProcessing) return; // drop duplicate finals during same turn
    this.isProcessing = true;
    this.state = 'PROCESSING';
    try {
      await this.llmOrchestrator.respond(text);
    } finally {
      this.isProcessing = false;
      this.state = 'LISTENING';
    }
  }

  onBargeIn() {
    // User spoke while bot was speaking
    this.ttsBridge.flush();       // cancel queued audio
    this.state = 'LISTENING';
  }
}
```

### Pattern 2: Sentence-Boundary TTS Feeding

**What:** LLM tokens stream in; accumulate them until a sentence boundary (`.`, `?`, `!`, `—`) is reached, then send that sentence to the TTS WebSocket with `flush: true`. Don't wait for the full LLM response.

**When to use:** Always, for the latency target. Waiting for the complete LLM response before starting TTS adds 500–1500ms.

**Trade-offs:** Sentence chunking adds ~50–100ms over character-by-character feeding, but produces more natural prosody. ElevenLabs' `chunk_length_schedule` default (`[120, 160, 250, 290]`) already handles this; sending sentence-sized chunks aligns well with that schedule.

**Example:**
```typescript
class LlmOrchestrator {
  private buffer = '';

  async streamResponse(userText: string) {
    const stream = await openai.chat.completions.stream({
      model: 'gpt-4',
      messages: this.buildMessages(userText),
      stream: true,
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content ?? '';
      this.buffer += token;

      // Sentence boundary detected
      if (/[.?!—]/.test(token)) {
        const sentence = this.buffer.trim();
        this.buffer = '';
        await this.ttsBridge.sendSentence(sentence);
      }
    }

    // Flush any trailing content
    if (this.buffer.trim()) {
      await this.ttsBridge.sendSentence(this.buffer.trim(), { flush: true });
      this.buffer = '';
    }
  }
}
```

### Pattern 3: Memory Context Injection at Session Start

**What:** Before the first conversation turn, retrieve the learner profile from Postgres and run a pgvector similarity search to fetch the top-K episodic memories most relevant to the current session. Assemble these into the system prompt. Do not retrieve again mid-session (v1).

**When to use:** Every session start. Keep this on the hot path only at session init — it's a one-time cost of ~100–300ms that happens before the user speaks.

**Trade-offs:** Retrieval at session start only means the system prompt doesn't adapt mid-conversation; acceptable for v1. Per-message retrieval would add latency to every turn.

**Example:**
```typescript
class ContextBuilder {
  async buildSystemPrompt(learnerId: string): Promise<string> {
    const [learner, memories] = await Promise.all([
      this.learnerModel.get(learnerId),
      this.episodicStore.retrieve(learnerId, { topK: 5 }),
    ]);

    return `
You are Hana, a warm Japanese tutor. The learner is at JLPT ${learner.level}.

## Learner Profile
Vocabulary studied: ${learner.vocabularyCount} words
Sessions completed: ${learner.sessionCount}
Last session: ${learner.lastSessionAt}

## Recent Memory
${memories.map(m => `- ${m.summary}`).join('\n')}

## Teaching Style
Speak mostly in English with Japanese woven in naturally...
    `.trim();
  }
}
```

### Pattern 4: Async Post-Session Memory Update

**What:** After a session ends (connection close or explicit end), queue a background job that summarizes the conversation and updates the learner model. This must NOT block the conversation pipeline.

**When to use:** Always. Running this synchronously on the hot path would add 2–5 seconds to session teardown and risk partial writes if the connection drops.

**Trade-offs:** Async means the first few seconds of a new session may use slightly stale memories if the user immediately reconnects. Acceptable for single-user daily use.

**Example:**
```typescript
// Called on WebSocket 'close' event — fire and forget
async function schedulePostSessionUpdate(sessionId: string, transcript: Message[]) {
  setImmediate(async () => {
    const summary = await generateConversationSummary(transcript);
    const embedding = await embed(summary);
    await episodicStore.insert({ sessionId, summary, embedding });
    await learnerModel.updateAfterSession(sessionId, transcript);
  });
}
```

---

## Data Flow

### Conversation Turn Flow (Hot Path)

```
User speaks
    │
    ▼
[Browser: AudioWorklet]
  Float32 PCM → Int16 PCM → binary WebSocket frame
    │
    ▼ (WS binary frame)
[Server: STT Bridge]
  Raw PCM → Deepgram upstream WS → Deepgram Nova-3
  Deepgram → interim results (discarded or shown in UI)
  Deepgram → speech_final=true OR UtteranceEnd event
    │
    ▼ (transcript text)
[Server: Session Manager]
  Guard: if isProcessing → drop (duplicate final prevention)
  State: LISTENING → PROCESSING
    │
    ▼
[Server: LLM Orchestrator]
  Build messages: system prompt (pre-built) + history + user text
  OpenAI GPT-4 streaming → token stream
  Accumulate tokens until sentence boundary
    │ (per sentence, ~50–200ms after LLM first token)
    ▼
[Server: TTS Bridge]
  Send sentence to ElevenLabs WS with flush:true
  ElevenLabs → base64 audio chunks
    │
    ▼ (WS text frame: { type: 'audio', data: base64 })
[Browser: Audio Playback]
  Decode base64 → AudioBuffer → enqueue
  Play continuously as chunks arrive
  State: SPEAKING
    │
  [Browser: Transcript UI]
  Simultaneously display transcript events sent alongside audio
```

### Barge-In / Interruption Flow

```
User speaks while bot is playing audio
    │
    ▼
[Browser: VAD detects speech start]
  Send { type: 'barge_in' } over WS
    │
    ▼
[Server: Session Manager]
  ttsBridge.cancel()     — stop sending sentences to ElevenLabs
  ttsBridge.flushQueue() — discard buffered audio waiting to send
  llmOrchestrator.abort() — cancel in-flight OpenAI stream
  State: SPEAKING → LISTENING
    │
[Browser]
  Stop audio playback immediately
  Resume listening
```

### Session Start Flow (Memory Retrieval)

```
Browser connects WebSocket
    │
    ▼
[Server: Session Manager onConnect()]
  Parallel:
    ├── LearnerModel.get(userId)          ~10–30ms Postgres query
    └── EpisodicStore.retrieve(userId)    ~50–150ms pgvector search
    │
    ▼ (when both resolve)
  ContextBuilder.buildSystemPrompt()     ~5ms string assembly
  Store systemPrompt on session instance
  Send { type: 'ready' } to browser
    │
    ▼
[Browser]
  Show "connected" state, enable mic
```

### Post-Session Flow (Async Memory Update)

```
User closes browser / session ends
    │
    ▼
[Server: WS 'close' event]
  setImmediate() → background job
    ├── Summarize conversation with GPT-4o-mini    ~500ms (non-blocking)
    ├── Generate embedding of summary              ~100ms
    ├── Insert into episodic_memories              ~10ms
    └── Update learner_profile (vocab, session count) ~10ms
```

---

## Deepgram End-of-Speech Detection (MEDIUM confidence, verified against official docs)

Deepgram fires three relevant events on its streaming WebSocket. The recommended handling pattern:

```
speech_final=true  → Treat as "user finished utterance" — trigger LLM immediately.
                     May be followed by UtteranceEnd which can be ignored.

UtteranceEnd       → Fallback trigger if no speech_final was received.
                     Use if you want to catch cases where silence gap triggers
                     before a final transcript arrives.

is_final=true      → Transcript chunk is finalized; accumulate for history.
                     Does NOT mean user stopped speaking.
```

Recommended config:
- `endpointing=300` — 300ms silence to trigger endpoint (default 10ms is too aggressive)
- `interim_results=true` — required for UtteranceEnd and real-time transcript display
- `utterance_end_ms=1000` — backup trigger after 1s of silence with no speech_final

---

## ElevenLabs WebSocket TTS Protocol (HIGH confidence, verified against official docs)

```
Connection init:  { "text": " " }
Send sentence:    { "text": "Hello, how are you? ", "flush": true }
Close:            { "text": "" }

Response events:
  AudioOutput:   { "audio": "<base64 mp3>", "isFinal": false }
  FinalOutput:   { "isFinal": true }
```

Key tuning: `chunk_length_schedule` defaults to `[120, 160, 250, 290]` characters. For <700ms time-to-first-audio target, set to `[50, 100, 150, 200]` — this sacrifices some audio quality consistency for speed. Combined with sentence-boundary feeding (which naturally produces 50–200 char chunks), the default may already be fast enough. Measure before tuning.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Deepgram Nova-3 | Persistent upstream WebSocket per session (Deepgram JS SDK `listen.live()`) | Send KeepAlive every 20s; reconnect with 5s audio replay on drop |
| OpenAI GPT-4 | Per-turn streaming request (OpenAI SDK `stream: true`) | New request per turn; session history maintained in-memory as messages array |
| ElevenLabs multilingual v2 | Persistent WebSocket per session (`wss://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream-input`) | Reuse connection across turns; reconnect on drop |
| Postgres + pgvector | Connection pool (pg or Drizzle) | Read at session start; write async post-session |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Browser ↔ Server | Single WebSocket; binary frames = audio PCM; text frames = JSON protocol messages | Define shared `protocol.ts` types for both |
| STT Bridge → Session Manager | EventEmitter `transcript` event | Decouples Deepgram lifecycle from session logic |
| LLM Orchestrator → TTS Bridge | Direct method call `sendSentence(text)` | Synchronous sentence handoff; TTS bridge manages its own queue |
| Session Manager → Memory Services | Async function call at init; fire-and-forget at close | Never await memory on hot path |

---

## Anti-Patterns

### Anti-Pattern 1: Waiting for Complete LLM Response Before Starting TTS

**What people do:** Collect all GPT-4 streaming tokens, then send the full response to TTS as a single string.

**Why it's wrong:** GPT-4 time-to-complete is 1–3 seconds for typical conversational turns. This adds that entire duration to the latency before the user hears anything, making the 700ms TTFA target impossible.

**Do this instead:** Feed sentence-boundary-delimited chunks to ElevenLabs as they arrive from the token stream. First audio can play 300–500ms after the first LLM token.

### Anti-Pattern 2: No isProcessing Guard

**What people do:** Trigger LLM on every `is_final=true` transcript event.

**Why it's wrong:** Deepgram can emit multiple `is_final` events for the same utterance. Without a guard, you fire multiple concurrent LLM calls that race each other and produce overlapping audio.

**Do this instead:** Set `isProcessing = true` at the start of LLM processing, reset on completion. Drop any transcript events that arrive while processing.

### Anti-Pattern 3: Blocking Session Start on Memory Retrieval

**What people do:** Await memory retrieval before establishing the session, causing the browser to wait before even getting a "connected" signal.

**Why it's wrong:** pgvector similarity search takes 50–150ms; Postgres round trips add more. Users experience a dead connection while waiting.

**Do this instead:** Show the browser a "connecting" state immediately. Run memory retrieval in parallel, then signal ready when complete. Or accept that the first 150–300ms of the session setup includes retrieval — it's invisible if the browser shows a loading indicator.

### Anti-Pattern 4: Sending Float32 Audio to Deepgram

**What people do:** Stream browser mic audio directly without converting from Float32 to Int16 PCM.

**Why it's wrong:** Deepgram expects linear16 (Int16 PCM). Float32 produces garbage transcriptions.

**Do this instead:** Convert in the AudioWorklet processor before sending: `Math.floor(sample * 32767)` clamped to `[-32768, 32767]`.

### Anti-Pattern 5: Reusing the Same ElevenLabs Connection Across Sessions

**What people do:** Maintain a singleton ElevenLabs WebSocket shared across all user sessions.

**Why it's wrong:** ElevenLabs WS is stateful (maintains voice model context); mixing sessions produces inconsistent voice characteristics.

**Do this instead:** One ElevenLabs connection per session. Open on session start, close with `{ text: "" }` on session end.

---

## Scaling Considerations

This is a single-user personal tool. The table below is for awareness, not a roadmap.

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 1 user (current) | Single Node.js process; everything in-memory during session; single Postgres instance |
| 10 users | Add connection pooling to Postgres; ensure no in-memory session state leaks; process-level session Map is fine |
| 100+ users | Consider Redis for session state to support multi-process; rate limit Deepgram/ElevenLabs API usage; separate background job worker |

### Scaling Priorities (if ever needed)

1. **First bottleneck:** ElevenLabs concurrent WebSocket connections (API tier limits). Fix: connection pool with backpressure.
2. **Second bottleneck:** pgvector search degrading at large memory store sizes. Fix: HNSW index (already available in pgvector 0.5+).

---

## Suggested Build Order (Dependency-Driven)

```
Phase 1: Streaming Pipeline Core
  ├── Browser mic capture (AudioWorklet + PCM)
  ├── Node.js WebSocket server (ws library, session manager skeleton)
  ├── STT Bridge (Deepgram + endpointing)
  ├── LLM Orchestrator (GPT-4 streaming, basic system prompt)
  └── TTS Bridge (ElevenLabs WS + sentence feeding)
  → Goal: Can have a voice conversation, no memory

Phase 2: Memory Layer
  ├── Postgres schema (learner_profile, sessions, vocabulary)
  ├── pgvector setup (episodic_memories table + HNSW index)
  ├── EpisodicStore (write summaries post-session)
  ├── ContextBuilder (retrieve + inject at session start)
  └── Async post-session job
  → Goal: Tutor remembers you across sessions

Phase 3: Conversation Quality
  ├── Refined system prompt (personality, code-switching rules)
  ├── Barge-in handling (VAD + session state flush)
  ├── Transcript UI (live display of what tutor says)
  └── VAD push-to-talk or auto-detect
  → Goal: Feels like a real person, not a bot

Phase 4: Polish & Resilience
  ├── Deepgram reconnection with audio replay
  ├── ElevenLabs connection health monitoring
  ├── Session timeout + cleanup
  └── Error states displayed in UI
  → Goal: Production-stable, doesn't crash on network blip
```

**Why this order:**
- Pipeline must exist before memory can be tested end-to-end
- Memory layer is complex; build it against a working pipeline so you can actually hear whether retrieved context improves conversations
- Barge-in is nice-to-have until you have a working pipeline to interrupt

---

## Sources

- Deepgram endpointing docs: [https://developers.deepgram.com/docs/endpointing](https://developers.deepgram.com/docs/endpointing)
- Deepgram UtteranceEnd: [https://developers.deepgram.com/docs/utterance-end](https://developers.deepgram.com/docs/utterance-end)
- Deepgram Node.js production guide: [https://deepgram.com/learn/nodejs-voice-ai-production-guide](https://deepgram.com/learn/nodejs-voice-ai-production-guide) (MEDIUM confidence — WebSearch verified, not directly fetched)
- ElevenLabs WebSocket TTS: [https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input) (HIGH confidence — official docs, directly fetched)
- Cascading vs speech-to-speech architecture: [https://softcery.com/lab/ai-voice-agents-real-time-vs-turn-based-tts-stt-architecture](https://softcery.com/lab/ai-voice-agents-real-time-vs-turn-based-tts-stt-architecture)
- Production STT/TTS lessons: [https://dev.to/callstacktech/building-production-ready-stttts-implementations-with-llms-lessons-learned-3mii](https://dev.to/callstacktech/building-production-ready-stttts-implementations-with-llms-lessons-learned-3mii)
- Voice AI latency (Cresta): [https://cresta.com/blog/engineering-for-real-time-voice-agent-latency](https://cresta.com/blog/engineering-for-real-time-voice-agent-latency)
- Deepgram STT + NLP + TTS workflow: [https://deepgram.com/learn/designing-voice-ai-workflows-using-stt-nlp-tts](https://deepgram.com/learn/designing-voice-ai-workflows-using-stt-nlp-tts)
- Real-time voice architecture deep dive: [https://xcelore.com/blog/a-deep-technical-dive-into-real-time-voice-to-voice-ai/](https://xcelore.com/blog/a-deep-technical-dive-into-real-time-voice-to-voice-ai/)
- Browser PCM streaming: [https://medium.com/developer-rants/streaming-audio-with-16-bit-mono-pcm-encoding-from-the-browser-and-how-to-mix-audio-while-we-are-f6a160409135](https://medium.com/developer-rants/streaming-audio-with-16-bit-mono-pcm-encoding-from-the-browser-and-how-to-mix-audio-while-we-are-f6a160409135)
- web.dev microphone capture: [https://web.dev/patterns/media/microphone-process](https://web.dev/patterns/media/microphone-process)
- Memory architecture patterns: [https://learnwithparam.com/blog/voice-conversation-memory-context-management](https://learnwithparam.com/blog/voice-conversation-memory-context-management)
- VAD library: [https://github.com/ricky0123/vad](https://github.com/ricky0123/vad)

---
*Architecture research for: voice-first Japanese language tutor (Node/TypeScript, Deepgram → GPT-4 → ElevenLabs)*
*Researched: 2026-03-02*
