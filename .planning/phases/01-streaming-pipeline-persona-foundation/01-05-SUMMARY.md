---
phase: 01-streaming-pipeline-persona-foundation
plan: 05
subsystem: tts
tags: [elevenlabs, websocket, pcm, streaming, multilingual-v2, persistent-connection]

requires:
  - phase: 01-02
    provides: Session class with state machine, sendToClient, sendAudioToClient
  - phase: 01-04
    provides: LLMOrchestrator emitting sentence events for TTS consumption
provides:
  - ElevenLabsBridge with persistent WebSocket TTS and flush-per-sentence PCM output
  - Full STT->LLM->TTS pipeline wired in Session with speaking state tracking
affects: [01-06]

tech-stack:
  added: []
  patterns: [persistent-tts-websocket, pending-sentence-tracking, flush-per-sentence]

key-files:
  created:
    - packages/server/src/tts/elevenlabs-bridge.ts
  modified:
    - packages/server/src/session/session.ts

key-decisions:
  - "Pending sentence counter tracks LLM sentence vs TTS flush-done to know when speaking is complete"
  - "TTS connect() called eagerly in Session constructor alongside STT for connection readiness"

patterns-established:
  - "ElevenLabsBridge as EventEmitter: audio, flush-done, connected, error, closed events"
  - "Trailing space appended to all ElevenLabs text payloads for word boundary signaling"
  - "Persistent TTS WebSocket per session -- never closed between turns"

requirements-completed: [VOICE-04, VOICE-06]

duration: 1min
completed: 2026-03-03
---

# Phase 1 Plan 05: ElevenLabs TTS Integration Summary

**ElevenLabs multilingual v2 persistent WebSocket TTS with flush-per-sentence streaming and PCM audio forwarding to client**

## Performance

- **Duration:** 1 min
- **Started:** 2026-03-03T03:40:43Z
- **Completed:** 2026-03-03T03:42:01Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- ElevenLabsBridge wraps persistent WebSocket to ElevenLabs multilingual v2 API with PCM output
- Sentence-level flush ensures audio starts generating as soon as first sentence is ready
- Full STT->LLM->TTS pipeline wired: user speech triggers LLM, sentences speak via TTS, audio streams to client
- Pending sentence tracking enables accurate speaking->idle state transitions

## Task Commits

Each task was committed atomically:

1. **Task 1: ElevenLabs persistent WebSocket TTS bridge** - `79148cc` (feat)
2. **Task 2: Wire ElevenLabsBridge into Session pipeline** - `2ec91d3` (feat)

## Files Created/Modified
- `packages/server/src/tts/elevenlabs-bridge.ts` - Persistent WebSocket TTS wrapper with speak/flush, audio event streaming
- `packages/server/src/session/session.ts` - Updated to create TTS, wire LLM sentences to speak(), track pending sentences for state

## Decisions Made
- Pending sentence counter (increment on LLM sentence, decrement on TTS flush-done) determines when all audio is finished before transitioning to idle
- TTS connects eagerly in constructor so the WebSocket is ready before the first LLM sentence arrives
- State transitions to speaking on first sentence event, not on first audio chunk -- avoids race with ElevenLabs processing time

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required

ELEVENLABS_API_KEY environment variable must be set in .env for TTS to function. Already defined in env.ts schema from plan 01.

## Next Phase Readiness
- Full voice pipeline operational: STT->LLM->TTS->client audio
- useSession hook ready for UI integration in plan 06
- State machine transitions cover full flow: idle->listening->processing->speaking->idle

## Self-Check: PASSED

---
*Phase: 01-streaming-pipeline-persona-foundation*
*Completed: 2026-03-03*
