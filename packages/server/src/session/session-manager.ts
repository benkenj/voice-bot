import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import { Session } from "./session.js";

export class SessionManager {
  private sessions = new Map<string, Session>();

  create(ws: WebSocket): Session {
    const sessionId = randomUUID();
    const session = new Session(ws, sessionId);

    session.on("inactivity-timeout", () => {
      this.destroy(sessionId);
    });

    this.sessions.set(sessionId, session);
    return session;
  }

  get(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  destroy(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.teardown();
    this.sessions.delete(sessionId);
  }

  destroyBySocket(ws: WebSocket): void {
    for (const [id, session] of this.sessions) {
      if (session.ws === ws) {
        this.destroy(id);
        return;
      }
    }
  }
}
