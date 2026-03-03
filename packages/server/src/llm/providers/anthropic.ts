import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../env.js";
import type { LLMProvider, LLMMessage } from "../provider.js";

const MODEL = "claude-sonnet-4-6";

export class AnthropicProvider implements LLMProvider {
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }

  async *stream(opts: {
    system: string;
    messages: LLMMessage[];
  }): AsyncIterable<string> {
    const response = await this.client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: opts.system,
      messages: opts.messages,
      stream: true,
    });

    for await (const chunk of response) {
      if (chunk.type !== "content_block_delta") continue;
      if (chunk.delta.type !== "text_delta") continue;
      const token = chunk.delta.text;
      if (token) yield token;
    }
  }
}
