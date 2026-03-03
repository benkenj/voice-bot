import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LLMProvider } from "../llm/provider.js";

vi.mock("../llm/system-prompt.js", () => ({
  buildSystemPrompt: vi.fn(() => "You are a tutor."),
}));

function makeProvider(tokens: string[]): LLMProvider & {
  snapshots: Array<{ system: string; messages: Array<{ role: string; content: string }> }>;
} {
  const snapshots: Array<{ system: string; messages: Array<{ role: string; content: string }> }> = [];
  return {
    snapshots,
    async *stream(opts) {
      snapshots.push({ system: opts.system, messages: [...opts.messages] });
      for (const t of tokens) yield t;
    },
  };
}

async function importOrchestrator() {
  const mod = await import("../llm/orchestrator.js");
  return mod.LLMOrchestrator;
}

describe("LLMOrchestrator", () => {
  let LLMOrchestrator: Awaited<ReturnType<typeof importOrchestrator>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    LLMOrchestrator = await importOrchestrator();
  });

  it("single sentence boundary emits one sentence", async () => {
    const provider = makeProvider(["Hello."]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toEqual(["Hello."]);
  });

  it("two sentence boundaries emit two sentences", async () => {
    const provider = makeProvider(["Hello. ", "World."]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toHaveLength(2);
    expect(sentences[0]).toBe("Hello.");
    expect(sentences[1]).toBe("World.");
  });

  it("Japanese sentence boundary 。 triggers sentence emission", async () => {
    const provider = makeProvider(["こんにちは。"]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toEqual(["こんにちは。"]);
  });

  it("Japanese boundary ！ triggers sentence emission", async () => {
    const provider = makeProvider(["すごい！"]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toEqual(["すごい！"]);
  });

  it("Japanese boundary ？ triggers sentence emission", async () => {
    const provider = makeProvider(["どうですか？"]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toEqual(["どうですか？"]);
  });

  it("partial sentence at end of stream is still emitted", async () => {
    const provider = makeProvider(["Hello ", "world"]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");
    expect(sentences).toEqual(["Hello world"]);
  });

  it("token events fire for each chunk", async () => {
    const provider = makeProvider(["Hello", " ", "world."]);
    const llm = new LLMOrchestrator(provider);
    const tokens: string[] = [];
    llm.on("token", (t: string) => tokens.push(t));

    await llm.generate("hi");
    expect(tokens).toEqual(["Hello", " ", "world."]);
  });

  it("done event fires after stream completes", async () => {
    const provider = makeProvider(["Hi."]);
    const llm = new LLMOrchestrator(provider);
    const doneSpy = vi.fn();
    llm.on("done", doneSpy);

    await llm.generate("hello");
    expect(doneSpy).toHaveBeenCalledOnce();
  });

  it("history accumulates user and assistant messages", async () => {
    let callCount = 0;
    const snapshots: Array<{ system: string; messages: Array<{ role: string; content: string }> }> = [];
    const provider: LLMProvider = {
      async *stream(opts) {
        callCount++;
        snapshots.push({ system: opts.system, messages: [...opts.messages] });
        yield `Response ${callCount}.`;
      },
    };
    const llm = new LLMOrchestrator(provider);

    await llm.generate("Hello tutor");

    expect(snapshots[0].system).toBe("You are a tutor.");
    expect(snapshots[0].messages[0]).toEqual({ role: "user", content: "Hello tutor" });

    await llm.generate("Thanks");

    expect(snapshots[1].messages[1]).toEqual({ role: "assistant", content: "Response 1." });
    expect(snapshots[1].messages[2]).toEqual({ role: "user", content: "Thanks" });
  });

  it("trimHistory keeps last 20 messages", async () => {
    let callCount = 0;
    const snapshots: Array<{ system: string; messages: Array<{ role: string; content: string }> }> = [];
    const provider: LLMProvider = {
      async *stream(opts) {
        callCount++;
        snapshots.push({ system: opts.system, messages: [...opts.messages] });
        yield `Response ${callCount}.`;
      },
    };
    const llm = new LLMOrchestrator(provider);

    for (let i = 0; i < 15; i++) {
      await llm.generate(`message ${i}`);
    }

    const lastSnapshot = snapshots.at(-1)!;
    expect(lastSnapshot.messages.length).toBeLessThanOrEqual(20);
    expect(lastSnapshot.system).toBe("You are a tutor.");
    expect(lastSnapshot.messages.length).toBeLessThan(30);
  });

  it("reset clears history", async () => {
    const snapshots: Array<{ system: string; messages: Array<{ role: string; content: string }> }> = [];
    const provider: LLMProvider = {
      async *stream(opts) {
        snapshots.push({ system: opts.system, messages: [...opts.messages] });
        yield "Hey.";
      },
    };
    const llm = new LLMOrchestrator(provider);
    await llm.generate("Hello");

    llm.reset();

    await llm.generate("After reset");

    const afterResetSnapshot = snapshots[1];
    expect(afterResetSnapshot.messages).toHaveLength(1);
    expect(afterResetSnapshot.system).toBe("You are a tutor.");
    expect(afterResetSnapshot.messages[0]).toEqual({ role: "user", content: "After reset" });
  });

  it("addGreeting calls generate with session start marker", async () => {
    const provider = makeProvider(["Hello learner!"]);
    const llm = new LLMOrchestrator(provider);
    const generateSpy = vi.spyOn(llm, "generate");

    await llm.addGreeting();

    expect(generateSpy).toHaveBeenCalledWith("[Session started - greet the learner]");
  });

  it("error in stream emits error event", async () => {
    const provider: LLMProvider = {
      async *stream() {
        throw new Error("API error");
      },
    };
    const llm = new LLMOrchestrator(provider);
    const errorSpy = vi.fn();
    llm.on("error", errorSpy);

    await llm.generate("hi");

    expect(errorSpy).toHaveBeenCalledWith(expect.objectContaining({ message: "API error" }));
  });

  it("non-Error thrown in stream is wrapped in Error", async () => {
    const provider: LLMProvider = {
      async *stream() {
        throw "string error";
      },
    };
    const llm = new LLMOrchestrator(provider);
    const errorSpy = vi.fn();
    llm.on("error", errorSpy);

    await llm.generate("hi");

    expect(errorSpy).toHaveBeenCalledWith(expect.any(Error));
  });

  it("sentence boundary split across chunks", async () => {
    const provider = makeProvider(["Hello", ".", " World", "."]);
    const llm = new LLMOrchestrator(provider);
    const sentences: string[] = [];
    llm.on("sentence", (s: string) => sentences.push(s));

    await llm.generate("hi");

    expect(sentences).toEqual(["Hello.", "World."]);
  });
});
