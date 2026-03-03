import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import type { ServerMessage } from "@voice-bot/shared/types";

const PORT = Number(process.env.PORT) || 3001;

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: ["http://localhost:5173"],
});

await app.register(websocket);

app.get("/health", async () => {
  return { status: "ok" };
});

app.register(async (fastify) => {
  fastify.get("/ws", { websocket: true }, (socket) => {
    app.log.info("WebSocket client connected");

    const welcome: ServerMessage = {
      type: "session-started",
      sessionId: "placeholder",
    };
    socket.send(JSON.stringify(welcome));

    socket.on("message", (data: Buffer) => {
      app.log.info({ msg: "Received message", size: data.byteLength });
    });

    socket.on("close", () => {
      app.log.info("WebSocket client disconnected");
    });
  });
});

try {
  await app.listen({ port: PORT, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

export default app;
