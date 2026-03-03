import { useCallback, useRef, useState } from "react";
import type { ClientMessage, ServerMessage } from "@voice-bot/shared/types";

type SessionHookState = "disconnected" | "connecting" | "connected";

export function useSession() {
  const [connectionState, setConnectionState] =
    useState<SessionHookState>("disconnected");
  const [sessionState, setSessionState] = useState<string>("idle");
  const [messages, setMessages] = useState<ServerMessage[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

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
        // Binary audio from server -- handled by playback hook later
        return;
      }

      try {
        const msg: ServerMessage = JSON.parse(event.data as string);
        setMessages((prev) => [...prev, msg]);

        if (msg.type === "state-change") {
          setSessionState(msg.state);
        }
        if (msg.type === "session-started") {
          setSessionState("idle");
        }
        if (msg.type === "session-ended") {
          setSessionState("idle");
        }
      } catch {
        // Ignore unparseable messages
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      setConnectionState("disconnected");
      setSessionState("idle");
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
    setSessionState("idle");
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

  return {
    connect,
    disconnect,
    sendMessage: useCallback(
      (msg: ClientMessage) => sendMessage(msg),
      [],
    ),
    sendAudio,
    sessionState,
    isConnected: connectionState === "connected",
    connectionState,
    messages,
  };
}
