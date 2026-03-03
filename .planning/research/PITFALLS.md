# Domain Pitfalls

**Domain:** Voice-first AI language tutor (Deepgram Nova 3 → GPT-4 → ElevenLabs, Node/TypeScript)
**Researched:** 2026-03-02
**Confidence:** MEDIUM — core pipeline pitfalls are HIGH (derived from official docs + architecture research already in this repo); Japanese STT/TTS specifics are MEDIUM (training data + community patterns); WebSocket edge cases are HIGH (verified in official Deepgram/ElevenLabs docs)

---

## Critical Pitfalls

Mistakes that cause rewrites, broken latency budgets, or fundamentally wrong behavior.

---

### Pitfall 1: Not Guarding Against Duplicate `speech_final` Triggers

**What goes wrong:** Deepgram's streaming WebSocket can emit multiple `is_final=true` events for overlapping audio windows before `speech_final=true` arrives. Without an `isProcessing` guard, each `is_final` event fires a separate GPT-4 call. Two or three concurrent LLM streams then race each other, each producing TTS audio that plays simultaneously or interleaved.

**Why it happens:** Developers read the Deepgram docs and see `is_final=true` as "final transcript" and treat it as the trigger. But `is_final` means "this chunk won't change" — it does NOT mean "the user stopped speaking." `speech_final=true` is the utterance-end signal.

**Consequences:** Duplicate LLM calls, overlapping audio, session state corruption.

**Prevention:**
```typescript
if (this.isProcessing) return;
this.isProcessing = true;
try {
  await this.llm.respond(text);
} finally {
  this.isProcessing = false;
}
```
Only trigger LLM on `speech_final=true` OR on `UtteranceEnd` as a fallback — never on `is_final=true`.

**Detection:** Add logging for every LLM invocation with a session ID. If you see two log lines for the same session within a 500ms window, the guard is missing.

**Phase:** Phase 1 (STT Bridge + Session Manager).

---

### Pitfall 2: Waiting for the Full LLM Response Before Starting TTS

**What goes wrong:** Developer collects all streaming GPT-4 tokens, assembles the full response string, then calls TTS. This adds the entire LLM completion time (1–3 seconds) before the user hears anything. The 700ms TTFA target is impossible this way.

**Prevention:** Feed sentence-boundary chunks to ElevenLabs as they arrive from the token stream. First audio can start 300–500ms after the first LLM token. Use `flush: true` per sentence.

**Detection:** Time from WebSocket message receipt to browser `onAudioStart` event. If consistently >1s, the LLM-to-TTS handoff is wrong.

**Phase:** Phase 1 (LLM Orchestrator + TTS Bridge).

---

### Pitfall 3: Japanese Sentence Boundary Detection Failures

**What goes wrong:** The sentence splitter uses ASCII punctuation regex (`.`, `?`, `!`) and completely misses Japanese sentence boundaries (`。`, `？`, `！`, `…`). Japanese sentences pile up into one massive TTS chunk, introducing a 500–1500ms buffer delay.

**Prevention:**
```typescript
// Wrong
const SENTENCE_END = /[.?!—]/;

// Right
const SENTENCE_END = /[.?!—。？！…]/;
```

**Phase:** Phase 1 (LLM Orchestrator). Easy fix; late-discovery cost is high.

---

### Pitfall 4: Deepgram Multilingual Transcription Silently Switching to Wrong Language

**What goes wrong:** Short Japanese utterances from a beginner (single words like "はい", "ありがとう") are too short for reliable language detection. Deepgram may transcribe them as romanized English ("high", "arigato") or drop them.

**Prevention:** Log the `detected_language` field in every transcript event. For v1 (N5 learner mostly speaking English), accept that learner-side Japanese transcription will be imperfect. The tutor's Japanese output quality is the primary bar.

**Phase:** Phase 1 (STT Bridge validation). Awareness first; mitigation deferred if needed.

---

### Pitfall 5: ElevenLabs WebSocket Connection Not Reused Across Turns

**What goes wrong:** New ElevenLabs WebSocket per turn adds TLS handshake (~50ms), API auth (~30ms), voice model init (~100–200ms) = 180–280ms per turn before a single audio byte is generated.

**Prevention:** One ElevenLabs WebSocket per session. Send init on open, sentences with `flush: true` per turn, close at session end.

**Phase:** Phase 1 (TTS Bridge). Foundational to the latency target.

---

### Pitfall 6: Memory Context Injection Bloating the System Prompt

**What goes wrong:** As the episodic store grows, injected context balloons. GPT-4's time-to-first-token increases with prompt length — at 3000 token system prompts, LLM latency alone may be 400–600ms.

**Prevention:** Cap retrieved memories to topK: 5. Summarize each memory to 1-2 sentences. Hard token budget for memory section (~500 tokens max).

**Phase:** Phase 2 (Memory Layer). Risk increases as episodic store grows.

---

### Pitfall 7: Audio Playback Queue Underrun (Choppy Audio)

**What goes wrong:** Naive implementation receives chunk → decodes → plays → waits → receives next chunk. Network jitter causes gaps.

**Prevention:** Schedule chunks with `AudioContext.currentTime`:
```typescript
let nextStartTime = audioContext.currentTime;
function enqueueChunk(chunk: ArrayBuffer) {
  audioContext.decodeAudioData(chunk, buffer => {
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.start(nextStartTime);
    nextStartTime += buffer.duration;
  });
}
```

**Phase:** Phase 1 (Browser Audio Playback).

---

### Pitfall 8: Barge-In Leaves Orphaned Processing State

**What goes wrong:** Barge-in aborts LLM stream but if abort throws, `isProcessing` stays true. Session is effectively dead.

**Prevention:** Always reset in `finally` block. Add session health watchdog: if `isProcessing` > 10 seconds, force-reset.

**Phase:** Phase 3 (Barge-In handling). But defensive `finally` pattern should be in Phase 1.

---

## Moderate Pitfalls

---

### Pitfall 9: Tutor Sycophancy Eroding Learner Trust

GPT-4's default behavior praises every utterance. Explicit negative constraints in system prompt are more effective than positive ones: "Do NOT say 'Great!', 'Excellent!', 'Perfect!' after every utterance. Reserve praise for genuine progress. Use recasts for errors."

**Phase:** Phase 1 (System Prompt).

---

### Pitfall 10: Japanese Pitch Accent in TTS Sounding Unnatural

ElevenLabs multilingual v2 has known weaknesses with pitch accent. Accept for v1 — flat-ish pitch accent is tolerable at N5.

**Phase:** Phase 1 (TTS output quality validation). Awareness only.

---

### Pitfall 11: Deepgram Connection Dropping Silently on Long Pauses

Deepgram requires KeepAlive messages every ~10 seconds. Send KeepAlive every 8s. Add in Phase 1 — it's 5 lines.

**Phase:** Phase 1 (add KeepAlive early).

---

### Pitfall 12: System Prompt Persona Drift in Long Sessions

After 20+ turns, attention to distant system prompt weakens. Bound conversation history to ~10–15 turns. Summarize older turns.

**Phase:** Phase 1 (System Prompt design).

---

### Pitfall 13: VAD False Triggers From Background Noise

Start with push-to-talk for v1. Add VAD with minimum utterance filtering later.

**Phase:** Phase 3 (VAD).

---

### Pitfall 14: Post-Session Memory Write Lost on Browser Close

Background job lost on SIGTERM/tab close. Write partial session records every 5 turns. Drain pending jobs on SIGTERM.

**Phase:** Phase 2 (Memory Layer).

---

## Minor Pitfalls

---

### Pitfall 15: Sending Float32 PCM to Deepgram

Browser mic gives Float32. Deepgram expects Int16 PCM. Convert in AudioWorkletProcessor.

**Phase:** Phase 1 (Mic Capture).

---

### Pitfall 16: Kanji in Tutor Output at N5 Level

GPT-4 naturally produces kanji. System prompt constraint: "Use hiragana and katakana only. Do not use kanji." Improves TTS pronunciation reliability too.

**Phase:** Phase 1 (System Prompt).

---

### Pitfall 17: CORS Headers Blocking AudioWorklet Module Load

`AudioWorklet.addModule()` requires same-origin or CORS headers. Check browser console for silent DOMException.

**Phase:** Phase 1 (Browser setup).

---

### Pitfall 18: Romaji Leaking Into TTS Output

GPT-4 adds romaji transliterations. ElevenLabs reads them aloud in English after the Japanese. System prompt: "Do not include romaji transliterations."

**Phase:** Phase 1 (System Prompt).

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|----------------|------------|
| Phase 1: STT Bridge | Triggering LLM on `is_final` instead of `speech_final` | Use `speech_final=true` as sole trigger |
| Phase 1: LLM → TTS handoff | Accumulating full LLM response before TTS | Sentence-boundary streaming with `flush: true` |
| Phase 1: Sentence splitter | ASCII-only boundary detection missing `。？！` | Include Japanese punctuation from day one |
| Phase 1: TTS Bridge | New ElevenLabs WebSocket per turn | One WS per session |
| Phase 1: Browser audio | Playback queue underruns | Scheduled `source.start(nextStartTime)` |
| Phase 1: System prompt | Sycophancy, kanji output, romaji leaking | Defensive constraints; test with wrong inputs |
| Phase 1: Deepgram KeepAlive | Silent connection drop on long pauses | KeepAlive interval (8s) |
| Phase 2: ContextBuilder | Unbounded memory injection | Hard token budget (~500 tokens) |
| Phase 2: Post-session write | Background job lost on exit | SIGTERM drain + partial writes |
| Phase 3: VAD | False triggers from environment noise | PTT first; VAD with filtering later |
| Phase 3: Barge-in | `isProcessing` stuck true after abort | `finally` block always resets |
| Ongoing | Persona drift in long sessions | Bounded history (~15 turns) |

---

## Sources

- Deepgram endpointing: https://developers.deepgram.com/docs/endpointing — HIGH
- Deepgram UtteranceEnd: https://developers.deepgram.com/docs/utterance-end — HIGH
- ElevenLabs WebSocket TTS: https://elevenlabs.io/docs/api-reference/text-to-speech — HIGH
- Web Audio scheduled playback: https://developer.mozilla.org/en-US/docs/Web/API/AudioScheduledSourceNode/start — HIGH
- AudioWorklet PCM: https://web.dev/patterns/media/microphone-process — HIGH
- GPT-4 persona drift: MEDIUM — practitioner accounts
- Deepgram multilingual detection reliability: MEDIUM — verify empirically
- ElevenLabs pitch accent: LOW — verify subjectively
- VAD false triggers: https://github.com/ricky0123/vad — MEDIUM
