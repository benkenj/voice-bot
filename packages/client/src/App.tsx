import type { SessionState } from "@voice-bot/shared/types";

export function App() {
  const _state: SessionState = "idle";

  return (
    <div className="flex min-h-screen items-center justify-center">
      <h1 className="text-4xl font-bold">Voice Tutor</h1>
    </div>
  );
}
