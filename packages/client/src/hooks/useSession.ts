import { useCallback, useRef, useState } from "react";
import type { ClientMessage } from "@voice-bot/shared/types";

type ConnectionState = "disconnected" | "connecting" | "connected";
type UIState = "idle" | "recording" | "processing" | "speaking";

export interface ChatMessage {
  role: "user" | "tutor";
  text: string;
  isStreaming: boolean;
}

export function useSession() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("disconnected");
  const [uiState, setUIState] = useState<UIState>("idle");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const onAudioChunkRef = useRef<((data: ArrayBuffer) => void) | null>(null);
  const accumulatingTutorRef = useRef("");

  const connect = useCallback(() => {
    if (wsRef.current) return;
    setConnectionState("connecting");

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      setConnectionState("connected");
      sendMessage({ type: "start-session" });
    };

    ws.onmessage = (event: MessageEvent) => {
      if (event.data instanceof ArrayBuffer) {
        onAudioChunkRef.current?.(event.data);
        return;
      }

      try {
        const msg = JSON.parse(event.data as string);

        if (msg.type === "state-change") {
          const state = msg.state as UIState;
          setUIState(state);

          if (state === "speaking" && accumulatingTutorRef.current === "") {
            setChatMessages((prev) => [
              ...prev,
              { role: "tutor", text: "", isStreaming: true },
            ]);
          }
        }

        if (msg.type === "session-started") {
          setUIState("idle");
        }

        if (msg.type === "session-ended") {
          setUIState("idle");
        }

        if (msg.type === "user-transcript") {
          setChatMessages((prev) => [
            ...prev,
            { role: "user", text: msg.text, isStreaming: false },
          ]);
        }

        if (msg.type === "tutor-token") {
          accumulatingTutorRef.current += msg.text;
          const currentText = accumulatingTutorRef.current;
          setChatMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === "tutor" && last.isStreaming) {
              return [
                ...prev.slice(0, -1),
                { role: "tutor", text: currentText, isStreaming: true },
              ];
            }
            return [
              ...prev,
              { role: "tutor", text: currentText, isStreaming: true },
            ];
          });
        }

        if (msg.type === "tutor-turn-done") {
          const finalText = accumulatingTutorRef.current;
          accumulatingTutorRef.current = "";
          setChatMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === "tutor" && last.isStreaming) {
              return [
                ...prev.slice(0, -1),
                { role: "tutor", text: finalText, isStreaming: false },
              ];
            }
            return prev;
          });
        }

        if (msg.type === "error") {
          console.error("[session] server error:", msg.message);
        }
      } catch {
        // Ignore unparseable messages
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      setConnectionState("disconnected");
      setUIState("idle");
      accumulatingTutorRef.current = "";
    };

    ws.onerror = () => {
      // onclose will fire after this
    };
  }, []);

  const disconnect = useCallback(() => {
    if (!wsRef.current) return;
    sendMessage({ type: "end-session" });
    wsRef.current.close();
    wsRef.current = null;
    setConnectionState("disconnected");
    setUIState("idle");
    setChatMessages([]);
    accumulatingTutorRef.current = "";
  }, []);

  function sendMessage(msg: ClientMessage): void {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }

  const sendAudio = useCallback((pcm: ArrayBuffer): void => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(pcm);
    }
  }, []);

  const setOnAudioChunk = useCallback(
    (cb: (data: ArrayBuffer) => void) => {
      onAudioChunkRef.current = cb;
    },
    [],
  );

  return {
    connect,
    disconnect,
    sendMessage: useCallback(
      (msg: ClientMessage) => sendMessage(msg),
      [],
    ),
    sendAudio,
    setOnAudioChunk,
    uiState,
    isConnected: connectionState === "connected",
    connectionState,
    chatMessages,
  };
}
