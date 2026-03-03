# Phase 1: Streaming Pipeline + Persona Foundation - Research

**Researched:** 2026-03-02
**Domain:** Real-time voice pipeline (STT + LLM + TTS) with WebSocket streaming
**Confidence:** HIGH

## Summary

This phase builds a complete voice conversation loop: browser captures audio via push-to-talk, streams PCM over WebSocket to a Fastify server, Deepgram Nova 3 transcribes in real time, GPT-4o generates a persona-constrained response, ElevenLabs speaks it back -- all targeting under 700ms time-to-first-audio.

The critical path for latency is the LLM-to-TTS handoff. The standard pattern is sentence-boundary detection on the LLM token stream: buffer tokens until a sentence-ending punctuation is detected, then flush that sentence to the ElevenLabs WebSocket immediately rather than waiting for the full LLM response. Combined with a persistent ElevenLabs WebSocket (avoiding per-turn TLS handshake) and Deepgram's `speech_final` as the LLM trigger, this architecture can hit the 700ms target.

The project is greenfield Node/TypeScript with a pnpm workspace monorepo. The stack is locked: Deepgram Nova 3 for STT, OpenAI GPT-4o for LLM, ElevenLabs multilingual v2 for TTS. Research focused on API specifics, integration patterns, and common failure modes rather than alternatives.

**Primary recommendation:** Build the pipeline as a linear chain of streaming stages connected by EventEmitter/async iterators, with sentence-boundary buffering between LLM and TTS as the key latency optimization.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- Patient teacher personality -- warm, adaptive, gently guiding. Not a friend, not a coach.
- Female character with a Japanese name (Claude picks the name)
- Speaks mostly English with short Japanese phrases mixed in (greetings, key vocabulary, affirmations)
- Hiragana and katakana only -- no kanji, no romaji
- ElevenLabs voice ID: `8kgj5469z1URcH4MB2G4`
- Hold-to-talk (release to send), walkie-talkie style
- Spacebar as keyboard shortcut (in addition to mouse/touch)
- Large circular button, centered at bottom of screen -- the hero element
- Distinct visual states: idle -> recording (red/pulse) -> processing (amber/spin) -> tutor speaking (blue/ripple)
- Subtle click sound on press and release
- Recordings under ~0.5s are silently discarded (accidental taps)
- No waveform or amplitude visualization -- state change only while recording
- Button disabled while tutor is speaking -- no interruption in v1
- Desktop-first (mobile can work but is not optimized)
- Chat bubble layout (iMessage-style) -- user on one side, tutor on the other
- Tutor text streams word-by-word in real time as audio plays (live captioning feel)
- Minimal dark aesthetic -- dark background, clean typography, subtle accents (Arc/Linear vibe)
- "Start Session" button on landing state -- user explicitly begins when ready
- Tutor speaks an opening greeting after session starts
- Manual end only -- user clicks "End Session" whenever done
- Silent sliding-window history trimming
- 5-minute inactivity timeout auto-ends the session
- Pulsing indicator shown during the ~700ms gap between user finishing and tutor's first audio

### Claude's Discretion
- Tutor's Japanese name choice
- Exact color palette and typography within "minimal dark" direction
- Loading/error state designs
- Sliding-window threshold (exact turn count before trimming)
- System prompt structure and wording
- LLM model selection (GPT-4/GPT-4o -- minor detail, easy to swap)

### Deferred Ideas (OUT OF SCOPE)
- Voice activity detection (hands-free, no button) -- v2 requirement EVOICE-01
- Barge-in / interrupt tutor mid-speech -- v2 requirement EVOICE-02
- Level detection and adaptive difficulty -- v2 learner model (MEM-01 through MEM-03)
- Persistent conversation memory (vector DB or similar) -- v2 episodic memory (EPIS-01 through EPIS-03)
- Mobile-optimized layout -- future enhancement
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| VOICE-01 | User presses and holds button to record speech, streamed to server via WebSocket | AudioWorklet PCM capture pattern, @fastify/websocket binary frames |
| VOICE-02 | Speech transcribed in real time using Deepgram Nova 3 with EN/JP multilingual | Deepgram `language=multi` code-switching, Nova 3 streaming WebSocket API |
| VOICE-03 | Tutor generates conversational response via GPT-4 streaming token-by-token to TTS | OpenAI chat.completions.create with stream:true, sentence-boundary buffering |
| VOICE-04 | Tutor response spoken via ElevenLabs multilingual v2, TTFA under 700ms | ElevenLabs WebSocket API with flush, eleven_multilingual_v2 model, latency optimization |
| VOICE-05 | LLM output fed to TTS at sentence boundaries, not after full response | Sentence-boundary regex detector on token stream, flush each sentence to ElevenLabs |
| VOICE-06 | ElevenLabs WebSocket reused across turns within a session | Persistent WebSocket with flush between turns (not close_socket) |
| VOICE-07 | Deepgram KeepAlive messages prevent disconnection during pauses | connection.keepAlive() every 3-5s, 10s timeout threshold |
| PERS-01 | Consistent personality, tone, teaching style in system prompt | System prompt design with persona constraints |
| PERS-02 | Seamless EN/JP switching calibrated to N5 beginner level | System prompt constraints, few-shot examples in prompt |
| PERS-06 | Hiragana and katakana only (no kanji, no romaji) | System prompt hard constraint with validation examples |
| PERS-07 | Conversation history bounded to ~15 turns to prevent persona drift | Sliding-window trimming on message array before LLM call |
| UI-01 | Minimal voice chat interface with PTT button and connection status | React component with visual state machine, WebSocket status display |
| UI-02 | Live transcript displays tutor speech in real time as audio plays | Word-by-word streaming from LLM tokens to UI via WebSocket |
</phase_requirements>

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `fastify` | 5.x | HTTP/WebSocket server | Fast, typed, plugin ecosystem, hooks apply to WS routes |
| `@fastify/websocket` | 11.x | WebSocket support on Fastify | Uses `ws` underneath, shares Fastify hooks/lifecycle |
| `@deepgram/sdk` | 3.x | Deepgram Nova 3 streaming STT | Official SDK with `listen.live()`, typed events, KeepAlive helper |
| `openai` | 4.x | OpenAI GPT-4o streaming chat | Official SDK with async iterator streaming support |
| `ws` | 8.x | Raw WebSocket client for ElevenLabs | ElevenLabs has no official Node SDK for WebSocket TTS; use raw `ws` |
| `react` | 19.x | UI framework | Standard choice, team knowledge |
| `vite` | 6.x | Dev server and bundler for client | Fast HMR, native ESM, TypeScript out of box |
| `vitest` | 3.x | Test framework | Vite-native, same config, fast |
| `typescript` | 5.7+ | Type safety across monorepo | Required by project constraints |
| `pnpm` | 9.x | Package manager with workspaces | Efficient monorepo support, strict dependency isolation |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@fastify/cors` | 10.x | CORS headers | Dev: Vite dev server on different port than Fastify |
| `@fastify/static` | 8.x | Serve built client assets | Production: serve Vite build output from Fastify |
| `zod` | 3.x | Runtime validation for shared types | Validate WebSocket messages, env config |
| `dotenv` | 16.x | Environment variable loading | API keys for Deepgram, OpenAI, ElevenLabs |
| `tsx` | 4.x | TypeScript execution for Node | Dev: run server without separate compile step |
| `tailwindcss` | 4.x | Utility-first CSS | Styling the dark minimal UI |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `ws` for ElevenLabs | `elevenlabs` npm SDK | SDK wraps REST API well but WebSocket TTS support is limited in Node; raw `ws` gives full control over persistent connections and flush/close lifecycle |
| `eleven_multilingual_v2` | `eleven_flash_v2_5` | Flash is ~75ms TTFA vs multilingual's higher latency, but multilingual v2 has better emotional range and EN/JP quality -- the "real person" feel matters more than raw speed here |
| Fastify | Express | Fastify is faster, typed, and its plugin encapsulation applies hooks to WebSocket routes naturally |
| pnpm workspaces | Turborepo | Turborepo adds build caching which is overkill for a 2-package monorepo; pnpm workspaces are sufficient |

**Installation:**
```bash
# Root
pnpm init
# then add pnpm-workspace.yaml

# Server
pnpm --filter server add fastify @fastify/websocket @fastify/cors @fastify/static @deepgram/sdk openai ws zod dotenv
pnpm --filter server add -D typescript @types/ws @types/node tsx vitest

# Client
pnpm --filter client add react react-dom
pnpm --filter client add -D typescript @types/react @types/react-dom vite @vitejs/plugin-react tailwindcss vitest

# Shared types package
# No runtime deps -- just TypeScript interfaces/zod schemas
```

## Architecture Patterns

### Recommended Project Structure
```
voice-bot/
├── pnpm-workspace.yaml
├── package.json              # root scripts: dev, build, test
├── tsconfig.base.json        # shared compiler options
├── packages/
│   ├── shared/               # shared types, zod schemas, constants
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── types.ts      # WebSocket message types, session types
│   │       └── constants.ts  # shared config values
│   ├── server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts           # Fastify server bootstrap
│   │       ├── ws/
│   │       │   └── session-handler.ts  # WebSocket upgrade, message routing
│   │       ├── session/
│   │       │   ├── session-manager.ts  # session lifecycle state machine
│   │       │   └── session.ts          # single session: pipeline orchestration
│   │       ├── stt/
│   │       │   └── deepgram-bridge.ts  # Deepgram streaming client wrapper
│   │       ├── llm/
│   │       │   ├── orchestrator.ts     # GPT-4o streaming + sentence detection
│   │       │   └── system-prompt.ts    # persona prompt construction
│   │       └── tts/
│   │           └── elevenlabs-bridge.ts # ElevenLabs persistent WS wrapper
│   └── client/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           ├── hooks/
│           │   ├── useSession.ts       # session lifecycle hook
│           │   ├── useAudioCapture.ts   # AudioWorklet mic capture
│           │   └── useAudioPlayback.ts  # AudioContext scheduled playback
│           ├── components/
│           │   ├── PushToTalkButton.tsx  # hero PTT button with state machine
│           │   ├── Transcript.tsx        # chat bubble transcript
│           │   └── SessionControls.tsx   # start/end session UI
│           └── audio/
│               └── pcm-capture-processor.ts  # AudioWorklet processor
```

### Pattern 1: Linear Streaming Pipeline

**What:** Each stage (STT, LLM, TTS) is a standalone module that emits events. The Session object wires them together in a chain.

**When to use:** Always -- this is the core architecture.

**Example:**
```typescript
// Session wiring -- each bridge is independent, session orchestrates
class Session extends EventEmitter {
  private stt: DeepgramBridge;
  private llm: LLMOrchestrator;
  private tts: ElevenLabsBridge;

  constructor(private ws: WebSocket, private sessionId: string) {
    super();
    this.stt = new DeepgramBridge();
    this.llm = new LLMOrchestrator();
    this.tts = new ElevenLabsBridge();

    // Wire the pipeline
    this.stt.on('transcript', (text: string) => {
      this.llm.generate(text, this.history);
    });

    this.llm.on('sentence', (sentence: string) => {
      this.tts.speak(sentence);
      this.sendToClient({ type: 'transcript-delta', text: sentence });
    });

    this.tts.on('audio', (chunk: Buffer) => {
      this.ws.send(chunk); // binary frame
    });
  }

  handleAudio(pcm: Buffer) {
    this.stt.send(pcm);
  }
}
```

### Pattern 2: Sentence-Boundary Buffering (LLM to TTS)

**What:** Buffer LLM tokens until a sentence boundary is detected, then flush the complete sentence to TTS. This is the key latency optimization -- first sentence reaches TTS as soon as the LLM finishes generating it, not after the entire response.

**When to use:** Always between LLM streaming output and TTS input.

**Example:**
```typescript
// Sentence boundary detection on streaming LLM tokens
const SENTENCE_END = /[.!?]\s*$/;
const JP_SENTENCE_END = /[。！？]\s*$/;

class LLMOrchestrator extends EventEmitter {
  private buffer = '';

  async generate(userText: string, history: Message[]) {
    const stream = await this.client.chat.completions.create({
      model: 'gpt-4o',
      messages: [...history, { role: 'user', content: userText }],
      stream: true,
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content ?? '';
      this.buffer += token;
      this.emit('token', token); // for live transcript

      if (SENTENCE_END.test(this.buffer) || JP_SENTENCE_END.test(this.buffer)) {
        this.emit('sentence', this.buffer.trim());
        this.buffer = '';
      }
    }

    // Flush remaining buffer
    if (this.buffer.trim()) {
      this.emit('sentence', this.buffer.trim());
      this.buffer = '';
    }

    this.emit('done');
  }
}
```

### Pattern 3: Persistent ElevenLabs WebSocket

**What:** Open a single ElevenLabs WebSocket per session, use `flush: true` between sentences, keep it alive across turns. Only close when session ends.

**When to use:** Always -- avoids 180-280ms TLS handshake per turn.

**Example:**
```typescript
class ElevenLabsBridge extends EventEmitter {
  private ws: WebSocket | null = null;

  async connect(voiceId: string) {
    const url = `wss://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream-input?model_id=eleven_multilingual_v2&output_format=pcm_24000`;
    this.ws = new WebSocket(url);

    this.ws.on('open', () => {
      // Initialize with space text and voice settings
      this.ws!.send(JSON.stringify({
        text: ' ',
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        generation_config: { chunk_length_schedule: [50, 120, 200, 260] },
        xi_api_key: process.env.ELEVENLABS_API_KEY,
      }));
    });

    this.ws.on('message', (data: Buffer) => {
      const msg = JSON.parse(data.toString());
      if (msg.audio) {
        this.emit('audio', Buffer.from(msg.audio, 'base64'));
      }
      if (msg.isFinal) {
        this.emit('sentence-done');
      }
    });
  }

  speak(sentence: string) {
    this.ws?.send(JSON.stringify({
      text: sentence + ' ',
      flush: true, // force immediate generation
    }));
  }

  close() {
    this.ws?.send(JSON.stringify({ text: '' })); // graceful close
  }
}
```

### Pattern 4: AudioWorklet PCM Capture

**What:** Use AudioWorklet (not deprecated ScriptProcessorNode) to capture microphone audio on a separate thread, convert Float32 to 16-bit PCM, send over WebSocket as binary frames.

**When to use:** Browser audio capture for streaming to server.

**Example:**
```typescript
// pcm-capture-processor.ts (runs in AudioWorklet thread)
class PCMCaptureProcessor extends AudioWorkletProcessor {
  process(inputs: Float32Array[][]) {
    const input = inputs[0]?.[0];
    if (!input) return true;

    // Convert Float32 [-1.0, 1.0] to Int16
    const pcm = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }

    this.port.postMessage(pcm.buffer, [pcm.buffer]);
    return true;
  }
}
registerProcessor('pcm-capture', PCMCaptureProcessor);
```

### Pattern 5: Scheduled Audio Playback

**What:** Use AudioContext with scheduled BufferSource nodes for gapless playback. Track a `nextStartTime` that advances by each chunk's duration.

**When to use:** Playing back TTS audio chunks received over WebSocket.

**Example:**
```typescript
class AudioPlayer {
  private ctx: AudioContext;
  private nextStartTime = 0;

  constructor() {
    this.ctx = new AudioContext({ sampleRate: 24000 }); // match ElevenLabs PCM output
  }

  play(pcmChunk: ArrayBuffer) {
    const samples = new Float32Array(pcmChunk.byteLength / 2);
    const view = new DataView(pcmChunk);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = view.getInt16(i * 2, true) / 32768;
    }

    const buffer = this.ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    const startTime = Math.max(now, this.nextStartTime);
    source.start(startTime);
    this.nextStartTime = startTime + buffer.duration;
  }

  reset() {
    this.nextStartTime = 0;
  }
}
```

### Anti-Patterns to Avoid
- **Waiting for full LLM response before TTS:** Adds 1-3 seconds of latency. Always stream at sentence boundaries.
- **New ElevenLabs WebSocket per turn:** Adds 180-280ms TLS handshake overhead every turn. Use persistent connection with flush.
- **Using `is_final` alone as LLM trigger:** Long utterances produce multiple `is_final: true` segments. Wait for `speech_final: true` which signals the actual end of speech. Concatenate all `is_final` segments in between.
- **ScriptProcessorNode for audio capture:** Deprecated, runs on main thread, causes glitches. Use AudioWorklet.
- **Base64 encoding PCM in JSON messages:** 33% bandwidth overhead. Send binary WebSocket frames for audio data.
- **Unbounded conversation history:** GPT-4o context fills up and persona instructions get pushed out. Sliding window is mandatory.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| STT streaming | Custom WebSocket to Google/Whisper | Deepgram SDK `listen.live()` | Handles reconnection, typed events, KeepAlive, endpointing config |
| LLM streaming | Manual HTTP chunked parsing | OpenAI SDK `chat.completions.create({ stream: true })` | Handles SSE parsing, async iteration, error recovery |
| PCM to Float32 conversion | Manual bit manipulation | Standard formula `sample / 32768` | Well-known, but do verify endianness (little-endian for PCM from ElevenLabs) |
| WebSocket message typing | Stringly-typed message passing | Zod discriminated unions in shared package | Type safety across client/server boundary, runtime validation |
| Monorepo tooling | Custom build scripts | pnpm workspaces + tsx | Dependency resolution, cross-package imports, dev execution |

**Key insight:** The complexity in this project is in the orchestration and timing between stages, not in the individual API integrations. SDKs handle the hard protocol work; your code manages the pipeline flow.

## Common Pitfalls

### Pitfall 1: Deepgram speech_final vs is_final Confusion
**What goes wrong:** Using `is_final: true` as the trigger to send text to the LLM causes duplicate or partial LLM calls. A single utterance like "I want to learn Japanese greetings" may produce 2-3 `is_final: true` segments before one `speech_final: true`.
**Why it happens:** `is_final` means "maximum accuracy for this segment" while `speech_final` means "the speaker stopped talking."
**How to avoid:** Concatenate all `is_final: true` transcript segments into a buffer. Only trigger LLM generation when `speech_final: true` fires. Use the concatenated buffer as the full user utterance.
**Warning signs:** LLM generating responses to partial sentences, multiple overlapping LLM calls.

### Pitfall 2: ElevenLabs Text Must End With Space
**What goes wrong:** Sending text without trailing space causes the WebSocket to buffer indefinitely waiting for more text.
**Why it happens:** ElevenLabs uses spaces as word boundary signals for its internal tokenizer.
**How to avoid:** Always append a space to text sent via the WebSocket: `text: sentence + ' '`. Use `flush: true` to force generation.
**Warning signs:** No audio output despite text being sent, long delays before audio starts.

### Pitfall 3: AudioContext Requires User Gesture
**What goes wrong:** `new AudioContext()` creates a suspended context in Chrome. Audio doesn't play.
**Why it happens:** Browser autoplay policy requires user interaction before audio can play.
**How to avoid:** Create or resume AudioContext on the "Start Session" button click (which is a user gesture). Call `audioContext.resume()` if state is 'suspended'.
**Warning signs:** AudioContext.state is 'suspended', no audio output despite receiving chunks.

### Pitfall 4: ElevenLabs chunk_length_schedule Too High for First Sentence
**What goes wrong:** Default schedule `[120, 160, 250, 290]` means no audio until 120 characters are sent. Short tutor responses ("そうですね, that's right!") never reach 120 chars.
**Why it happens:** The schedule is designed for long-form content, not conversational turns.
**How to avoid:** Use a lower first value: `[50, 120, 200, 260]` or use `flush: true` on every sentence to bypass the schedule entirely.
**Warning signs:** Short responses produce no audio, only long responses work.

### Pitfall 5: WebSocket Binary vs Text Frame Confusion
**What goes wrong:** Server receives garbled data or JSON parse errors.
**Why it happens:** Browser sends PCM audio as binary frames but control messages (start/stop recording) as text. Server must distinguish frame types.
**How to avoid:** Check message type on receipt. Binary frames = audio PCM. Text frames = JSON control messages. Define a clear protocol with typed messages.
**Warning signs:** JSON.parse errors on binary data, audio corruption.

### Pitfall 6: Deepgram 10-Second Timeout During Tutor Speech
**What goes wrong:** Deepgram WebSocket closes while the tutor is speaking (no user audio being sent).
**Why it happens:** No audio data or KeepAlive sent for 10 seconds triggers NET-0001 disconnect.
**How to avoid:** Start a KeepAlive interval (every 3-5 seconds) when user stops recording. Clear it when user starts recording again.
**Warning signs:** NET-0001 errors in logs, Deepgram connection drops mid-session.

### Pitfall 7: Persona Drift in Long Sessions
**What goes wrong:** After 15+ turns, the tutor becomes overly formal, switches to full Japanese, or loses personality.
**Why it happens:** System prompt gets pushed further from the model's attention as conversation history grows.
**How to avoid:** Sliding-window trimming: keep the system prompt + last N turns (e.g., 12-15). Always preserve the system prompt at position 0. Consider a brief "persona reminder" in the system prompt that stays constant.
**Warning signs:** Tutor responses change tone or language mix after extended conversations.

### Pitfall 8: Race Condition on Session Teardown
**What goes wrong:** User ends session while TTS is still generating. WebSocket closes, causing unhandled errors.
**Why it happens:** Multiple async streams (STT, LLM, TTS) need coordinated shutdown.
**How to avoid:** Session state machine with explicit states: ACTIVE -> ENDING -> ENDED. On end-session, stop accepting new audio, let in-flight pipeline stages drain, then close connections in reverse order (STT first, then LLM abort, then TTS close).
**Warning signs:** Unhandled promise rejections, WebSocket errors on closed connections.

## Code Examples

### Deepgram Nova 3 Streaming with Code-Switching

```typescript
// Source: Deepgram official docs
import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';

class DeepgramBridge extends EventEmitter {
  private connection: any;
  private keepAliveInterval: NodeJS.Timeout | null = null;
  private transcriptBuffer = '';

  async connect() {
    const client = createClient(process.env.DEEPGRAM_API_KEY!);

    this.connection = client.listen.live({
      model: 'nova-3',
      language: 'multi',        // enables EN/JP code-switching
      encoding: 'linear16',
      sample_rate: 16000,
      channels: 1,
      punctuate: true,
      interim_results: true,
      endpointing: 300,          // 300ms pause = end of speech
      smart_format: true,
    });

    this.connection.on(LiveTranscriptionEvents.Open, () => {
      this.startKeepAlive();
    });

    this.connection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
      const transcript = data.channel.alternatives[0]?.transcript;
      if (!transcript) return;

      if (data.is_final) {
        this.transcriptBuffer += transcript + ' ';
      }

      if (data.speech_final) {
        const fullText = this.transcriptBuffer.trim();
        this.transcriptBuffer = '';
        if (fullText) {
          this.emit('transcript', fullText);
        }
      }
    });

    this.connection.on(LiveTranscriptionEvents.Error, (err: Error) => {
      this.emit('error', err);
    });
  }

  send(pcm: Buffer) {
    this.connection?.send(pcm);
  }

  private startKeepAlive() {
    this.keepAliveInterval = setInterval(() => {
      this.connection?.keepAlive();
    }, 4000);
  }

  close() {
    if (this.keepAliveInterval) clearInterval(this.keepAliveInterval);
    this.connection?.requestClose();
  }
}
```

### ElevenLabs Persistent WebSocket with Flush

```typescript
// Source: ElevenLabs WebSocket API docs
import WebSocket from 'ws';

const VOICE_ID = '8kgj5469z1URcH4MB2G4';
const MODEL_ID = 'eleven_multilingual_v2';

class ElevenLabsBridge extends EventEmitter {
  private ws: WebSocket | null = null;

  async connect() {
    const url = `wss://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}/stream-input?model_id=${MODEL_ID}&output_format=pcm_24000`;
    this.ws = new WebSocket(url);

    this.ws.on('open', () => {
      this.ws!.send(JSON.stringify({
        text: ' ',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.3,           // some expressiveness for "real person" feel
          use_speaker_boost: true,
        },
        generation_config: {
          chunk_length_schedule: [50, 120, 200, 260],
        },
        xi_api_key: process.env.ELEVENLABS_API_KEY,
      }));
      this.emit('connected');
    });

    this.ws.on('message', (raw: Buffer) => {
      const msg = JSON.parse(raw.toString());
      if (msg.audio) {
        this.emit('audio', Buffer.from(msg.audio, 'base64'));
      }
      if (msg.isFinal) {
        this.emit('flush-done');
      }
    });

    this.ws.on('error', (err) => this.emit('error', err));
    this.ws.on('close', () => this.emit('closed'));
  }

  speak(sentence: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      text: sentence + ' ',
      flush: true,
    }));
  }

  close() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ text: '' })); // graceful close
  }
}
```

### WebSocket Message Protocol (Shared Types)

```typescript
// packages/shared/src/types.ts
import { z } from 'zod';

// Client -> Server
export const ClientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start-session') }),
  z.object({ type: z.literal('end-session') }),
  z.object({ type: z.literal('audio-start') }),
  z.object({ type: z.literal('audio-stop') }),
  // Binary frames (PCM audio) are handled separately, not JSON
]);

// Server -> Client
export const ServerMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('session-started'), sessionId: z.string() }),
  z.object({ type: z.literal('session-ended') }),
  z.object({ type: z.literal('user-transcript'), text: z.string() }),
  z.object({ type: z.literal('tutor-token'), text: z.string() }),
  z.object({ type: z.literal('tutor-sentence-done') }),
  z.object({ type: z.literal('tutor-turn-done') }),
  z.object({
    type: z.literal('state-change'),
    state: z.enum(['idle', 'recording', 'processing', 'speaking']),
  }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);

export type ClientMessage = z.infer<typeof ClientMessage>;
export type ServerMessage = z.infer<typeof ServerMessage>;

// Session state machine
export type SessionState = 'idle' | 'listening' | 'processing' | 'speaking' | 'ending';
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| ScriptProcessorNode | AudioWorklet | Chrome 64 (2018), now universal | Must use AudioWorklet; ScriptProcessorNode is deprecated |
| OpenAI Realtime API | Modular pipeline (Deepgram + GPT + ElevenLabs) | Project decision | Better EN/JP code-switching, more control |
| New ElevenLabs WS per turn | Persistent WebSocket with flush | ElevenLabs WebSocket API feature | Saves 180-280ms per turn |
| Deepgram Nova 2 | Nova 3 with multilingual code-switching | 2025 | ~21% lower streaming WER, better JP support |
| `eleven_turbo_v2_5` | `eleven_multilingual_v2` | Project decision | Higher quality for EN/JP mixing at cost of slightly higher latency |
| REST TTS API | WebSocket TTS API | Standard for voice agents | Streaming chunks instead of waiting for full audio |

**Deprecated/outdated:**
- `ScriptProcessorNode`: Deprecated, runs on main thread. Use `AudioWorklet`.
- `fastify-websocket` (unprefixed): Old package name. Use `@fastify/websocket`.
- Deepgram `language=ja` for mixed conversations: Use `language=multi` for code-switching.

## Open Questions

1. **ElevenLabs multilingual v2 latency with flush**
   - What we know: multilingual v2 has higher latency than Flash v2.5. Flush forces immediate generation.
   - What's unclear: Whether flush + multilingual v2 can consistently hit sub-300ms time-to-first-audio from the ElevenLabs side (the 700ms budget includes STT + LLM first-sentence time too).
   - Recommendation: Implement with multilingual v2 first. If latency exceeds budget, test `eleven_flash_v2_5` as fallback -- the model_id is a single config change.

2. **Deepgram code-switching accuracy for short Japanese phrases in English speech**
   - What we know: Nova 3 supports `language=multi` with EN/JP. WER has improved ~21% in streaming mode.
   - What's unclear: How well it handles a primarily English speaker mixing in occasional Japanese words/phrases at N5 level.
   - Recommendation: Test early with realistic audio samples. If accuracy is poor for mixed input, consider `language=en` (English-only) since the user is a beginner and will mostly speak English.

3. **Optimal sliding-window size for persona consistency**
   - What we know: PERS-07 says ~15 turns. System prompt must always be at position 0.
   - What's unclear: Whether 15 turns is the right number for GPT-4o specifically, or if the system prompt needs reinforcement.
   - Recommendation: Start with 12 turns (6 user + 6 assistant). Add a brief persona reminder every few turns if drift is observed. Make the threshold configurable.

## Sources

### Primary (HIGH confidence)
- [ElevenLabs WebSocket API Reference](https://elevenlabs.io/docs/api-reference/text-to-speech/v-1-text-to-speech-voice-id-stream-input) - Connection format, flush, chunk_length_schedule, output formats
- [Deepgram Audio KeepAlive](https://developers.deepgram.com/docs/audio-keep-alive) - KeepAlive message format, 10s timeout, 3-5s interval
- [Deepgram Endpointing and Interim Results](https://developers.deepgram.com/docs/understand-endpointing-interim-results) - speech_final vs is_final behavior, endpointing configuration
- [Deepgram Multilingual Code-Switching](https://developers.deepgram.com/docs/multilingual-code-switching) - `language=multi` parameter, Nova 3 support, response format
- [ElevenLabs Models](https://elevenlabs.io/docs/overview/models) - Model IDs, latency characteristics, language support
- [MDN AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) - Browser API reference

### Secondary (MEDIUM confidence)
- [Deepgram Nova 3 Multilingual WER Improvements](https://deepgram.com/learn/nova-3-multilingual-major-wer-improvements-across-languages) - ~21% streaming WER reduction
- [@fastify/websocket npm](https://www.npmjs.com/package/@fastify/websocket) - v11.x, ws-based, hooks support
- [ts-rest-workspace monorepo template](https://github.com/firxworx/ts-rest-workspace) - Fastify + React + Vite + pnpm structure reference
- [stream2sentence](https://github.com/KoljaB/stream2sentence) - Sentence boundary detection patterns for LLM streams

### Tertiary (LOW confidence)
- ElevenLabs multilingual v2 actual TTFA numbers with flush (not independently measured; varies by load and region)
- Deepgram Nova 3 accuracy for N5-level Japanese mixed into English speech (no published benchmarks for this specific scenario)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries are locked decisions from PROJECT.md, versions verified against npm
- Architecture: HIGH - Streaming pipeline pattern is well-established for voice agents, verified with multiple sources
- Pitfalls: HIGH - Deepgram speech_final/is_final, ElevenLabs trailing space, AudioContext gesture requirement are all documented in official docs
- API specifics: HIGH - ElevenLabs WebSocket protocol, Deepgram KeepAlive, code-switching config all verified from official documentation
- Latency targets: MEDIUM - 700ms total budget is tight; ElevenLabs multilingual v2 latency with flush is not precisely documented

**Research date:** 2026-03-02
**Valid until:** 2026-04-02 (30 days -- APIs are stable, unlikely to break)
