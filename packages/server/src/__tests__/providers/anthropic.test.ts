import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "anthropic");

vi.mock("dotenv", () => ({ config: vi.fn() }));

const mockCreate = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: vi.fn(() => ({
    messages: { create: mockCreate },
  })),
}));

async function importProvider() {
  const mod = await import("../../llm/providers/anthropic.js");
  return mod.AnthropicProvider;
}

describe("AnthropicProvider", () => {
  let AnthropicProvider: Awaited<ReturnType<typeof importProvider>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    AnthropicProvider = await importProvider();
  });

  it("yields text tokens from content_block_delta events", async () => {
    async function* fakeStream() {
      yield { type: "content_block_delta", delta: { type: "text_delta", text: "Hello" } };
      yield { type: "ping" };
      yield { type: "content_block_delta", delta: { type: "text_delta", text: " world." } };
    }
    mockCreate.mockResolvedValue(fakeStream());

    const provider = new AnthropicProvider();
    const tokens: string[] = [];
    for await (const t of provider.stream({ system: "test", messages: [{ role: "user", content: "hi" }] })) {
      tokens.push(t);
    }

    expect(tokens).toEqual(["Hello", " world."]);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ stream: true, system: "test" }),
    );
  });

  it("propagates errors from the SDK", async () => {
    mockCreate.mockRejectedValue(new Error("Anthropic API error"));

    const provider = new AnthropicProvider();
    await expect(async () => {
      for await (const _ of provider.stream({ system: "test", messages: [{ role: "user", content: "hi" }] })) {
        // consume
      }
    }).rejects.toThrow("Anthropic API error");
  });
});
