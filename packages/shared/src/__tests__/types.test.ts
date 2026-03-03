import { describe, expect, it } from "vitest";
import { ClientMessageSchema, ServerMessageSchema } from "../types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function expectValid<T>(schema: { safeParse: (v: unknown) => { success: boolean; data?: T } }, input: unknown): T {
  const result = schema.safeParse(input);
  expect(result.success).toBe(true);
  return result.data as T;
}

function expectInvalid(schema: { safeParse: (v: unknown) => { success: boolean } }, input: unknown): void {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
}

// ---------------------------------------------------------------------------
// ClientMessageSchema
// ---------------------------------------------------------------------------

describe("ClientMessageSchema", () => {
  describe("valid variants", () => {
    it("parses start-session", () => {
      const msg = expectValid(ClientMessageSchema, { type: "start-session" });
      expect(msg.type).toBe("start-session");
    });

    it("parses end-session", () => {
      const msg = expectValid(ClientMessageSchema, { type: "end-session" });
      expect(msg.type).toBe("end-session");
    });

    it("parses audio-start", () => {
      const msg = expectValid(ClientMessageSchema, { type: "audio-start" });
      expect(msg.type).toBe("audio-start");
    });

    it("parses audio-stop", () => {
      const msg = expectValid(ClientMessageSchema, { type: "audio-stop" });
      expect(msg.type).toBe("audio-stop");
    });
  });

  describe("extra fields", () => {
    it("strips unknown fields on start-session", () => {
      const msg = expectValid(ClientMessageSchema, { type: "start-session", extra: true });
      expect(msg).toEqual({ type: "start-session" });
      expect((msg as Record<string, unknown>).extra).toBeUndefined();
    });

    it("strips unknown fields on audio-start", () => {
      const msg = expectValid(ClientMessageSchema, { type: "audio-start", foo: "bar", count: 42 });
      expect(msg).toEqual({ type: "audio-start" });
    });
  });

  describe("invalid inputs", () => {
    it("rejects unknown type string", () => {
      expectInvalid(ClientMessageSchema, { type: "unknown-type" });
    });

    it("rejects missing type field", () => {
      expectInvalid(ClientMessageSchema, {});
    });

    it("rejects empty string type", () => {
      expectInvalid(ClientMessageSchema, { type: "" });
    });

    it("rejects numeric type", () => {
      expectInvalid(ClientMessageSchema, { type: 1 });
    });

    it("rejects null", () => {
      expectInvalid(ClientMessageSchema, null);
    });

    it("rejects undefined", () => {
      expectInvalid(ClientMessageSchema, undefined);
    });

    it("rejects a plain string", () => {
      expectInvalid(ClientMessageSchema, "start-session");
    });

    it("rejects an array", () => {
      expectInvalid(ClientMessageSchema, ["start-session"]);
    });

    it("rejects a server-only type", () => {
      expectInvalid(ClientMessageSchema, { type: "session-started", sessionId: "abc" });
    });
  });
});

// ---------------------------------------------------------------------------
// ServerMessageSchema
// ---------------------------------------------------------------------------

describe("ServerMessageSchema", () => {
  describe("valid variants", () => {
    it("parses session-started with sessionId", () => {
      const msg = expectValid(ServerMessageSchema, { type: "session-started", sessionId: "abc-123" });
      expect(msg.type).toBe("session-started");
      if (msg.type === "session-started") {
        expect(msg.sessionId).toBe("abc-123");
      }
    });

    it("parses session-ended", () => {
      const msg = expectValid(ServerMessageSchema, { type: "session-ended" });
      expect(msg.type).toBe("session-ended");
    });

    it("parses user-transcript with text", () => {
      const msg = expectValid(ServerMessageSchema, { type: "user-transcript", text: "hello" });
      expect(msg.type).toBe("user-transcript");
      if (msg.type === "user-transcript") {
        expect(msg.text).toBe("hello");
      }
    });

    it("parses tutor-token with text", () => {
      const msg = expectValid(ServerMessageSchema, { type: "tutor-token", text: "world" });
      expect(msg.type).toBe("tutor-token");
      if (msg.type === "tutor-token") {
        expect(msg.text).toBe("world");
      }
    });

    it("parses tutor-sentence-done", () => {
      const msg = expectValid(ServerMessageSchema, { type: "tutor-sentence-done" });
      expect(msg.type).toBe("tutor-sentence-done");
    });

    it("parses tutor-turn-done", () => {
      const msg = expectValid(ServerMessageSchema, { type: "tutor-turn-done" });
      expect(msg.type).toBe("tutor-turn-done");
    });

    it("parses state-change with idle", () => {
      const msg = expectValid(ServerMessageSchema, { type: "state-change", state: "idle" });
      if (msg.type === "state-change") expect(msg.state).toBe("idle");
    });

    it("parses state-change with recording", () => {
      const msg = expectValid(ServerMessageSchema, { type: "state-change", state: "recording" });
      if (msg.type === "state-change") expect(msg.state).toBe("recording");
    });

    it("parses state-change with processing", () => {
      const msg = expectValid(ServerMessageSchema, { type: "state-change", state: "processing" });
      if (msg.type === "state-change") expect(msg.state).toBe("processing");
    });

    it("parses state-change with speaking", () => {
      const msg = expectValid(ServerMessageSchema, { type: "state-change", state: "speaking" });
      if (msg.type === "state-change") expect(msg.state).toBe("speaking");
    });

    it("parses error with message", () => {
      const msg = expectValid(ServerMessageSchema, { type: "error", message: "something went wrong" });
      expect(msg.type).toBe("error");
      if (msg.type === "error") {
        expect(msg.message).toBe("something went wrong");
      }
    });
  });

  describe("state-change validation", () => {
    it("rejects state-change with listening (not in schema enum)", () => {
      expectInvalid(ServerMessageSchema, { type: "state-change", state: "listening" });
    });

    it("rejects state-change with ending (not in schema enum)", () => {
      expectInvalid(ServerMessageSchema, { type: "state-change", state: "ending" });
    });

    it("rejects state-change with missing state", () => {
      expectInvalid(ServerMessageSchema, { type: "state-change" });
    });

    it("rejects state-change with numeric state", () => {
      expectInvalid(ServerMessageSchema, { type: "state-change", state: 0 });
    });

    it("rejects state-change with empty string state", () => {
      expectInvalid(ServerMessageSchema, { type: "state-change", state: "" });
    });
  });

  describe("required fields", () => {
    it("rejects session-started without sessionId", () => {
      expectInvalid(ServerMessageSchema, { type: "session-started" });
    });

    it("rejects session-started with non-string sessionId", () => {
      expectInvalid(ServerMessageSchema, { type: "session-started", sessionId: 42 });
    });

    it("rejects user-transcript without text", () => {
      expectInvalid(ServerMessageSchema, { type: "user-transcript" });
    });

    it("rejects user-transcript with non-string text", () => {
      expectInvalid(ServerMessageSchema, { type: "user-transcript", text: true });
    });

    it("rejects tutor-token without text", () => {
      expectInvalid(ServerMessageSchema, { type: "tutor-token" });
    });

    it("rejects tutor-token with non-string text", () => {
      expectInvalid(ServerMessageSchema, { type: "tutor-token", text: null });
    });

    it("rejects error without message", () => {
      expectInvalid(ServerMessageSchema, { type: "error" });
    });

    it("rejects error with non-string message", () => {
      expectInvalid(ServerMessageSchema, { type: "error", message: { code: 500 } });
    });
  });

  describe("extra fields", () => {
    it("strips extra fields on session-ended", () => {
      const msg = expectValid(ServerMessageSchema, { type: "session-ended", extra: "ignored" });
      expect(msg).toEqual({ type: "session-ended" });
    });

    it("strips extra fields on error", () => {
      const msg = expectValid(ServerMessageSchema, { type: "error", message: "oops", code: 500 });
      expect(msg).toEqual({ type: "error", message: "oops" });
    });
  });

  describe("invalid inputs", () => {
    it("rejects unknown type string", () => {
      expectInvalid(ServerMessageSchema, { type: "audio-start" });
    });

    it("rejects missing type field", () => {
      expectInvalid(ServerMessageSchema, {});
    });

    it("rejects empty string type", () => {
      expectInvalid(ServerMessageSchema, { type: "" });
    });

    it("rejects numeric type", () => {
      expectInvalid(ServerMessageSchema, { type: 0 });
    });

    it("rejects null", () => {
      expectInvalid(ServerMessageSchema, null);
    });

    it("rejects undefined", () => {
      expectInvalid(ServerMessageSchema, undefined);
    });

    it("rejects a plain string", () => {
      expectInvalid(ServerMessageSchema, "session-started");
    });

    it("rejects an array", () => {
      expectInvalid(ServerMessageSchema, [{ type: "session-ended" }]);
    });

    it("rejects a nested invalid object", () => {
      expectInvalid(ServerMessageSchema, { type: { nested: "session-ended" } });
    });
  });
});
