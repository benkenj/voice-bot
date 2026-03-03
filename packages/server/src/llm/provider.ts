import { AnthropicProvider } from "./providers/anthropic.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GeminiProvider } from "./providers/gemini.js";

export type LLMMessage = { role: "user" | "assistant"; content: string };

export interface LLMProvider {
  stream(opts: {
    system: string;
    messages: LLMMessage[];
  }): AsyncIterable<string>;
}

export type ProviderName = "anthropic" | "openai" | "gemini";

export function createProvider(name: ProviderName): LLMProvider {
  switch (name) {
    case "anthropic":
      return new AnthropicProvider();
    case "openai":
      return new OpenAIProvider();
    case "gemini":
      return new GeminiProvider();
  }
}
