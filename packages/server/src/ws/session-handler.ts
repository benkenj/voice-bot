import type { FastifyInstance } from "fastify";
import { ClientMessageSchema } from "@voice-bot/shared/types";
import { SessionManager } from "../session/session-manager.js";

const sessionManager = new SessionManager();

export async function sessionHandler(fastify: FastifyInstance): Promise<void> {
  fastify.get("/ws", { websocket: true }, (socket, _request) => {
    fastify.log.info("WebSocket client connected");

    let sessionId: string | null = null;

    socket.on("message", (raw: Buffer, isBinary: boolean) => {
      if (isBinary) {
        if (!sessionId) return;
        const session = sessionManager.get(sessionId);
        if (!session) return;
        session.handleAudio(raw);
        fastify.log.debug({ bytes: raw.byteLength }, "Received audio");
        return;
      }

      let msg;
      try {
        msg = ClientMessageSchema.parse(JSON.parse(raw.toString()));
      } catch {
        fastify.log.warn("Invalid client message, ignoring");
        return;
      }

      switch (msg.type) {
        case "start-session": {
          if (sessionId) {
            sessionManager.destroy(sessionId);
          }
          const session = sessionManager.create(socket);
          sessionId = session.sessionId;
          session.on("warn", (msg: string) => {
            fastify.log.warn({ sessionId }, msg);
          });
          session.sendToClient({
            type: "session-started",
            sessionId: session.sessionId,
          });
          fastify.log.info({ sessionId }, "Session started");
          break;
        }

        case "end-session": {
          if (sessionId) {
            sessionManager.destroy(sessionId);
            sessionId = null;
          }
          fastify.log.info("Session ended by client");
          break;
        }

        case "audio-start": {
          const session = sessionId ? sessionManager.get(sessionId) : null;
          if (session) {
            session.onRecordingStart();
          }
          break;
        }

        case "audio-stop": {
          const session = sessionId ? sessionManager.get(sessionId) : null;
          if (session) {
            session.onRecordingStop();
          }
          break;
        }
      }
    });

    socket.on("close", () => {
      if (sessionId) {
        sessionManager.destroy(sessionId);
        sessionId = null;
      }
      fastify.log.info("WebSocket client disconnected");
    });
  });
}
