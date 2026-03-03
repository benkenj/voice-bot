# Japanese Voice Tutor

## What This Is

A voice-first Japanese language tutor that feels like talking to a real person. It maintains deep memory of the learner across sessions — vocabulary exposure, grammar patterns, conversation history, personal details — and uses that context to have natural, unscripted conversations that adapt to the learner's level. Built for personal use, targeting a single beginner learner (N5–N4).

## Core Value

Feels like talking to a real human tutor who knows you — not a lesson app, not a chatbot, not a script.

## Requirements

### Validated

(None yet — ship to validate)

### Active

**Voice pipeline**
- [ ] Streaming audio capture in browser with voice activity detection
- [ ] Deepgram streaming STT with English/Japanese multilingual support
- [ ] GPT-4 conversation model with natural English/Japanese code-switching
- [ ] ElevenLabs multilingual TTS with <700ms time-to-first-audio
- [ ] WebSocket-based pipeline connecting all stages with minimal buffering

**Learner model (long-term memory)**
- [ ] Persistent learner record in relational DB: level estimate, vocabulary studied, conversation history
- [ ] Updated asynchronously after each session (not on hot path)

**Episodic memory (conversation-aware)**
- [ ] Vector store for conversation summaries, topics discussed, mistakes in context, personal details shared
- [ ] Memory retrieval at session start — load relevant context into system prompt before conversation begins
- [ ] Retrieval based on: time since last exposure, weak areas, thematic continuity

**Tutor personality and prompting**
- [ ] System prompt design: consistent tutor personality, tone, teaching style
- [ ] Memory context injection strategy — how retrieved memories get woven into the system prompt
- [ ] Persona consistency across sessions (same "person" every time)
- [ ] Pedagogical stance: encouraging but honest, occasionally challenges, not sycophantic

**Conversation quality**
- [ ] Seamless English/Japanese switching mid-sentence, both in tutor speech and comprehension
- [ ] Mixed initiative — tutor asks unexpected follow-ups, doesn't just respond
- [ ] No rigid lesson scripts — soft pedagogical steering only
- [ ] Language calibration to learner level (explain in English when Japanese isn't appropriate yet)

**Web UI**
- [ ] Simple voice chat interface — push to talk or VAD
- [ ] Live transcript showing what tutor says in Japanese or English as they speak

### Out of Scope

- **Adaptive curriculum planning agent** — not v1; planner runs background/async only in later phases
- **Grammar mastery scores, error frequency tracking, correction style preferences** — curriculum-planner features; v1 learner model is simpler (level, vocab studied, conversation history)
- **Per-message memory retrieval** — v1 retrieves at session start only; revisit if conversations feel context-blind
- **Kanji/writing support, furigana rendering** — conversation-first; writing layer is a later phase
- **Casual vs. formal register switching** — not v1; beginner learner should focus on polite form first
- **Authentication / multi-user support** — personal use only initially
- **JLPT structured test prep** — organic learning first, test prep can layer on later
- **Multi-language support** — Japanese/English only for now
- **Personas** — single tutor identity for now
- **OpenAI Realtime API** — rejected because ElevenLabs multilingual TTS handles English/Japanese code-switching better than OpenAI's built-in voices, which matters for this project's core feel

## Context

- Learner is at N5–N4 level (beginner): basic hiragana/katakana, simple phrases, building vocabulary
- Tutor must operate mostly in English with Japanese woven in — not the reverse — until level increases
- The "real person" bar is high: not just avoiding rigid scripts, but actively steering, remembering, and occasionally challenging
- Latency is a UX problem, not an engineering vanity: >700ms time-to-first-audio breaks the conversational feel entirely
- TDD preferred throughout — loop on tests, simplify where possible

## Constraints

- **Performance**: <700ms time-to-first-audio — use streaming at every stage, nothing blocking the hot path
- **Tech stack**: Node/TypeScript throughout — streaming pipeline is a natural fit, all target SDKs (OpenAI, Deepgram, ElevenLabs) have first-class Node support
- **LLM**: OpenAI GPT-4 (or GPT-4o) — already chosen, revisit if quality or cost becomes an issue
- **STT**: Deepgram Nova 3 — streaming, low latency, explicit Japanese/English code-switching support
- **TTS**: ElevenLabs multilingual v2 — best code-switching quality for English/Japanese
- **Single user**: no auth, no multi-tenancy for v1

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Modular pipeline over OpenAI Realtime API | ElevenLabs multilingual TTS handles English/Japanese code-switching better; more control over each stage | — Pending |
| Node/TypeScript over Python | Streaming audio pipeline is idiomatic in Node; all target SDKs are first-class; Python's ML ecosystem advantage doesn't apply here | — Pending |
| Planner runs async/background only | Per-message LLM planner would add 500–1500ms to every response, blowing the latency target | — Pending |
| Relational DB for learner model | Structured, queryable, append-friendly — vocabulary and grammar data fits a relational model well | — Pending |
| Vector store for episodic memory | Conversation summaries need semantic retrieval, not exact lookup — vector similarity is the right tool | — Pending |

---
*Last updated: 2026-03-01 — initial project setup, v1 scope trimmed after review*
