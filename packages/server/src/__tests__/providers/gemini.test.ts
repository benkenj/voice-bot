import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "gemini");

vi.mock("dotenv", () => ({ config: vi.fn() }));

const mockSendMessageStream = vi.fn();
const mockStartChat = vi.fn(() => ({
  sendMessageStream: mockSendMessageStream,
}));
const mockGetGenerativeModel = vi.fn(() => ({
  startChat: mockStartChat,
}));

vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn(() => ({
    getGenerativeModel: mockGetGenerativeModel,
  })),
}));

async function importProvider() {
  const mod = await import("../../llm/providers/gemini.js");
  return mod.GeminiProvider;
}

describe("GeminiProvider", () => {
  let GeminiProvider: Awaited<ReturnType<typeof importProvider>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    GeminiProvider = await importProvider();
  });

  it("yields text tokens from stream chunks", async () => {
    async function* fakeStream() {
      yield { text: () => "Hello" };
      yield { text: () => " world." };
    }
    mockSendMessageStream.mockResolvedValue({ stream: fakeStream() });

    const provider = new GeminiProvider();
    const tokens: string[] = [];
    for await (const t of provider.stream({
      system: "test",
      messages: [
        { role: "user", content: "first" },
        { role: "assistant", content: "reply" },
        { role: "user", content: "hi" },
      ],
    })) {
      tokens.push(t);
    }

    expect(tokens).toEqual(["Hello", " world."]);
    expect(mockSendMessageStream).toHaveBeenCalledWith("hi");
  });

  it("maps assistant role to model in history", async () => {
    async function* fakeStream() {
      yield { text: () => "ok" };
    }
    mockSendMessageStream.mockResolvedValue({ stream: fakeStream() });

    const provider = new GeminiProvider();
    for await (const _ of provider.stream({
      system: "test",
      messages: [
        { role: "user", content: "hello" },
        { role: "assistant", content: "hi there" },
        { role: "user", content: "thanks" },
      ],
    })) {
      // consume
    }

    const historyArg = (mockStartChat.mock.calls as unknown as [[ { history: unknown[] }]])[0][0].history;
    expect(historyArg).toEqual([
      { role: "user", parts: [{ text: "hello" }] },
      { role: "model", parts: [{ text: "hi there" }] },
    ]);
  });

  it("propagates errors from the SDK", async () => {
    mockSendMessageStream.mockRejectedValue(new Error("Gemini API error"));

    const provider = new GeminiProvider();
    await expect(async () => {
      for await (const _ of provider.stream({ system: "test", messages: [{ role: "user", content: "hi" }] })) {
        // consume
      }
    }).rejects.toThrow("Gemini API error");
  });
});
