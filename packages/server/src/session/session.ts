import { EventEmitter } from "node:events";
import type { WebSocket } from "ws";
import type { ServerMessage, SessionState } from "@voice-bot/shared/types";
import { INACTIVITY_TIMEOUT } from "@voice-bot/shared/constants";
import { DeepgramBridge } from "../stt/deepgram-bridge.js";

export class Session extends EventEmitter {
  readonly sessionId: string;
  private state: SessionState = "idle";
  private inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private stt: DeepgramBridge;

  constructor(
    readonly ws: WebSocket,
    sessionId: string,
  ) {
    super();
    this.sessionId = sessionId;

    this.stt = new DeepgramBridge(process.env.DEEPGRAM_API_KEY ?? "");
    this.stt.on("transcript", (text: string) => {
      this.resetInactivityTimer();
      this.sendToClient({ type: "user-transcript", text });
      this.transition("processing");
    });
    this.stt.on("error", (err: unknown) => {
      this.emit("warn", `STT error: ${err}`);
      this.sendToClient({ type: "error", message: "Speech recognition error" });
    });
    this.stt.connect();

    this.resetInactivityTimer();
  }

  getState(): SessionState {
    return this.state;
  }

  private transition(next: SessionState): void {
    const prev = this.state;
    if (prev === "ending") return;

    const allowed: Record<SessionState, SessionState[]> = {
      idle: ["listening", "ending"],
      listening: ["processing", "ending"],
      processing: ["speaking", "ending"],
      speaking: ["idle", "ending"],
      ending: [],
    };

    if (!allowed[prev].includes(next)) {
      this.emit(
        "warn",
        `Invalid transition ${prev} -> ${next}, ignoring`,
      );
      return;
    }

    this.state = next;
    this.emit("state-change", next, prev);
  }

  handleAudio(pcm: Buffer): void {
    if (this.state !== "listening") return;
    this.resetInactivityTimer();
    this.emit("audio", pcm);
    this.stt.send(pcm);
  }

  onRecordingStart(): void {
    this.resetInactivityTimer();
    this.transition("listening");
    this.sendToClient({ type: "state-change", state: "recording" });
  }

  onRecordingStop(): void {
    this.resetInactivityTimer();
    this.transition("processing");
    this.sendToClient({ type: "state-change", state: "processing" });
  }

  sendToClient(msg: ServerMessage): void {
    if (this.ws.readyState !== this.ws.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  sendAudioToClient(chunk: Buffer): void {
    if (this.ws.readyState !== this.ws.OPEN) return;
    this.ws.send(chunk);
  }

  teardown(): void {
    this.transition("ending");
    this.stt.close();
    this.clearInactivityTimer();
    this.sendToClient({ type: "session-ended" });
    this.removeAllListeners();
  }

  private resetInactivityTimer(): void {
    this.clearInactivityTimer();
    this.inactivityTimer = setTimeout(() => {
      this.emit("inactivity-timeout");
      this.teardown();
    }, INACTIVITY_TIMEOUT);
  }

  private clearInactivityTimer(): void {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }
}
