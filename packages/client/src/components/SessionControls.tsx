interface Props {
  onStart: () => void;
  onEnd: () => void;
  isConnected: boolean;
  isSessionActive: boolean;
}

const statusColors = {
  connected: "bg-green-500",
  disconnected: "bg-red-500",
  connecting: "bg-yellow-500",
};

export function SessionControls({
  onStart,
  onEnd,
  isConnected,
  isSessionActive,
}: Props) {
  const statusKey = isConnected
    ? "connected"
    : isSessionActive
      ? "connecting"
      : "disconnected";

  if (!isSessionActive) {
    return (
      <div className="flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={onStart}
          className="rounded-xl bg-blue-600 px-8 py-3 text-lg font-medium text-white transition-colors hover:bg-blue-500"
        >
          Start Session
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-2">
        <div className={`h-2 w-2 rounded-full ${statusColors[statusKey]}`} />
        <span className="text-xs text-zinc-500">
          {statusKey === "connected"
            ? "Connected"
            : statusKey === "connecting"
              ? "Connecting..."
              : "Disconnected"}
        </span>
      </div>
      <button
        type="button"
        onClick={onEnd}
        className="rounded-lg border border-zinc-700 px-3 py-1 text-xs text-zinc-400 transition-colors hover:border-zinc-500 hover:text-zinc-200"
      >
        End Session
      </button>
    </div>
  );
}
