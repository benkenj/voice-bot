import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("dotenv", () => ({
  config: vi.fn(),
}));

describe("env", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("parses valid env vars with default anthropic provider", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");

    const { env } = await import("../env.js");

    expect(env.DEEPGRAM_API_KEY).toBe("dg-key");
    expect(env.ANTHROPIC_API_KEY).toBe("ant-key");
    expect(env.ELEVENLABS_API_KEY).toBe("el-key");
    expect(env.LLM_PROVIDER).toBe("anthropic");
    expect(env.PORT).toBe(3001);
  });

  it("uses custom PORT when provided", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("PORT", "4000");

    const { env } = await import("../env.js");

    expect(env.PORT).toBe(4000);
  });

  it("throws when DEEPGRAM_API_KEY is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");

    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("throws when selected provider key is missing", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("LLM_PROVIDER", "anthropic");

    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("throws when ELEVENLABS_API_KEY is missing", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");

    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("throws when all keys are missing", async () => {
    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("rejects empty string keys", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");

    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("accepts openai provider with OPENAI_API_KEY", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("LLM_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "oai-key");

    const { env } = await import("../env.js");

    expect(env.LLM_PROVIDER).toBe("openai");
    expect(env.OPENAI_API_KEY).toBe("oai-key");
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("accepts gemini provider with GEMINI_API_KEY", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("LLM_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "gem-key");

    const { env } = await import("../env.js");

    expect(env.LLM_PROVIDER).toBe("gemini");
    expect(env.GEMINI_API_KEY).toBe("gem-key");
  });

  it("throws for openai provider without OPENAI_API_KEY", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("LLM_PROVIDER", "openai");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");

    await expect(() => import("../env.js")).rejects.toThrow();
  });

  it("throws for invalid LLM_PROVIDER value", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-key");
    vi.stubEnv("ELEVENLABS_API_KEY", "el-key");
    vi.stubEnv("LLM_PROVIDER", "invalid-provider");
    vi.stubEnv("ANTHROPIC_API_KEY", "ant-key");

    await expect(() => import("../env.js")).rejects.toThrow();
  });
});
