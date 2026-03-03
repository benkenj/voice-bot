import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventEmitter } from "node:events";
import { VOICE_ID, SAMPLE_RATE } from "@voice-bot/shared/constants";

class MockWebSocket extends EventEmitter {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState: number;
  send = vi.fn();
  close = vi.fn();

  constructor(public url: string) {
    super();
    this.readyState = MockWebSocket.CONNECTING;
  }

  simulateOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.emit("open");
  }

  simulateMessage(data: unknown) {
    this.emit("message", typeof data === "string" ? data : JSON.stringify(data));
  }

  simulateClose() {
    this.readyState = MockWebSocket.CLOSED;
    this.emit("close");
  }

  simulateError(err: Error) {
    this.emit("error", err);
  }
}

let lastMockWs: MockWebSocket;

vi.mock("ws", () => {
  const MockWS = vi.fn().mockImplementation((url: string) => {
    lastMockWs = new MockWebSocket(url);
    return lastMockWs;
  });
  (MockWS as unknown as { OPEN: number }).OPEN = 1;
  (MockWS as unknown as { CONNECTING: number }).CONNECTING = 0;
  (MockWS as unknown as { CLOSING: number }).CLOSING = 2;
  (MockWS as unknown as { CLOSED: number }).CLOSED = 3;
  return { default: MockWS };
});

async function importBridge() {
  const mod = await import("../tts/elevenlabs-bridge.js");
  return mod.ElevenLabsBridge;
}

describe("ElevenLabsBridge", () => {
  let ElevenLabsBridge: Awaited<ReturnType<typeof importBridge>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    ElevenLabsBridge = await importBridge();
  });

  it("connect creates WebSocket with URL containing voice ID and sample rate", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();

    expect(lastMockWs.url).toContain(VOICE_ID);
    expect(lastMockWs.url).toContain(`pcm_${SAMPLE_RATE}`);
    expect(lastMockWs.url).toContain("wss://api.elevenlabs.io");
  });

  it("on open, sends initial config with xi_api_key, voice_settings, generation_config", () => {
    const bridge = new ElevenLabsBridge("my-api-key");
    bridge.connect();
    lastMockWs.simulateOpen();

    expect(lastMockWs.send).toHaveBeenCalledOnce();
    const payload = JSON.parse((lastMockWs.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(payload.xi_api_key).toBe("my-api-key");
    expect(payload.voice_settings).toBeDefined();
    expect(payload.voice_settings.stability).toBeDefined();
    expect(payload.generation_config).toBeDefined();
    expect(payload.generation_config.chunk_length_schedule).toBeInstanceOf(Array);
  });

  it("on open emits connected event", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const connectedSpy = vi.fn();
    bridge.on("connected", connectedSpy);
    bridge.connect();
    lastMockWs.simulateOpen();
    expect(connectedSpy).toHaveBeenCalled();
  });

  it("speak sends text with flush:true when connected", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    lastMockWs.simulateOpen();
    lastMockWs.send.mockClear();

    bridge.speak("Hello world");

    expect(lastMockWs.send).toHaveBeenCalledOnce();
    const payload = JSON.parse((lastMockWs.send as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(payload.text).toContain("Hello world");
    expect(payload.flush).toBe(true);
  });

  it("speak does nothing when not connected", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    // readyState is CONNECTING, not OPEN

    bridge.speak("Hello world");
    expect(lastMockWs.send).not.toHaveBeenCalled();
  });

  it("speak does nothing when no ws exists", () => {
    const bridge = new ElevenLabsBridge("api-key");
    // Never called connect
    expect(() => bridge.speak("Hello")).not.toThrow();
  });

  it("audio messages decode base64 and emit audio event with Buffer", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const audioSpy = vi.fn();
    bridge.on("audio", audioSpy);
    bridge.connect();
    lastMockWs.simulateOpen();

    const rawData = Buffer.from([1, 2, 3, 4, 5]);
    const base64 = rawData.toString("base64");
    lastMockWs.simulateMessage({ audio: base64 });

    expect(audioSpy).toHaveBeenCalledOnce();
    const received: Buffer = audioSpy.mock.calls[0][0];
    expect(Buffer.isBuffer(received)).toBe(true);
    expect(received).toEqual(rawData);
  });

  it("isFinal messages emit flush-done", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const flushSpy = vi.fn();
    bridge.on("flush-done", flushSpy);
    bridge.connect();
    lastMockWs.simulateOpen();

    lastMockWs.simulateMessage({ isFinal: true });

    expect(flushSpy).toHaveBeenCalledOnce();
  });

  it("invalid JSON emits error", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const errorSpy = vi.fn();
    bridge.on("error", errorSpy);
    bridge.connect();
    lastMockWs.simulateOpen();

    lastMockWs.emit("message", "not valid json{{");

    expect(errorSpy).toHaveBeenCalledWith(expect.any(Error));
  });

  it("close sends empty text and closes WebSocket connection", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    lastMockWs.simulateOpen();
    lastMockWs.send.mockClear();

    bridge.close();

    expect(lastMockWs.send).toHaveBeenCalledWith(JSON.stringify({ text: "" }));
    expect(lastMockWs.close).toHaveBeenCalled();
  });

  it("close does nothing when not connected", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    // readyState is CONNECTING, not OPEN

    expect(() => bridge.close()).not.toThrow();
    expect(lastMockWs.send).not.toHaveBeenCalled();
    expect(lastMockWs.close).not.toHaveBeenCalled();
  });

  it("isReady returns true when ws is OPEN", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    lastMockWs.simulateOpen();
    expect(bridge.isReady()).toBe(true);
  });

  it("isReady returns false before connect", () => {
    const bridge = new ElevenLabsBridge("api-key");
    expect(bridge.isReady()).toBe(false);
  });

  it("isReady returns false when ws is CONNECTING", () => {
    const bridge = new ElevenLabsBridge("api-key");
    bridge.connect();
    expect(bridge.isReady()).toBe(false);
  });

  it("ws error event is re-emitted as error", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const errorSpy = vi.fn();
    bridge.on("error", errorSpy);
    bridge.connect();

    const err = new Error("connection refused");
    lastMockWs.simulateError(err);

    expect(errorSpy).toHaveBeenCalledWith(err);
  });

  it("ws close event emits closed", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const closedSpy = vi.fn();
    bridge.on("closed", closedSpy);
    bridge.connect();
    lastMockWs.simulateClose();
    expect(closedSpy).toHaveBeenCalled();
  });

  it("message with both audio and isFinal emits both events", () => {
    const bridge = new ElevenLabsBridge("api-key");
    const audioSpy = vi.fn();
    const flushSpy = vi.fn();
    bridge.on("audio", audioSpy);
    bridge.on("flush-done", flushSpy);
    bridge.connect();
    lastMockWs.simulateOpen();

    const rawData = Buffer.from([9, 8, 7]);
    lastMockWs.simulateMessage({ audio: rawData.toString("base64"), isFinal: true });

    expect(audioSpy).toHaveBeenCalled();
    expect(flushSpy).toHaveBeenCalled();
  });
});
