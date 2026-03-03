import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "openai");

vi.mock("dotenv", () => ({ config: vi.fn() }));

const mockCreate = vi.fn();

vi.mock("openai", () => ({
  default: vi.fn(() => ({
    chat: { completions: { create: mockCreate } },
  })),
}));

async function importProvider() {
  const mod = await import("../../llm/providers/openai.js");
  return mod.OpenAIProvider;
}

describe("OpenAIProvider", () => {
  let OpenAIProvider: Awaited<ReturnType<typeof importProvider>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    OpenAIProvider = await importProvider();
  });

  it("yields text tokens from choices delta content", async () => {
    async function* fakeStream() {
      yield { choices: [{ delta: { content: "Hello" } }] };
      yield { choices: [{ delta: { content: null } }] };
      yield { choices: [{ delta: { content: " world." } }] };
    }
    mockCreate.mockResolvedValue(fakeStream());

    const provider = new OpenAIProvider();
    const tokens: string[] = [];
    for await (const t of provider.stream({ system: "test", messages: [{ role: "user", content: "hi" }] })) {
      tokens.push(t);
    }

    expect(tokens).toEqual(["Hello", " world."]);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ stream: true }),
    );
  });

  it("prepends system message to messages array", async () => {
    async function* fakeStream() {
      yield { choices: [{ delta: { content: "ok" } }] };
    }
    mockCreate.mockResolvedValue(fakeStream());

    const provider = new OpenAIProvider();
    for await (const _ of provider.stream({ system: "be helpful", messages: [{ role: "user", content: "hi" }] })) {
      // consume
    }

    const callArgs = mockCreate.mock.calls[0][0];
    expect(callArgs.messages[0]).toEqual({ role: "system", content: "be helpful" });
    expect(callArgs.messages[1]).toEqual({ role: "user", content: "hi" });
  });

  it("propagates errors from the SDK", async () => {
    mockCreate.mockRejectedValue(new Error("OpenAI API error"));

    const provider = new OpenAIProvider();
    await expect(async () => {
      for await (const _ of provider.stream({ system: "test", messages: [{ role: "user", content: "hi" }] })) {
        // consume
      }
    }).rejects.toThrow("OpenAI API error");
  });
});
