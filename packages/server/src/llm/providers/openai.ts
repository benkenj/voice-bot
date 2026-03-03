import OpenAI from "openai";
import { env } from "../../env.js";
import type { LLMProvider, LLMMessage } from "../provider.js";

const MODEL = "gpt-4o";

export class OpenAIProvider implements LLMProvider {
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }

  async *stream(opts: {
    system: string;
    messages: LLMMessage[];
  }): AsyncIterable<string> {
    const response = await this.client.chat.completions.create({
      model: MODEL,
      stream: true,
      messages: [
        { role: "system", content: opts.system },
        ...opts.messages,
      ],
    });

    for await (const chunk of response) {
      const token = chunk.choices[0]?.delta?.content;
      if (token) yield token;
    }
  }
}
