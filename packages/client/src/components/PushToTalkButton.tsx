import { useCallback, useEffect } from "react";

export type PTTState = "idle" | "recording" | "processing" | "speaking";

interface Props {
  onPressStart: () => void;
  onPressEnd: () => void;
  state: PTTState;
  disabled?: boolean;
}

function playBeep(frequency: number, duration: number) {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = frequency;
  gain.gain.value = 0.05;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.stop(ctx.currentTime + duration);
  setTimeout(() => void ctx.close(), duration * 1000 + 100);
}

const stateStyles: Record<PTTState, string> = {
  idle: "bg-zinc-800 border-zinc-600 hover:bg-zinc-700",
  recording: "bg-red-600 border-red-400 animate-pulse-recording",
  processing: "bg-amber-600 border-amber-400 animate-spin-processing",
  speaking: "bg-blue-600 border-blue-400 animate-ripple-speaking",
};

const stateLabels: Record<PTTState, string> = {
  idle: "Hold to talk",
  recording: "Recording...",
  processing: "Thinking...",
  speaking: "Speaking...",
};

export function PushToTalkButton({
  onPressStart,
  onPressEnd,
  state,
  disabled = false,
}: Props) {
  const isDisabled = disabled || state === "speaking" || state === "processing";

  const handlePressStart = useCallback(() => {
    if (isDisabled) return;
    playBeep(880, 0.08);
    onPressStart();
  }, [isDisabled, onPressStart]);

  const handlePressEnd = useCallback(() => {
    if (state !== "recording") return;
    playBeep(660, 0.08);
    onPressEnd();
  }, [state, onPressEnd]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      handlePressStart();
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code !== "Space") return;
      e.preventDefault();
      handlePressEnd();
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handlePressStart, handlePressEnd]);

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        disabled={isDisabled}
        onPointerDown={handlePressStart}
        onPointerUp={handlePressEnd}
        onPointerLeave={handlePressEnd}
        onTouchStart={handlePressStart}
        onTouchEnd={handlePressEnd}
        className={`flex h-20 w-20 items-center justify-center rounded-full border-2 transition-colors select-none ${stateStyles[state]} ${isDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
      >
        <MicIcon />
      </button>
      <span className="text-sm text-zinc-400">{stateLabels[state]}</span>
    </div>
  );
}

function MicIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="1" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="21" />
      <line x1="8" y1="21" x2="16" y2="21" />
    </svg>
  );
}
