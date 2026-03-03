import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.stubEnv("DEEPGRAM_API_KEY", "test-dg-key");
vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic-key");
vi.stubEnv("ELEVENLABS_API_KEY", "test-el-key");
vi.stubEnv("LLM_PROVIDER", "anthropic");

// Track sessions created during tests
const mockSessionMap = new Map<string, ReturnType<typeof makeMockSession>>();
let sessionCounter = 0;

function makeMockSession(ws: object, sessionId: string) {
  return {
    ws,
    sessionId,
    handleAudio: vi.fn(),
    onRecordingStart: vi.fn(),
    onRecordingStop: vi.fn(),
    sendToClient: vi.fn((msg: object) => {
      // Forward the message to the actual socket so WS clients can receive it
      const socket = ws as { send: (data: string) => void; readyState: number; OPEN: number };
      if (socket.readyState === socket.OPEN) {
        socket.send(JSON.stringify(msg));
      }
    }),
    teardown: vi.fn(),
    getState: vi.fn(() => "idle" as const),
    on: vi.fn(),
  };
}

type MockSession = ReturnType<typeof makeMockSession>;
type MockManagerInstance = {
  create: ReturnType<typeof vi.fn>;
  get: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  destroyBySocket: ReturnType<typeof vi.fn>;
};

let managerInstance: MockManagerInstance;

vi.mock("../session/session-manager.js", () => {
  return {
    SessionManager: vi.fn().mockImplementation(() => {
      managerInstance = {
        create: vi.fn((ws: object) => {
          sessionCounter++;
          const id = `session-${sessionCounter}`;
          const session = makeMockSession(ws, id);
          mockSessionMap.set(id, session);
          return session;
        }),
        get: vi.fn((id: string) => mockSessionMap.get(id)),
        destroy: vi.fn((id: string) => {
          const s = mockSessionMap.get(id);
          if (s) {
            s.teardown();
            mockSessionMap.delete(id);
          }
        }),
        destroyBySocket: vi.fn((ws: object) => {
          for (const [id, session] of mockSessionMap) {
            if (session.ws === ws) {
              session.teardown();
              mockSessionMap.delete(id);
              return;
            }
          }
        }),
      };
      return managerInstance;
    }),
  };
});

import Fastify from "fastify";
import websocket from "@fastify/websocket";
import WebSocket from "ws";

async function buildApp() {
  // Reset module to get a fresh sessionManager singleton per test
  vi.resetModules();
  const app = Fastify({ logger: false });
  await app.register(websocket);
  const { sessionHandler } = await import("../ws/session-handler.js");
  await app.register(sessionHandler);
  return app;
}

function waitForMessage(ws: WebSocket, timeoutMs = 2000): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("waitForMessage timeout")), timeoutMs);
    ws.once("message", (data) => {
      clearTimeout(timer);
      resolve(data.toString());
    });
    ws.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) { resolve(); return; }
    ws.once("open", resolve);
    ws.once("error", reject);
  });
}

function waitForClose(ws: WebSocket): Promise<void> {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) { resolve(); return; }
    ws.once("close", resolve);
  });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

describe("sessionHandler integration", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let port: number;
  let clients: WebSocket[] = [];

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSessionMap.clear();
    app = await buildApp();
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const match = address.match(/:(\d+)$/);
    port = parseInt(match![1], 10);
    clients = [];
  });

  afterEach(async () => {
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) ws.close();
    }
    await app.close();
  });

  function connect(): WebSocket {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    clients.push(ws);
    return ws;
  }

  it("valid start-session creates a session and responds with session-started", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const msg = JSON.parse(await waitForMessage(ws));

    expect(msg.type).toBe("session-started");
    expect(msg.sessionId).toBeTruthy();
    expect(managerInstance.create).toHaveBeenCalledOnce();
  });

  it("binary messages route to session.handleAudio", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const startedMsg = JSON.parse(await waitForMessage(ws));
    const session = mockSessionMap.get(startedMsg.sessionId) as MockSession;
    expect(session).toBeDefined();

    const pcm = Buffer.from([1, 2, 3, 4]);
    ws.send(pcm);
    await sleep(50);

    expect(session.handleAudio).toHaveBeenCalledOnce();
  });

  it("audio-start calls session.onRecordingStart", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const startedMsg = JSON.parse(await waitForMessage(ws));
    const session = mockSessionMap.get(startedMsg.sessionId) as MockSession;

    ws.send(JSON.stringify({ type: "audio-start" }));
    await sleep(30);

    expect(session.onRecordingStart).toHaveBeenCalledOnce();
  });

  it("audio-stop calls session.onRecordingStop", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const startedMsg = JSON.parse(await waitForMessage(ws));
    const session = mockSessionMap.get(startedMsg.sessionId) as MockSession;

    ws.send(JSON.stringify({ type: "audio-stop" }));
    await sleep(30);

    expect(session.onRecordingStop).toHaveBeenCalledOnce();
  });

  it("end-session destroys session", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const startedMsg = JSON.parse(await waitForMessage(ws));
    const session = mockSessionMap.get(startedMsg.sessionId) as MockSession;

    ws.send(JSON.stringify({ type: "end-session" }));
    await sleep(30);

    expect(session.teardown).toHaveBeenCalledOnce();
  });

  it("invalid JSON is silently ignored", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    await waitForMessage(ws);

    ws.send("{{not valid json");
    await sleep(30);
    expect(ws.readyState).toBe(WebSocket.OPEN);
  });

  it("invalid message type is silently ignored", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    await waitForMessage(ws);

    ws.send(JSON.stringify({ type: "unknown-type" }));
    await sleep(30);
    expect(ws.readyState).toBe(WebSocket.OPEN);
  });

  it("socket close triggers session cleanup via destroy", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const startedMsg = JSON.parse(await waitForMessage(ws));
    const session = mockSessionMap.get(startedMsg.sessionId) as MockSession;

    ws.close();
    await waitForClose(ws);
    await sleep(50);

    expect(session.teardown).toHaveBeenCalled();
  });

  it("starting a new session destroys the previous one", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "start-session" }));
    const firstMsg = JSON.parse(await waitForMessage(ws));
    const firstSessionId = firstMsg.sessionId;

    // Simulate the first session still being present for the destroy check
    // The mock's destroy removes from map and calls teardown
    // We need to track teardown before it's destroyed
    const firstSession = mockSessionMap.get(firstSessionId);
    // Re-register so destroy can find it
    if (firstSession) mockSessionMap.set(firstSessionId, firstSession);

    ws.send(JSON.stringify({ type: "start-session" }));
    const secondMsg = JSON.parse(await waitForMessage(ws));

    expect(secondMsg.type).toBe("session-started");
    expect(secondMsg.sessionId).not.toBe(firstSessionId);
    // The first session teardown should have been called by destroy
    expect(firstSession?.teardown).toHaveBeenCalled();
  });

  it("audio-start with no active session does nothing", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(JSON.stringify({ type: "audio-start" }));
    await sleep(30);

    expect(ws.readyState).toBe(WebSocket.OPEN);
    expect(managerInstance.create).not.toHaveBeenCalled();
  });

  it("binary data with no active session does nothing", async () => {
    const ws = connect();
    await waitForOpen(ws);

    ws.send(Buffer.from([1, 2, 3]), { binary: true });
    await sleep(30);

    expect(ws.readyState).toBe(WebSocket.OPEN);
  });
});
