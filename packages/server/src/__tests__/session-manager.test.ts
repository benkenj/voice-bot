import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "anthropic");

const makeMockSession = (ws: object) => ({
  ws,
  sessionId: "",
  teardown: vi.fn(),
  on: vi.fn(),
  getState: vi.fn(() => "idle"),
});

vi.mock("../session/session.js", () => {
  return {
    Session: vi.fn().mockImplementation(function (ws: object, sessionId: string) {
      const inst = makeMockSession(ws);
      inst.sessionId = sessionId;
      return inst;
    }),
  };
});

function makeWs() {
  return { send: vi.fn(), readyState: 1, OPEN: 1 };
}

async function importSessionManager() {
  const mod = await import("../session/session-manager.js");
  return mod.SessionManager;
}

describe("SessionManager", () => {
  let SessionManager: Awaited<ReturnType<typeof importSessionManager>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    SessionManager = await importSessionManager();
  });

  it("create returns a Session with a unique sessionId", () => {
    const manager = new SessionManager();
    const ws = makeWs();
    const session = manager.create(ws as never);
    expect(session.sessionId).toBeTruthy();
    expect(typeof session.sessionId).toBe("string");
  });

  it("create assigns different sessionIds", () => {
    const manager = new SessionManager();
    const s1 = manager.create(makeWs() as never);
    const s2 = manager.create(makeWs() as never);
    expect(s1.sessionId).not.toBe(s2.sessionId);
  });

  it("get returns session by id", () => {
    const manager = new SessionManager();
    const ws = makeWs();
    const session = manager.create(ws as never);
    expect(manager.get(session.sessionId)).toBe(session);
  });

  it("get returns undefined for unknown id", () => {
    const manager = new SessionManager();
    expect(manager.get("nonexistent-id")).toBeUndefined();
  });

  it("destroy calls teardown and removes from map", () => {
    const manager = new SessionManager();
    const ws = makeWs();
    const session = manager.create(ws as never);
    const { sessionId } = session;

    manager.destroy(sessionId);

    expect(session.teardown).toHaveBeenCalled();
    expect(manager.get(sessionId)).toBeUndefined();
  });

  it("destroy is idempotent for unknown id", () => {
    const manager = new SessionManager();
    expect(() => manager.destroy("no-such-id")).not.toThrow();
  });

  it("destroyBySocket finds and destroys session matching ws reference", () => {
    const manager = new SessionManager();
    const ws = makeWs();
    const session = manager.create(ws as never);

    manager.destroyBySocket(ws as never);

    expect(session.teardown).toHaveBeenCalled();
    expect(manager.get(session.sessionId)).toBeUndefined();
  });

  it("destroyBySocket does nothing if ws not found", () => {
    const manager = new SessionManager();
    const ws1 = makeWs();
    const ws2 = makeWs();
    const session = manager.create(ws1 as never);

    manager.destroyBySocket(ws2 as never);

    expect(session.teardown).not.toHaveBeenCalled();
    expect(manager.get(session.sessionId)).toBe(session);
  });

  it("multiple sessions can coexist", () => {
    const manager = new SessionManager();
    const ws1 = makeWs();
    const ws2 = makeWs();
    const ws3 = makeWs();

    const s1 = manager.create(ws1 as never);
    const s2 = manager.create(ws2 as never);
    const s3 = manager.create(ws3 as never);

    expect(manager.get(s1.sessionId)).toBe(s1);
    expect(manager.get(s2.sessionId)).toBe(s2);
    expect(manager.get(s3.sessionId)).toBe(s3);

    manager.destroy(s2.sessionId);

    expect(manager.get(s1.sessionId)).toBe(s1);
    expect(manager.get(s2.sessionId)).toBeUndefined();
    expect(manager.get(s3.sessionId)).toBe(s3);
  });

  it("create registers inactivity-timeout listener that destroys the session", async () => {
    const manager = new SessionManager();
    const ws = makeWs();
    const session = manager.create(ws as never);

    // Find the inactivity-timeout listener registered by SessionManager
    const onCalls = (session.on as ReturnType<typeof vi.fn>).mock.calls;
    const timeoutEntry = onCalls.find(([event]) => event === "inactivity-timeout");
    expect(timeoutEntry).toBeTruthy();

    // Invoke the callback — should destroy the session
    const [, cb] = timeoutEntry!;
    (cb as () => void)();

    expect(session.teardown).toHaveBeenCalled();
    expect(manager.get(session.sessionId)).toBeUndefined();
  });
});
