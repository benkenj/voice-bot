# Roadmap: Japanese Voice Tutor

## Overview

Three phases to a working voice tutor. Phase 1 builds the complete streaming pipeline with the tutor's core persona — without this nothing else can be evaluated. Phase 2 closes the session loop with post-session summaries, setting up the memory layer that ships in v2. Phase 3 refines conversation quality with the behavioral nuances that make the tutor feel real rather than reactive.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Streaming Pipeline + Persona Foundation** - End-to-end voice conversation under 700ms with core tutor persona baked in from day one
- [ ] **Phase 2: Post-Session Summary** - Session loop closed: learner sees what they practiced and what they got wrong
- [ ] **Phase 3: Conversation Quality** - Tutor behavioral refinements that make the conversation feel human rather than reactive

## Phase Details

### Phase 1: Streaming Pipeline + Persona Foundation
**Goal**: User can have a real voice conversation with the tutor under 700ms time-to-first-audio, with the right persona constraints in place from the start
**Depends on**: Nothing (first phase)
**Requirements**: VOICE-01, VOICE-02, VOICE-03, VOICE-04, VOICE-05, VOICE-06, VOICE-07, PERS-01, PERS-02, PERS-06, PERS-07, UI-01, UI-02
**Success Criteria** (what must be TRUE):
  1. User presses the push-to-talk button, speaks in English or Japanese, and hears the tutor respond with first audio arriving under 700ms
  2. The tutor speaks primarily in English with Japanese woven in at N5 level — no kanji, no romaji, only hiragana and katakana when writing Japanese
  3. The tutor maintains a consistent personality across the conversation and does not drift into sycophancy or excessive formality
  4. The live transcript shows what the tutor is saying in real time as audio plays
  5. Long sessions (15+ turns) do not cause persona drift — conversation history is bounded
**Plans**: TBD

Plans:
- [ ] 01-01: Project scaffold — Node/TypeScript monorepo, Fastify server, React+Vite client, Vitest, shared types
- [ ] 01-02: WebSocket audio pipeline — browser AudioWorklet PCM capture, server WebSocket session handler, SessionManager state machine
- [ ] 01-03: STT bridge — Deepgram Nova 3 streaming integration with `speech_final` guard and KeepAlive
- [ ] 01-04: LLM orchestrator — GPT-4 streaming with system prompt, persona constraints, sentence-boundary detection
- [ ] 01-05: TTS bridge — ElevenLabs multilingual v2 persistent WebSocket, sentence-queued audio forwarding to browser
- [ ] 01-06: Browser playback + UI — push-to-talk interface, AudioContext scheduled playback, live transcript display

### Phase 2: Post-Session Summary
**Goal**: After a conversation ends, the learner sees a summary of what they practiced — vocabulary introduced, mistakes made, topics covered
**Depends on**: Phase 1
**Requirements**: POST-01, POST-02, UI-03
**Success Criteria** (what must be TRUE):
  1. After ending a session, the user sees a summary displaying vocabulary introduced, mistakes made (with correct forms), and topics covered
  2. The summary is generated automatically without any user action beyond ending the session
  3. The summary is readable in the browser on the same page as the conversation, without navigating away
**Plans**: TBD

Plans:
- [ ] 02-01: Post-session summarizer — GPT-4o-mini prompt that processes conversation history and extracts vocabulary, mistakes, and topics
- [ ] 02-02: Summary display — session-end UI state showing the post-session summary card (UI-03)

### Phase 3: Conversation Quality
**Goal**: The tutor behaves like a skilled human teacher — correcting without interrupting, steering conversation proactively, and calibrating praise honestly
**Depends on**: Phase 2
**Requirements**: PERS-03, PERS-04, PERS-05
**Success Criteria** (what must be TRUE):
  1. When the learner makes a grammatical or vocabulary error, the tutor incorporates the correct form naturally in its response (recast) without stopping to lecture — at most 2-3 corrections per turn
  2. The tutor introduces new topics and asks unexpected follow-up questions rather than only responding to what the learner said
  3. The tutor reserves explicit praise for genuine progress — does not praise every utterance or use filler affirmations like "great job!"
**Plans**: TBD

Plans:
- [ ] 03-01: Recast correction — system prompt refinement and evaluation loop for PERS-03 recast behavior
- [ ] 03-02: Mixed initiative + calibrated praise — system prompt refinement and evaluation loop for PERS-04 and PERS-05 behaviors

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Streaming Pipeline + Persona Foundation | 0/6 | Not started | - |
| 2. Post-Session Summary | 0/2 | Not started | - |
| 3. Conversation Quality | 0/2 | Not started | - |
