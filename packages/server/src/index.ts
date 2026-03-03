import { env } from "./env.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { sessionHandler } from "./ws/session-handler.js";

const PORT = env.PORT;

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: ["http://localhost:5173"],
});

await app.register(websocket);

app.get("/health", async () => {
  return { status: "ok" };
});

await app.register(sessionHandler);

try {
  await app.listen({ port: PORT, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

export default app;
