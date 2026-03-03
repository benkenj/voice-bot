---
phase: 01-streaming-pipeline-persona-foundation
plan: 04
subsystem: llm
tags: [openai, gpt-4o, streaming, sentence-boundary, persona, system-prompt, eventemitter]

requires:
  - phase: 01-02
    provides: Session class with state machine, WebSocket transport, sendToClient
  - phase: 01-03
    provides: DeepgramBridge emitting transcript events for LLM consumption
provides:
  - System prompt defining tutor persona (Haruka) with N5-level EN/JP code-switching
  - LLMOrchestrator with GPT-4o streaming, sentence-boundary detection, sliding-window history
  - Session wiring: STT transcript triggers LLM, tokens/sentences stream to client
affects: [01-05, 01-06]

tech-stack:
  added: []
  patterns: [sentence-boundary-streaming, sliding-window-history, persona-system-prompt]

key-files:
  created:
    - packages/server/src/llm/system-prompt.ts
    - packages/server/src/llm/orchestrator.ts
  modified:
    - packages/server/src/session/session.ts

key-decisions:
  - "State machine relaxed: idle->processing for greeting, processing->idle for LLM done (before TTS wired)"
  - "Sentence boundary regex handles both EN (.!?) and JP punctuation for proper TTS chunking"
  - "LLM greeting fires in constructor via addGreeting() so tutor speaks first"

patterns-established:
  - "LLM orchestrator as EventEmitter: token, sentence, done, error events consumed by Session"
  - "Sliding window preserves system prompt at position 0, trims oldest messages beyond 20 turns"

requirements-completed: [VOICE-03, VOICE-05, PERS-01, PERS-02, PERS-06, PERS-07]

duration: 1min
completed: 2026-03-03
---

# Phase 1 Plan 04: LLM Orchestrator and Tutor Persona Summary

**GPT-4o streaming orchestrator with sentence-boundary detection and Haruka tutor persona (N5 EN/JP code-switching)**

## Performance

- **Duration:** 1 min
- **Started:** 2026-03-03T03:37:16Z
- **Completed:** 2026-03-03T03:38:29Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Tutor persona (Haruka) defined with strict language rules: hiragana/katakana only, no kanji, no romaji
- GPT-4o streaming with sentence-boundary detection for TTS handoff at natural pauses
- Sliding-window history management (20 turns) prevents context overflow and persona drift
- Full STT-to-LLM pipeline wired: transcript triggers generation, tokens stream to client

## Task Commits

Each task was committed atomically:

1. **Task 1: System prompt and LLM orchestrator with sentence-boundary streaming** - `73baa2c` (feat)
2. **Task 2: Wire LLMOrchestrator into Session pipeline** - `830b586` (feat)

## Files Created/Modified
- `packages/server/src/llm/system-prompt.ts` - System prompt with Haruka persona, language rules, few-shot examples
- `packages/server/src/llm/orchestrator.ts` - EventEmitter LLM orchestrator with streaming, sentence detection, history management
- `packages/server/src/session/session.ts` - Updated to create LLM, wire STT->LLM, stream tutor events to client

## Decisions Made
- State machine transitions relaxed to support LLM flow: idle->processing (greeting on start), processing->idle (LLM done before TTS wired)
- Sentence boundary regex covers both English (.!?) and Japanese punctuation for correct TTS chunking
- LLM greeting fires eagerly in constructor so the tutor speaks first without waiting for user input
- Tutor named Haruka -- warm, patient female teacher character fitting the N5 beginner context

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] State machine transition rules too restrictive for LLM flow**
- **Found during:** Task 2 (Session wiring)
- **Issue:** Original state machine disallowed idle->processing (needed for greeting) and processing->idle (needed for LLM done before TTS)
- **Fix:** Added processing to idle's allowed transitions and idle to processing's allowed transitions
- **Files modified:** packages/server/src/session/session.ts
- **Verification:** pnpm typecheck passes
- **Committed in:** 830b586 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** State machine needed relaxation for LLM integration. No scope creep.

## Issues Encountered
None.

## User Setup Required

OPENAI_API_KEY environment variable must be set in .env for LLM to function. Already defined in env.ts schema from plan 01.

## Next Phase Readiness
- LLM emits 'sentence' events that plan 05 (ElevenLabs TTS) will consume for voice synthesis
- Session emits 'llm-sentence' for TTS bridge to subscribe to
- State machine ready for processing->speaking transition once TTS is wired
- Token streaming to client ready for UI transcript display in plan 06

## Self-Check: PASSED

---
*Phase: 01-streaming-pipeline-persona-foundation*
*Completed: 2026-03-03*
