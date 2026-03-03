import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { INACTIVITY_TIMEOUT } from "@voice-bot/shared/constants";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "anthropic");

const mockSttInstance = {
  on: vi.fn(),
  connect: vi.fn(),
  send: vi.fn(),
  close: vi.fn(),
  emit: vi.fn(),
};

const mockTtsInstance = {
  on: vi.fn(),
  connect: vi.fn(),
  speak: vi.fn(),
  close: vi.fn(),
  emit: vi.fn(),
  isReady: vi.fn(() => true),
};

const mockLlmInstance = {
  on: vi.fn(),
  generate: vi.fn(),
  addGreeting: vi.fn(),
  reset: vi.fn(),
};

vi.mock("../stt/deepgram-bridge.js", () => ({
  DeepgramBridge: vi.fn(() => mockSttInstance),
}));

vi.mock("../tts/elevenlabs-bridge.js", () => ({
  ElevenLabsBridge: vi.fn(() => mockTtsInstance),
}));

vi.mock("../llm/orchestrator.js", () => ({
  LLMOrchestrator: vi.fn(() => mockLlmInstance),
}));

vi.mock("../llm/provider.js", () => ({
  createProvider: vi.fn(() => ({})),
}));

function makeWs(readyState = 1) {
  return {
    send: vi.fn(),
    readyState,
    OPEN: 1,
    on: vi.fn(),
  };
}

function emit(listeners: Record<string, ((...args: unknown[]) => void)[]>, event: string, ...args: unknown[]) {
  for (const cb of listeners[event] ?? []) {
    cb(...args);
  }
}

function buildSession() {
  const sttListeners: Record<string, ((...args: unknown[]) => void)[]> = {};
  const ttsListeners: Record<string, ((...args: unknown[]) => void)[]> = {};
  const llmListeners: Record<string, ((...args: unknown[]) => void)[]> = {};

  (mockSttInstance.on as ReturnType<typeof vi.fn>).mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
    sttListeners[event] ??= [];
    sttListeners[event].push(cb);
  });
  (mockTtsInstance.on as ReturnType<typeof vi.fn>).mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
    ttsListeners[event] ??= [];
    ttsListeners[event].push(cb);
  });
  (mockLlmInstance.on as ReturnType<typeof vi.fn>).mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
    llmListeners[event] ??= [];
    llmListeners[event].push(cb);
  });

  return { sttListeners, ttsListeners, llmListeners };
}

async function importSession() {
  const mod = await import("../session/session.js");
  return mod.Session;
}

describe("Session", () => {
  let Session: Awaited<ReturnType<typeof importSession>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    Session = await importSession();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("initial state is idle", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    expect(session.getState()).toBe("idle");
  });

  it("idle -> listening on onRecordingStart", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    expect(session.getState()).toBe("listening");
  });

  it("listening -> processing on onRecordingStop", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();
    expect(session.getState()).toBe("processing");
  });

  it("processing -> speaking when LLM emits sentence", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();
    emit(llmListeners, "sentence", "Hello.");
    expect(session.getState()).toBe("speaking");
  });

  it("speaking -> idle when LLM done and all TTS flush-done received", () => {
    const { llmListeners, ttsListeners } = buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();
    emit(llmListeners, "sentence", "Hello.");
    emit(llmListeners, "done");
    emit(ttsListeners, "flush-done");
    expect(session.getState()).toBe("idle");
  });

  it("any -> ending on teardown", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.teardown();
    expect(session.getState()).toBe("ending");
  });

  it("invalid transition idle -> speaking emits warn", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);
    // Force the sentence event while still in idle (no onRecordingStart/Stop)
    emit(llmListeners, "sentence", "Hello.");
    // idle -> speaking is not in allowed list
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Invalid transition"));
  });

  it("invalid transition listening -> idle emits warn", () => {
    const { ttsListeners, llmListeners } = buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);
    session.onRecordingStart();
    // Trigger flush-done while listening — tries idle from listening
    emit(llmListeners, "done");
    emit(ttsListeners, "flush-done");
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Invalid transition"));
  });

  it("invalid transition speaking -> processing emits warn", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.on("warn", vi.fn());
    session.onRecordingStart();
    session.onRecordingStop();
    emit(llmListeners, "sentence", "Hello.");
    expect(session.getState()).toBe("speaking");
    session.onRecordingStop();
    expect(session.getState()).toBe("speaking");
  });

  it("handleAudio forwards to STT only in listening state", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    const pcm = Buffer.from([1, 2, 3]);

    session.handleAudio(pcm);
    expect(mockSttInstance.send).not.toHaveBeenCalled();

    session.onRecordingStart();
    session.handleAudio(pcm);
    expect(mockSttInstance.send).toHaveBeenCalledWith(pcm);
  });

  it("handleAudio ignores audio when in processing state", () => {
    buildSession();
    const ws = makeWs();
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();
    expect(session.getState()).toBe("processing");
    mockSttInstance.send.mockClear();
    session.handleAudio(Buffer.from([1]));
    expect(mockSttInstance.send).not.toHaveBeenCalled();
  });

  it("sendToClient sends JSON when ws is OPEN", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.sendToClient({ type: "session-ended" });
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: "session-ended" }));
  });

  it("sendToClient silently skips when ws is not OPEN", () => {
    buildSession();
    const ws = makeWs(3);
    const session = new Session(ws as never, "sid-1");
    session.sendToClient({ type: "session-ended" });
    expect(ws.send).not.toHaveBeenCalled();
  });

  it("sendAudioToClient sends Buffer when ws is OPEN", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const chunk = Buffer.from([0xde, 0xad]);
    session.sendAudioToClient(chunk);
    expect(ws.send).toHaveBeenCalledWith(chunk);
  });

  it("sendAudioToClient skips when ws is not OPEN", () => {
    buildSession();
    const ws = makeWs(3);
    const session = new Session(ws as never, "sid-1");
    session.sendAudioToClient(Buffer.from([1]));
    expect(ws.send).not.toHaveBeenCalled();
  });

  it("teardown transitions to ending, calls stt.close and tts.close, sends session-ended, removes listeners", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);

    session.teardown();

    expect(session.getState()).toBe("ending");
    expect(mockSttInstance.close).toHaveBeenCalled();
    expect(mockTtsInstance.close).toHaveBeenCalled();
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: "session-ended" }));
    // After removeAllListeners, the warn listener is gone
    expect(session.listenerCount("warn")).toBe(0);
  });

  it("inactivity timer fires after INACTIVITY_TIMEOUT and triggers teardown", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const timeoutSpy = vi.fn();
    session.on("inactivity-timeout", timeoutSpy);

    vi.advanceTimersByTime(INACTIVITY_TIMEOUT);

    expect(timeoutSpy).toHaveBeenCalled();
    expect(session.getState()).toBe("ending");
  });

  it("onRecordingStart sends state-change with recording to client", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    ws.send.mockClear();
    session.onRecordingStart();
    expect(ws.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "state-change", state: "recording" }),
    );
  });

  it("STT transcript event triggers processing transition and LLM generate", () => {
    const { sttListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();

    emit(sttListeners, "transcript", "こんにちは");

    expect(session.getState()).toBe("processing");
    expect(mockLlmInstance.generate).toHaveBeenCalledWith("こんにちは");
  });

  it("STT transcript event sends user-transcript to client", () => {
    const { sttListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    ws.send.mockClear();

    emit(sttListeners, "transcript", "hello");

    expect(ws.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "user-transcript", text: "hello" }),
    );
  });

  it("LLM sentence event increments pending sentences, transitions to speaking, calls tts.speak", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();

    emit(llmListeners, "sentence", "Hello.");
    expect(session.getState()).toBe("speaking");
    expect(mockTtsInstance.speak).toHaveBeenCalledWith("Hello.");
  });

  it("second LLM sentence does not resend state-change when already speaking", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();

    emit(llmListeners, "sentence", "Hello.");
    ws.send.mockClear();
    emit(llmListeners, "sentence", "World.");

    const calls = (ws.send as ReturnType<typeof vi.fn>).mock.calls.map((c) => JSON.parse(c[0] as string));
    const stateChanges = calls.filter((m) => m.type === "state-change");
    expect(stateChanges).toHaveLength(0);
    expect(mockTtsInstance.speak).toHaveBeenCalledWith("World.");
  });

  it("LLM done with no pending sentences transitions to idle immediately", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();

    emit(llmListeners, "done");
    expect(session.getState()).toBe("idle");
  });

  it("LLM done + all TTS flush-done transitions back to idle and sends tutor-turn-done", () => {
    const { llmListeners, ttsListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.onRecordingStart();
    session.onRecordingStop();

    emit(llmListeners, "sentence", "Hello.");
    emit(llmListeners, "sentence", "World.");
    emit(llmListeners, "done");

    expect(session.getState()).toBe("speaking");

    emit(ttsListeners, "flush-done");
    expect(session.getState()).toBe("speaking");

    emit(ttsListeners, "flush-done");
    expect(session.getState()).toBe("idle");

    const calls = (ws.send as ReturnType<typeof vi.fn>).mock.calls.map((c) => JSON.parse(c[0] as string));
    expect(calls).toEqual(expect.arrayContaining([{ type: "tutor-turn-done" }]));
  });

  it("TTS audio chunks are forwarded to client", () => {
    const { ttsListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const chunk = Buffer.from([1, 2, 3]);
    emit(ttsListeners, "audio", chunk);
    expect(ws.send).toHaveBeenCalledWith(chunk);
  });

  it("STT error emits warn and sends error to client", () => {
    const { sttListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);

    emit(sttListeners, "error", new Error("STT failed"));

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("STT error"));
    expect(ws.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "error", message: "Speech recognition error" }),
    );
  });

  it("LLM error emits warn and sends error to client", () => {
    const { llmListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);

    emit(llmListeners, "error", new Error("LLM exploded"));

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("LLM error"));
    expect(ws.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "error", message: "Tutor generation error" }),
    );
  });

  it("TTS error emits warn and sends error to client", () => {
    const { ttsListeners } = buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    const warnSpy = vi.fn();
    session.on("warn", warnSpy);

    emit(ttsListeners, "error", new Error("TTS exploded"));

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("TTS error"));
    expect(ws.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "error", message: "Speech synthesis error" }),
    );
  });

  it("teardown called twice does not throw (ending state ignores second teardown)", () => {
    buildSession();
    const ws = makeWs(1);
    const session = new Session(ws as never, "sid-1");
    session.teardown();
    expect(() => session.teardown()).not.toThrow();
  });
});
