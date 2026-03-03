import { useCallback, useRef, useState } from "react";
import { MIN_RECORDING_DURATION } from "@voice-bot/shared/constants";

export function useAudioCapture() {
  const [isCapturing, setIsCapturing] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const startTimeRef = useRef<number>(0);

  const startCapture = useCallback(
    async (onPCMChunk: (data: ArrayBuffer) => void) => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
        },
      });
      streamRef.current = stream;

      const ctx = new AudioContext({ sampleRate: 16000 });
      ctxRef.current = ctx;

      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      await ctx.audioWorklet.addModule(
        new URL("../audio/pcm-capture-processor.ts", import.meta.url),
      );

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const worklet = new AudioWorkletNode(ctx, "pcm-capture");
      workletRef.current = worklet;

      worklet.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
        onPCMChunk(e.data);
      };

      source.connect(worklet);
      worklet.connect(ctx.destination);

      startTimeRef.current = Date.now();
      setIsCapturing(true);
    },
    [],
  );

  const stopCapture = useCallback((): boolean => {
    const duration = Date.now() - startTimeRef.current;
    const tooShort = duration < MIN_RECORDING_DURATION;

    workletRef.current?.disconnect();
    workletRef.current = null;

    sourceRef.current?.disconnect();
    sourceRef.current = null;

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    if (ctxRef.current) {
      void ctxRef.current.close();
      ctxRef.current = null;
    }

    setIsCapturing(false);
    return !tooShort;
  }, []);

  return { startCapture, stopCapture, isCapturing };
}
