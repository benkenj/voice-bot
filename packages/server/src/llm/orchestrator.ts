import { EventEmitter } from "node:events";
import type { LLMProvider, LLMMessage } from "./provider.js";
import { buildSystemPrompt } from "./system-prompt.js";

const MAX_HISTORY_TURNS = 20;
const SENTENCE_BOUNDARY = /[.!?。！？]\s*$/;

export class LLMOrchestrator extends EventEmitter {
  private systemPrompt: string;
  private history: LLMMessage[] = [];
  private provider: LLMProvider;

  constructor(provider: LLMProvider) {
    super();
    this.provider = provider;
    this.systemPrompt = buildSystemPrompt();
  }

  async generate(userText: string): Promise<void> {
    this.history.push({ role: "user", content: userText });
    this.trimHistory();

    try {
      const stream = this.provider.stream({
        system: this.systemPrompt,
        messages: this.history,
      });

      let sentenceBuffer = "";
      let fullResponse = "";

      for await (const token of stream) {
        fullResponse += token;
        sentenceBuffer += token;
        this.emit("token", token);

        if (SENTENCE_BOUNDARY.test(sentenceBuffer)) {
          this.emit("sentence", sentenceBuffer.trim());
          sentenceBuffer = "";
        }
      }

      if (sentenceBuffer.trim()) {
        this.emit("sentence", sentenceBuffer.trim());
      }

      this.history.push({ role: "assistant", content: fullResponse });
      this.emit("done");
    } catch (err) {
      this.emit("error", err instanceof Error ? err : new Error(String(err)));
    }
  }

  async addGreeting(): Promise<void> {
    await this.generate("[Session started - greet the learner]");
  }

  reset(): void {
    this.history = [];
  }

  private trimHistory(): void {
    if (this.history.length <= MAX_HISTORY_TURNS) return;
    this.history = this.history.slice(-MAX_HISTORY_TURNS);
  }
}
