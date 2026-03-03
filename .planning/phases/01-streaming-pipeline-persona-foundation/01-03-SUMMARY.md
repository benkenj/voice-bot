---
phase: 01-streaming-pipeline-persona-foundation
plan: 03
subsystem: stt
tags: [deepgram, nova-3, streaming-stt, speech-final, keepalive, multilingual]

requires:
  - phase: 01-02
    provides: Session class with state machine, handleAudio method, WebSocket transport
provides:
  - DeepgramBridge streaming STT with speech_final-guarded transcript emission
  - Session-to-Deepgram audio forwarding with user-transcript client messages
affects: [01-04, 01-05, 01-06]

tech-stack:
  added: []
  patterns: [speech-final-guard, is-final-buffer-concatenation, keepalive-interval]

key-files:
  created:
    - packages/server/src/stt/deepgram-bridge.ts
  modified:
    - packages/server/src/session/session.ts

key-decisions:
  - "Buffer is converted to ArrayBuffer slice for Deepgram SDK send() compatibility"
  - "STT connects eagerly in Session constructor rather than lazily on first audio"
  - "Duplicate processing transitions (from transcript and audio-stop) are harmless no-ops via state machine guard"

patterns-established:
  - "speech_final is the sole LLM trigger — is_final segments are buffered and concatenated"
  - "Pipeline stages (STT) are created and owned by Session, cleaned up in teardown()"

requirements-completed: [VOICE-02, VOICE-07]

duration: 2min
completed: 2026-03-03
---

# Phase 1 Plan 03: Deepgram STT Bridge Summary

**Deepgram Nova 3 streaming STT with speech_final-guarded transcript emission and KeepAlive, wired into Session pipeline**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-03T03:32:34Z
- **Completed:** 2026-03-03T03:35:01Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- DeepgramBridge wraps @deepgram/sdk with Nova 3 model and multilingual EN/JP support
- Transcript buffer concatenates is_final segments, only emitting on speech_final to prevent duplicate LLM calls
- KeepAlive interval (4s) maintains Deepgram connection during tutor speech
- Session forwards PCM audio to Deepgram and sends user-transcript messages to client

## Task Commits

Each task was committed atomically:

1. **Task 1: Deepgram Nova 3 streaming bridge with speech_final guard** - `7b017a7` (feat)
2. **Task 2: Wire DeepgramBridge into Session pipeline** - `7b14364` (feat)

## Files Created/Modified
- `packages/server/src/stt/deepgram-bridge.ts` - EventEmitter wrapping Deepgram live connection with transcript buffering and KeepAlive
- `packages/server/src/session/session.ts` - Updated to create DeepgramBridge, forward audio, handle transcripts and errors

## Decisions Made
- Buffer-to-ArrayBuffer conversion needed for Deepgram SDK's send() type requirements (SocketDataLike)
- STT connects eagerly in Session constructor so the Deepgram connection is ready before first audio arrives
- Duplicate processing state transitions (from both transcript event and audio-stop) are harmless — state machine ignores invalid transitions with a warning

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Buffer type incompatibility with Deepgram SDK**
- **Found during:** Task 1 (DeepgramBridge implementation)
- **Issue:** Node.js Buffer not assignable to Deepgram's SocketDataLike (ArrayBuffer | SharedArrayBuffer | Blob)
- **Fix:** Convert Buffer to ArrayBuffer slice before sending: `pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)`
- **Files modified:** packages/server/src/stt/deepgram-bridge.ts
- **Verification:** pnpm typecheck passes
- **Committed in:** 7b017a7 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Type conversion necessary for SDK compatibility. No scope creep.

## Issues Encountered
None beyond the auto-fixed type issue.

## User Setup Required

DEEPGRAM_API_KEY environment variable must be set in .env for STT to function. This was already defined in env.ts schema from plan 01.

## Next Phase Readiness
- DeepgramBridge emits transcript events that plan 04 (LLM integration) will consume
- Session transitions to "processing" state on transcript, ready for LLM generation
- Session.sendToClient already handles tutor-token and tutor-sentence-done message types for plan 04

## Self-Check: PASSED

---
*Phase: 01-streaming-pipeline-persona-foundation*
*Completed: 2026-03-03*
