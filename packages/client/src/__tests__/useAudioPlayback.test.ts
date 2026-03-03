import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useAudioPlayback } from "../hooks/useAudioPlayback";

function makeInt16Buffer(values: number[]): ArrayBuffer {
  const buf = new ArrayBuffer(values.length * 2);
  const view = new Int16Array(buf);
  values.forEach((v, i) => {
    view[i] = v;
  });
  return buf;
}

type MockSource = {
  buffer: AudioBuffer | null;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
};

function makeMockContext() {
  const sources: MockSource[] = [];

  const mockBuffer = {
    duration: 0.5,
    copyToChannel: vi.fn(),
  } as unknown as AudioBuffer;

  const ctx = {
    state: "running" as AudioContextState,
    currentTime: 0,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createBuffer: vi.fn(() => mockBuffer),
    createBufferSource: vi.fn(() => {
      const source: MockSource = {
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        onended: null,
      };
      sources.push(source);
      return source;
    }),
  };

  return { ctx, sources, mockBuffer };
}

describe("useAudioPlayback", () => {
  let ctx: ReturnType<typeof makeMockContext>["ctx"];
  let sources: ReturnType<typeof makeMockContext>["sources"];
  let mockBuffer: ReturnType<typeof makeMockContext>["mockBuffer"];

  beforeEach(() => {
    const mock = makeMockContext();
    ctx = mock.ctx;
    sources = mock.sources;
    mockBuffer = mock.mockBuffer;

    vi.stubGlobal("AudioContext", vi.fn(() => ctx));
  });

  it("creates an AudioBuffer at 24000 sample rate", () => {
    const { result } = renderHook(() => useAudioPlayback());
    const pcm = makeInt16Buffer([0, 16383, -16384]);

    act(() => {
      result.current.playChunk(pcm);
    });

    expect(ctx.createBuffer).toHaveBeenCalledWith(1, 3, 24000);
  });

  it("converts Int16 PCM to Float32 correctly", () => {
    const { result } = renderHook(() => useAudioPlayback());
    const pcm = makeInt16Buffer([32767, -32768, 0]);

    act(() => {
      result.current.playChunk(pcm);
    });

    expect(mockBuffer.copyToChannel).toHaveBeenCalledOnce();
    const float32 = (mockBuffer.copyToChannel as ReturnType<typeof vi.fn>).mock.calls[0][0] as Float32Array;

    expect(float32[0]).toBeCloseTo(32767 / 32768, 4);
    expect(float32[1]).toBeCloseTo(-32768 / 32768, 4);
    expect(float32[2]).toBeCloseTo(0, 4);
  });

  it("schedules second chunk to start after first ends (gapless)", () => {
    const { result } = renderHook(() => useAudioPlayback());

    act(() => {
      result.current.playChunk(makeInt16Buffer([100]));
    });

    const firstStartCall = sources[0].start.mock.calls[0][0] as number;

    act(() => {
      result.current.playChunk(makeInt16Buffer([200]));
    });

    const secondStartCall = sources[1].start.mock.calls[0][0] as number;

    // second chunk should start at firstStart + buffer.duration (0.5)
    expect(secondStartCall).toBeCloseTo(firstStartCall + 0.5, 5);
  });

  it("isPlaying becomes true when a chunk is playing", () => {
    const { result } = renderHook(() => useAudioPlayback());
    expect(result.current.isPlaying).toBe(false);

    act(() => {
      result.current.playChunk(makeInt16Buffer([1, 2, 3]));
    });

    expect(result.current.isPlaying).toBe(true);
  });

  it("isPlaying becomes false when all pending sources complete", () => {
    const { result } = renderHook(() => useAudioPlayback());

    act(() => {
      result.current.playChunk(makeInt16Buffer([1]));
      result.current.playChunk(makeInt16Buffer([2]));
    });

    expect(result.current.isPlaying).toBe(true);

    act(() => {
      sources[0].onended?.();
    });

    expect(result.current.isPlaying).toBe(true);

    act(() => {
      sources[1].onended?.();
    });

    expect(result.current.isPlaying).toBe(false);
  });

  it("reset clears pending count and sets isPlaying to false", () => {
    const { result } = renderHook(() => useAudioPlayback());

    act(() => {
      result.current.playChunk(makeInt16Buffer([1]));
    });

    expect(result.current.isPlaying).toBe(true);

    act(() => {
      result.current.reset();
    });

    expect(result.current.isPlaying).toBe(false);
  });
});
