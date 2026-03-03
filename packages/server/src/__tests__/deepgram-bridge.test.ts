import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";
import {
  DEEPGRAM_KEEPALIVE_INTERVAL,
  DEEPGRAM_SAMPLE_RATE,
} from "@voice-bot/shared/constants";

class MockLiveConnection extends EventEmitter {
  keepAlive = vi.fn();
  send = vi.fn();
  requestClose = vi.fn();
}

let mockConnection: MockLiveConnection;

vi.mock("@deepgram/sdk", () => {
  return {
    createClient: vi.fn(() => ({
      listen: {
        live: vi.fn((opts: unknown) => {
          mockConnection = new MockLiveConnection();
          (mockConnection as unknown as { _opts: unknown })._opts = opts;
          return mockConnection;
        }),
      },
    })),
    LiveTranscriptionEvents: {
      Open: "open",
      Transcript: "transcript",
      Error: "error",
      Close: "close",
    },
  };
});

async function importBridge() {
  const mod = await import("../stt/deepgram-bridge.js");
  return mod.DeepgramBridge;
}

function makeTranscriptData(
  transcript: string,
  is_final: boolean,
  speech_final: boolean,
) {
  return {
    channel: { alternatives: [{ transcript }] },
    is_final,
    speech_final,
  };
}

describe("DeepgramBridge", () => {
  let DeepgramBridge: Awaited<ReturnType<typeof importBridge>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    DeepgramBridge = await importBridge();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("connect creates a live connection with correct model options", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();

    const opts = (mockConnection as unknown as { _opts: Record<string, unknown> })._opts;
    expect(opts.model).toBe("nova-3");
    expect(opts.language).toBe("multi");
    expect(opts.encoding).toBe("linear16");
    expect(opts.sample_rate).toBe(DEEPGRAM_SAMPLE_RATE);
    expect(opts.channels).toBe(1);
    expect(opts.punctuate).toBe(true);
    expect(opts.interim_results).toBe(true);
  });

  it("interim results (is_final=false) are not accumulated in buffer", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("interim", false, false));
    mockConnection.emit("transcript", makeTranscriptData("", false, true));

    expect(transcriptSpy).not.toHaveBeenCalled();
  });

  it("final results (is_final=true, speech_final=false) accumulate in buffer without emitting", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("Hello", true, false));
    mockConnection.emit("transcript", makeTranscriptData("world", true, false));

    expect(transcriptSpy).not.toHaveBeenCalled();
  });

  it("speech_final=true emits transcript with full buffered text and clears buffer", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("Hello", true, false));
    mockConnection.emit("transcript", makeTranscriptData("world", true, true));

    expect(transcriptSpy).toHaveBeenCalledOnce();
    expect(transcriptSpy).toHaveBeenCalledWith("Hello world");
  });

  it("multiple final chunks concatenate with spaces", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("One", true, false));
    mockConnection.emit("transcript", makeTranscriptData("two", true, false));
    mockConnection.emit("transcript", makeTranscriptData("three", true, true));

    expect(transcriptSpy).toHaveBeenCalledWith("One two three");
  });

  it("after speech_final buffer is cleared for next utterance", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("First", true, true));
    mockConnection.emit("transcript", makeTranscriptData("Second", true, true));

    expect(transcriptSpy).toHaveBeenCalledTimes(2);
    expect(transcriptSpy).toHaveBeenNthCalledWith(1, "First");
    expect(transcriptSpy).toHaveBeenNthCalledWith(2, "Second");
  });

  it("empty transcript strings are ignored", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const transcriptSpy = vi.fn();
    bridge.on("transcript", transcriptSpy);

    mockConnection.emit("transcript", makeTranscriptData("", true, false));
    mockConnection.emit("transcript", makeTranscriptData("", true, true));

    expect(transcriptSpy).not.toHaveBeenCalled();
  });

  it("missing channel data does not throw", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    expect(() => {
      mockConnection.emit("transcript", { is_final: true, speech_final: true });
    }).not.toThrow();
  });

  it("error events from Deepgram are re-emitted", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const errorSpy = vi.fn();
    bridge.on("error", errorSpy);

    const err = new Error("network error");
    mockConnection.emit("error", err);

    expect(errorSpy).toHaveBeenCalledWith(err);
  });

  it("send forwards PCM buffer to connection", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();

    const pcm = Buffer.from([1, 2, 3, 4]);
    bridge.send(pcm);

    expect(mockConnection.send).toHaveBeenCalled();
  });

  it("close calls requestClose and clears keepAlive interval", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    mockConnection.emit("open");
    expect(mockConnection.keepAlive).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DEEPGRAM_KEEPALIVE_INTERVAL);
    expect(mockConnection.keepAlive).toHaveBeenCalled();

    bridge.close();
    expect(mockConnection.requestClose).toHaveBeenCalled();

    const callCount = (mockConnection.keepAlive as ReturnType<typeof vi.fn>).mock.calls.length;
    vi.advanceTimersByTime(DEEPGRAM_KEEPALIVE_INTERVAL * 3);
    expect(mockConnection.keepAlive).toHaveBeenCalledTimes(callCount);
  });

  it("keepAlive interval is set on connection open", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();

    mockConnection.emit("open");
    vi.advanceTimersByTime(DEEPGRAM_KEEPALIVE_INTERVAL);
    expect(mockConnection.keepAlive).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(DEEPGRAM_KEEPALIVE_INTERVAL);
    expect(mockConnection.keepAlive).toHaveBeenCalledTimes(2);
  });

  it("close event from connection clears keepAlive and emits close", () => {
    const bridge = new DeepgramBridge("api-key");
    bridge.connect();
    const closeSpy = vi.fn();
    bridge.on("close", closeSpy);

    mockConnection.emit("open");
    mockConnection.emit("close");

    vi.advanceTimersByTime(DEEPGRAM_KEEPALIVE_INTERVAL * 2);
    expect(mockConnection.keepAlive).not.toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalled();
  });
});
