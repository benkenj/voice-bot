import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  DEEPGRAM_API_KEY: z.string().min(1, "DEEPGRAM_API_KEY is required"),
  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required"),
  ELEVENLABS_API_KEY: z.string().min(1, "ELEVENLABS_API_KEY is required"),
  PORT: z.coerce.number().default(3001),
});

export const env = EnvSchema.parse(process.env);
