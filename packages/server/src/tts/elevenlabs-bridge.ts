import { EventEmitter } from "node:events";
import WebSocket from "ws";
import { VOICE_ID, SAMPLE_RATE } from "@voice-bot/shared/constants";

const ELEVENLABS_WS_URL = `wss://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}/stream-input?model_id=eleven_multilingual_v2&output_format=pcm_${SAMPLE_RATE}`;

export class ElevenLabsBridge extends EventEmitter {
  private ws: WebSocket | null = null;
  private apiKey: string;

  constructor(apiKey: string) {
    super();
    this.apiKey = apiKey;
  }

  connect(): void {
    this.ws = new WebSocket(ELEVENLABS_WS_URL);

    this.ws.on("open", () => {
      this.ws!.send(
        JSON.stringify({
          text: " ",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.3,
            use_speaker_boost: true,
          },
          generation_config: {
            chunk_length_schedule: [50, 120, 200, 260],
          },
          xi_api_key: this.apiKey,
        }),
      );
      this.emit("connected");
    });

    this.ws.on("message", (data: WebSocket.Data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.audio) {
          this.emit("audio", Buffer.from(msg.audio, "base64"));
        }
        if (msg.isFinal) {
          this.emit("flush-done");
        }
      } catch {
        this.emit("error", new Error("Failed to parse ElevenLabs message"));
      }
    });

    this.ws.on("error", (err: Error) => {
      this.emit("error", err);
    });

    this.ws.on("close", () => {
      this.emit("closed");
    });
  }

  speak(sentence: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ text: sentence + " ", flush: true }));
  }

  close(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ text: "" }));
    this.ws.close();
    this.ws = null;
  }

  isReady(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
