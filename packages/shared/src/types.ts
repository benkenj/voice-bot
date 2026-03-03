import { z } from "zod";

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start-session") }),
  z.object({ type: z.literal("end-session") }),
  z.object({ type: z.literal("audio-start") }),
  z.object({ type: z.literal("audio-stop") }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session-started"), sessionId: z.string() }),
  z.object({ type: z.literal("session-ended") }),
  z.object({ type: z.literal("user-transcript"), text: z.string() }),
  z.object({ type: z.literal("tutor-token"), text: z.string() }),
  z.object({ type: z.literal("tutor-sentence-done") }),
  z.object({ type: z.literal("tutor-turn-done") }),
  z.object({
    type: z.literal("state-change"),
    state: z.enum(["idle", "recording", "processing", "speaking"]),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type ServerMessage = z.infer<typeof ServerMessageSchema>;

export type SessionState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "ending";
