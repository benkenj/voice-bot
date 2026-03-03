# Phase 1: Streaming Pipeline + Persona Foundation - Context

**Gathered:** 2026-03-02
**Status:** Ready for planning

<domain>
## Phase Boundary

End-to-end voice conversation with a Japanese tutor. Browser captures audio via push-to-talk, streams to server, STT transcribes, LLM generates response with tutor persona, TTS speaks it back — all under 700ms time-to-first-audio. Core persona constraints (personality, language mixing, script rules) are baked in from day one.

</domain>

<decisions>
## Implementation Decisions

### Tutor Persona
- Patient teacher personality — warm, adaptive, gently guiding. Not a friend, not a coach.
- Female character with a Japanese name (Claude picks the name)
- Speaks mostly English with short Japanese phrases mixed in: greetings, key vocabulary, affirmations (e.g., "そうですね, that's right" or "let's try もういちど, one more time")
- Hiragana and katakana only — no kanji, no romaji
- ElevenLabs voice ID: `8kgj5469z1URcH4MB2G4`

### Push-to-Talk Interaction
- Hold-to-talk (release to send), walkie-talkie style
- Spacebar as keyboard shortcut (in addition to mouse/touch)
- Large circular button, centered at bottom of screen — the hero element
- Distinct visual states: idle → recording (red/pulse) → processing (amber/spin) → tutor speaking (blue/ripple)
- Subtle click sound on press and release
- Recordings under ~0.5s are silently discarded (accidental taps)
- No waveform or amplitude visualization — state change only while recording
- Button disabled while tutor is speaking — no interruption in v1
- Desktop-first (mobile can work but isn't optimized)

### Transcript & UI
- Chat bubble layout (iMessage-style) — user on one side, tutor on the other
- Both user's transcribed speech and tutor responses appear as bubbles
- Tutor text streams word-by-word in real time as audio plays (live captioning feel)
- Minimal dark aesthetic — dark background, clean typography, subtle accents (Arc/Linear vibe)

### Session Lifecycle
- "Start Session" button on landing state — user explicitly begins when ready
- Tutor speaks an opening greeting after session starts (e.g., "こんにちは! What would you like to talk about today?")
- Manual end only — user clicks "End Session" whenever done
- Silent sliding-window history trimming: oldest turns dropped when context grows too large, user never notices
- 5-minute inactivity timeout auto-ends the session
- Pulsing indicator shown during the ~700ms gap between user finishing and tutor's first audio

### Claude's Discretion
- Tutor's Japanese name choice
- Exact color palette and typography within "minimal dark" direction
- Loading/error state designs
- Sliding-window threshold (exact turn count before trimming)
- System prompt structure and wording
- LLM model selection (GPT-4/GPT-5 — minor detail, easy to swap)

</decisions>

<specifics>
## Specific Ideas

- The app should feel like talking to a real person, not using a lesson app — the "real tutor" feel is the core product value
- Visual states on the PTT button should make the interaction feel responsive even during the processing gap
- The tutor initiates the conversation — sets the tone immediately

</specifics>

<code_context>
## Existing Code Insights

### Reusable Assets
- Greenfield project — no existing code

### Established Patterns
- None yet — this phase establishes all foundational patterns

### Integration Points
- This phase creates the entire application scaffold that Phase 2 and 3 build on

</code_context>

<deferred>
## Deferred Ideas

- Voice activity detection (hands-free, no button) — v2 requirement EVOICE-01
- Barge-in / interrupt tutor mid-speech — v2 requirement EVOICE-02
- Level detection and adaptive difficulty — v2 learner model (MEM-01 through MEM-03)
- Persistent conversation memory (vector DB or similar) — v2 episodic memory (EPIS-01 through EPIS-03)
- Mobile-optimized layout — future enhancement

</deferred>

---

*Phase: 01-streaming-pipeline-persona-foundation*
*Context gathered: 2026-03-02*
