import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../env.js";
import type { LLMProvider, LLMMessage } from "../provider.js";

const MODEL = "gemini-2.0-flash";

export class GeminiProvider implements LLMProvider {
  private client: GoogleGenerativeAI;

  constructor() {
    this.client = new GoogleGenerativeAI(env.GEMINI_API_KEY!);
  }

  async *stream(opts: {
    system: string;
    messages: LLMMessage[];
  }): AsyncIterable<string> {
    const model = this.client.getGenerativeModel({
      model: MODEL,
      systemInstruction: opts.system,
    });

    const history = opts.messages.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const lastMessage = opts.messages.at(-1);
    if (!lastMessage) return;

    const chat = model.startChat({ history });
    const result = await chat.sendMessageStream(lastMessage.content);

    for await (const chunk of result.stream) {
      const token = chunk.text();
      if (token) yield token;
    }
  }
}
