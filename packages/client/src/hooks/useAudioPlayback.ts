import { useCallback, useRef, useState } from "react";

export function useAudioPlayback() {
  const [isPlaying, setIsPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const pendingRef = useRef(0);

  function getContext(): AudioContext {
    if (!ctxRef.current) {
      ctxRef.current = new AudioContext({ sampleRate: 24000 });
    }
    return ctxRef.current;
  }

  const playChunk = useCallback((pcmData: ArrayBuffer) => {
    const ctx = getContext();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const int16 = new Int16Array(pcmData);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(nextStartTimeRef.current, now);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    pendingRef.current++;
    setIsPlaying(true);

    source.onended = () => {
      pendingRef.current--;
      if (pendingRef.current <= 0) {
        pendingRef.current = 0;
        setIsPlaying(false);
      }
    };
  }, []);

  const reset = useCallback(() => {
    nextStartTimeRef.current = 0;
    pendingRef.current = 0;
    setIsPlaying(false);
  }, []);

  return { playChunk, reset, isPlaying };
}
