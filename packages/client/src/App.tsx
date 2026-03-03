import { useCallback, useEffect } from "react";
import { useSession } from "./hooks/useSession";
import { useAudioCapture } from "./hooks/useAudioCapture";
import { useAudioPlayback } from "./hooks/useAudioPlayback";
import { PushToTalkButton } from "./components/PushToTalkButton";
import { Transcript } from "./components/Transcript";
import { SessionControls } from "./components/SessionControls";

export function App() {
  const session = useSession();
  const capture = useAudioCapture();
  const playback = useAudioPlayback();

  useEffect(() => {
    session.setOnAudioChunk((data) => playback.playChunk(data));
  }, [session.setOnAudioChunk, playback.playChunk]);

  const isSessionActive =
    session.connectionState === "connected" ||
    session.connectionState === "connecting";

  const handleStart = useCallback(() => {
    session.connect();
  }, [session.connect]);

  const handleEnd = useCallback(() => {
    session.disconnect();
    playback.reset();
  }, [session.disconnect, playback.reset]);

  const handlePressStart = useCallback(() => {
    session.sendMessage({ type: "audio-start" });
    void capture.startCapture((pcm) => session.sendAudio(pcm));
  }, [session.sendMessage, capture.startCapture, session.sendAudio]);

  const handlePressEnd = useCallback(() => {
    const wasLongEnough = capture.stopCapture();
    if (wasLongEnough) {
      session.sendMessage({ type: "audio-stop" });
    }
  }, [capture.stopCapture, session.sendMessage]);

  if (!isSessionActive) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <h1 className="text-3xl font-light tracking-tight text-zinc-300">
          Voice Tutor
        </h1>
        <p className="text-sm text-zinc-500">
          Practice Japanese with an AI tutor
        </p>
        <SessionControls
          onStart={handleStart}
          onEnd={handleEnd}
          isConnected={session.isConnected}
          isSessionActive={false}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <h1 className="text-sm font-medium text-zinc-400">Voice Tutor</h1>
        <SessionControls
          onStart={handleStart}
          onEnd={handleEnd}
          isConnected={session.isConnected}
          isSessionActive={true}
        />
      </header>

      <Transcript messages={session.chatMessages} />

      <div className="flex justify-center border-t border-zinc-800 py-6">
        <PushToTalkButton
          onPressStart={handlePressStart}
          onPressEnd={handlePressEnd}
          state={session.uiState}
          disabled={!session.isConnected}
        />
      </div>
    </div>
  );
}
