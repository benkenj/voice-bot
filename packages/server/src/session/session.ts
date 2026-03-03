import { EventEmitter } from "node:events";
import OpenAI from "openai";
import type { WebSocket } from "ws";
import type { ServerMessage, SessionState } from "@voice-bot/shared/types";
import { INACTIVITY_TIMEOUT } from "@voice-bot/shared/constants";
import { DeepgramBridge } from "../stt/deepgram-bridge.js";
import { LLMOrchestrator } from "../llm/orchestrator.js";
import { ElevenLabsBridge } from "../tts/elevenlabs-bridge.js";

export class Session extends EventEmitter {
  readonly sessionId: string;
  private state: SessionState = "idle";
  private inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private stt: DeepgramBridge;
  private llm: LLMOrchestrator;
  private tts: ElevenLabsBridge;
  private pendingSentences = 0;
  private llmDone = false;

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
      this.llm.generate(text);
    });
    this.stt.on("error", (err: unknown) => {
      this.emit("warn", `STT error: ${err}`);
      this.sendToClient({ type: "error", message: "Speech recognition error" });
    });
    this.stt.connect();

    this.tts = new ElevenLabsBridge(process.env.ELEVENLABS_API_KEY ?? "");
    this.tts.on("audio", (chunk: Buffer) => {
      this.sendAudioToClient(chunk);
    });
    this.tts.on("flush-done", () => {
      this.pendingSentences--;
      if (this.llmDone && this.pendingSentences <= 0) {
        this.llmDone = false;
        this.pendingSentences = 0;
        this.transition("idle");
        this.sendToClient({ type: "state-change", state: "idle" });
        this.sendToClient({ type: "tutor-turn-done" });
      }
    });
    this.tts.on("error", (err: Error) => {
      this.emit("warn", `TTS error: ${err.message}`);
      this.sendToClient({ type: "error", message: "Speech synthesis error" });
    });
    this.tts.connect();

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY ?? "" });
    this.llm = new LLMOrchestrator(openai);

    this.llm.on("token", (text: string) => {
      this.sendToClient({ type: "tutor-token", text });
    });
    this.llm.on("sentence", (text: string) => {
      this.pendingSentences++;
      if (this.state !== "speaking") {
        this.transition("speaking");
        this.sendToClient({ type: "state-change", state: "speaking" });
      }
      this.tts.speak(text);
      this.emit("llm-sentence", text);
      this.sendToClient({ type: "tutor-sentence-done" });
    });
    this.llm.on("done", () => {
      this.llmDone = true;
      if (this.pendingSentences <= 0) {
        this.llmDone = false;
        this.transition("idle");
        this.sendToClient({ type: "state-change", state: "idle" });
        this.sendToClient({ type: "tutor-turn-done" });
      }
    });
    this.llm.on("error", (err: Error) => {
      this.emit("warn", `LLM error: ${err.message}`);
      this.sendToClient({ type: "error", message: "Tutor generation error" });
    });

    this.llm.addGreeting();

    this.resetInactivityTimer();
  }

  getState(): SessionState {
    return this.state;
  }

  private transition(next: SessionState): void {
    const prev = this.state;
    if (prev === "ending") return;

    const allowed: Record<SessionState, SessionState[]> = {
      idle: ["listening", "processing", "ending"],
      listening: ["processing", "ending"],
      processing: ["idle", "speaking", "ending"],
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
    this.tts.close();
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
