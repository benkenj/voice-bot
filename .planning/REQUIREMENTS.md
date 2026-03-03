# Requirements: Japanese Voice Tutor

**Defined:** 2026-03-02
**Core Value:** Feels like talking to a real human tutor who knows you — not a lesson app, not a chatbot, not a script.

## v1 Requirements

### Voice Pipeline

- [x] **VOICE-01**: User can press and hold a button to record speech, which is streamed to the server via WebSocket
- [x] **VOICE-02**: User's speech is transcribed in real time using Deepgram Nova 3 with English/Japanese multilingual support
- [x] **VOICE-03**: Tutor generates a conversational response via GPT-4 that streams token-by-token to the TTS stage
- [x] **VOICE-04**: Tutor's response is spoken aloud via ElevenLabs multilingual v2 with time-to-first-audio under 700ms
- [x] **VOICE-05**: LLM output is fed to TTS at sentence boundaries (not after full response) to minimize latency
- [x] **VOICE-06**: ElevenLabs WebSocket connection is reused across turns within a session (no per-turn reconnection overhead)
- [x] **VOICE-07**: Deepgram connection sends KeepAlive messages to prevent silent disconnection during learner pauses

### Tutor Personality

- [x] **PERS-01**: Tutor has a consistent personality, tone, and teaching style defined in the system prompt
- [x] **PERS-02**: Tutor seamlessly switches between English and Japanese mid-sentence, calibrated to N5 beginner level (mostly English with Japanese woven in)
- [ ] **PERS-03**: Tutor uses recast-based error correction — repeats the correct form naturally in the response without interrupting flow (max 2-3 corrections per turn)
- [ ] **PERS-04**: Tutor initiates topics, asks unexpected follow-ups, and steers conversation rather than only responding to learner input
- [ ] **PERS-05**: Tutor is encouraging but honest — does not praise every utterance; reserves explicit praise for genuine progress
- [x] **PERS-06**: Tutor outputs hiragana and katakana only (no kanji, no romaji) when writing Japanese
- [x] **PERS-07**: Conversation history is bounded to ~15 turns to prevent persona drift in long sessions

### Post-Session

- [ ] **POST-01**: After a conversation ends, the system generates a session summary: mistakes made, vocabulary introduced, topics covered
- [ ] **POST-02**: Session summary is displayed to the user in the UI

### Web UI

- [x] **UI-01**: User sees a minimal voice chat interface with a push-to-talk button and connection status indicator
- [ ] **UI-02**: Live transcript displays what the tutor says in Japanese or English as audio plays
- [ ] **UI-03**: After session ends, user can view the post-session summary with mistakes and vocabulary

## v2 Requirements

### Learner Model (Long-Term Memory)

- **MEM-01**: Persistent learner record in relational DB storing level estimate, vocabulary studied, and conversation history
- **MEM-02**: Learner model updated asynchronously after each session
- **MEM-03**: Level estimate tracks dynamically as learner improves

### Episodic Memory

- **EPIS-01**: Vector store holds conversation summaries, topics discussed, mistakes in context, personal details shared
- **EPIS-02**: Memory retrieved at session start and injected into system prompt
- **EPIS-03**: Retrieval weighted by time since last exposure, weak areas, and thematic continuity

### Vocabulary Tracking

- **VOCAB-01**: Word-level logging of vocabulary heard, actively used, and not yet seen
- **VOCAB-02**: Tutor organically reintroduces vocabulary at spaced intervals

### Enhanced Voice

- **EVOICE-01**: Voice activity detection (VAD) replaces push-to-talk for hands-free conversation
- **EVOICE-02**: Barge-in support — user can interrupt tutor mid-speech

## Out of Scope

| Feature | Reason |
|---------|--------|
| Gamification (streaks, XP, badges) | Optimizes for engagement not learning; undermines the "real tutor" feel |
| Rigid lesson structure / curriculum | Destroys conversational feel that is the product's core value |
| Real-time error interruption | Breaks flow; research shows it harms learning. Use recasts instead. |
| Kanji / writing practice | Different modality from voice; not relevant at N5 beginner level |
| Progress metrics dashboard | Gamifies wrong things; tutor verbally acknowledges improvement instead |
| Multiple tutor personas | Destroys continuity and relationship-building |
| Per-message memory retrieval | Adds 300-500ms per turn; blows latency budget |
| JLPT test prep mode | Optimizes for test performance not conversational fluency |
| Sycophantic positive feedback | Destroys learner trust; Speak's leniency called out as UX problem |
| Authentication / multi-user | Personal use only for now |
| Multi-language support | Japanese/English only |
| OpenAI Realtime API | ElevenLabs handles EN/JP code-switching better |
| Adaptive curriculum planning agent | Not needed until memory layer exists |
| Casual vs. formal register switching | Beginner should focus on polite form first |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| VOICE-01 | Phase 1 | Complete |
| VOICE-02 | Phase 1 | Complete |
| VOICE-03 | Phase 1 | Complete |
| VOICE-04 | Phase 1 | Complete |
| VOICE-05 | Phase 1 | Complete |
| VOICE-06 | Phase 1 | Complete |
| VOICE-07 | Phase 1 | Complete |
| PERS-01 | Phase 1 | Complete |
| PERS-02 | Phase 1 | Complete |
| PERS-03 | Phase 3 | Pending |
| PERS-04 | Phase 3 | Pending |
| PERS-05 | Phase 3 | Pending |
| PERS-06 | Phase 1 | Complete |
| PERS-07 | Phase 1 | Complete |
| POST-01 | Phase 2 | Pending |
| POST-02 | Phase 2 | Pending |
| UI-01 | Phase 1 | Complete |
| UI-02 | Phase 1 | Pending |
| UI-03 | Phase 2 | Pending |

**Coverage:**
- v1 requirements: 19 total
- Mapped to phases: 19
- Unmapped: 0

---
*Requirements defined: 2026-03-02*
*Last updated: 2026-03-02 — traceability filled after roadmap creation*
