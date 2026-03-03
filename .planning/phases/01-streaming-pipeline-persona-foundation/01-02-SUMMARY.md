---
phase: 01-streaming-pipeline-persona-foundation
plan: 02
subsystem: transport
tags: [websocket, audioworklet, pcm, state-machine, react-hooks, fastify]

requires:
  - phase: 01-01
    provides: pnpm monorepo, shared types (ClientMessage/ServerMessage schemas), Fastify server shell
provides:
  - WebSocket session handler routing binary audio and JSON control messages
  - Session class with state machine (idle->listening->processing->speaking->ending)
  - SessionManager for session lifecycle
  - AudioWorklet PCM capture processor (Float32 to Int16)
  - useAudioCapture hook for mic permissions and worklet lifecycle
  - useSession hook for WebSocket connection and typed message dispatch
affects: [01-03, 01-04, 01-05, 01-06]

tech-stack:
  added: []
  patterns: [event-emitter-session, binary-text-frame-routing, audioworklet-capture, inactivity-timeout]

key-files:
  created:
    - packages/server/src/ws/session-handler.ts
    - packages/server/src/session/session-manager.ts
    - packages/server/src/session/session.ts
    - packages/client/src/audio/pcm-capture-processor.ts
    - packages/client/src/hooks/useAudioCapture.ts
    - packages/client/src/hooks/useSession.ts
  modified:
    - packages/server/src/index.ts

key-decisions:
  - "Session is an EventEmitter subclass so pipeline stages can subscribe to audio/state events"
  - "SessionManager.destroyBySocket allows cleanup when WebSocket closes without explicit end-session"
  - "useAudioCapture.stopCapture returns boolean indicating if recording was long enough (>500ms)"

patterns-established:
  - "Binary WebSocket frames = audio PCM, text frames = JSON control messages"
  - "Session state machine guards invalid transitions and ignores them with a warning"
  - "Client hooks expose imperative connect/disconnect rather than auto-connecting on mount"

requirements-completed: [VOICE-01]

duration: 2min
completed: 2026-03-03
---

# Phase 1 Plan 02: WebSocket Transport and Audio Capture Summary

**Bidirectional WebSocket transport with Session state machine, AudioWorklet PCM capture, and React hooks for session/audio lifecycle**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-03T03:28:54Z
- **Completed:** 2026-03-03T03:30:28Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- WebSocket handler routes binary audio frames and JSON control messages using zod validation
- Session state machine enforces valid transitions (idle->listening->processing->speaking->ending)
- AudioWorklet processor captures mic audio as 16-bit PCM on a dedicated thread
- React hooks provide clean API for session management and audio capture with short-recording discard

## Task Commits

Each task was committed atomically:

1. **Task 1: Server-side WebSocket handler and Session state machine** - `161c6d7` (feat)
2. **Task 2: Browser AudioWorklet capture and session hook** - `ef5b89e` (feat)

## Files Created/Modified
- `packages/server/src/ws/session-handler.ts` - WebSocket route handler, message routing, session lifecycle
- `packages/server/src/session/session-manager.ts` - Maps sessionId to Session instances, create/destroy
- `packages/server/src/session/session.ts` - Session orchestrator with state machine and inactivity timer
- `packages/server/src/index.ts` - Updated to register session handler instead of placeholder
- `packages/client/src/audio/pcm-capture-processor.ts` - AudioWorklet processor (Float32 to Int16 PCM)
- `packages/client/src/hooks/useAudioCapture.ts` - Mic permission, worklet lifecycle, min duration guard
- `packages/client/src/hooks/useSession.ts` - WebSocket connection, typed message dispatch, state tracking

## Decisions Made
- Session extends EventEmitter so pipeline stages (STT, LLM, TTS) can subscribe to audio and state events without tight coupling
- SessionManager has destroyBySocket to handle WebSocket close without an explicit end-session message
- useAudioCapture.stopCapture returns a boolean for whether the recording was long enough, letting the caller decide whether to send audio-stop
- useSession connects via relative WebSocket URL so Vite proxy handles routing in dev

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Session.handleAudio emits "audio" events that plan 03 (Deepgram STT) will subscribe to
- Session.onRecordingStop transitions to "processing" state, ready for STT finalization trigger
- sendToClient and sendAudioToClient methods ready for TTS audio streaming in plan 05
- useSession hook ready for UI integration in plan 06

## Self-Check: PASSED

---
*Phase: 01-streaming-pipeline-persona-foundation*
*Completed: 2026-03-03*
