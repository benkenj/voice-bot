import { EventEmitter } from "node:events";
import type OpenAI from "openai";
import { buildSystemPrompt } from "./system-prompt.js";

type Message = { role: "system" | "user" | "assistant"; content: string };

const MAX_HISTORY_TURNS = 20;
const SENTENCE_BOUNDARY = /[.!?。！？]\s*$/;

export class LLMOrchestrator extends EventEmitter {
  private history: Message[] = [];
  private openai: OpenAI;

  constructor(openai: OpenAI) {
    super();
    this.openai = openai;
    this.history.push({ role: "system", content: buildSystemPrompt() });
  }

  async generate(userText: string): Promise<void> {
    this.history.push({ role: "user", content: userText });
    this.trimHistory();

    try {
      const stream = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: this.history,
        stream: true,
      });

      let sentenceBuffer = "";
      let fullResponse = "";

      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content;
        if (!token) continue;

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
    const systemPrompt = this.history[0];
    this.history = [systemPrompt];
  }

  private trimHistory(): void {
    if (this.history.length <= MAX_HISTORY_TURNS + 1) return;
    const systemPrompt = this.history[0];
    this.history = [systemPrompt, ...this.history.slice(-(MAX_HISTORY_TURNS))];
  }
}
