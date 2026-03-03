import { EventEmitter } from "node:events";
import { createClient, LiveTranscriptionEvents } from "@deepgram/sdk";
import type { ListenLiveClient } from "@deepgram/sdk";
import { DEEPGRAM_KEEPALIVE_INTERVAL, DEEPGRAM_SAMPLE_RATE } from "@voice-bot/shared/constants";

export class DeepgramBridge extends EventEmitter {
  private connection: ListenLiveClient | null = null;
  private keepAliveInterval: ReturnType<typeof setInterval> | null = null;
  private buffer = "";

  constructor(private readonly apiKey: string) {
    super();
  }

  connect(): void {
    const client = createClient(this.apiKey);

    this.connection = client.listen.live({
      model: "nova-3",
      language: "multi",
      encoding: "linear16",
      sample_rate: DEEPGRAM_SAMPLE_RATE,
      channels: 1,
      punctuate: true,
      interim_results: true,
      endpointing: 300,
      smart_format: true,
    });

    this.connection.on(LiveTranscriptionEvents.Open, () => {
      this.keepAliveInterval = setInterval(() => {
        this.connection?.keepAlive();
      }, DEEPGRAM_KEEPALIVE_INTERVAL);
    });

    this.connection.on(LiveTranscriptionEvents.Transcript, (data) => {
      const transcript: string =
        data.channel?.alternatives[0]?.transcript ?? "";
      if (!transcript) return;

      if (data.is_final) {
        this.buffer += (this.buffer ? " " : "") + transcript;
      }

      if (data.speech_final && this.buffer) {
        this.emit("transcript", this.buffer);
        this.buffer = "";
      }
    });

    this.connection.on(LiveTranscriptionEvents.Error, (err) => {
      this.emit("error", err);
    });

    this.connection.on(LiveTranscriptionEvents.Close, () => {
      this.clearKeepAlive();
      this.emit("close");
    });
  }

  send(pcm: Buffer): void {
    this.connection?.send(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength));
  }

  close(): void {
    this.clearKeepAlive();
    this.connection?.requestClose();
    this.connection = null;
  }

  private clearKeepAlive(): void {
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
      this.keepAliveInterval = null;
    }
  }
}
