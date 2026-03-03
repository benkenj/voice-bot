import { config } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../../../.env") });

const providerNames = ["anthropic", "openai", "gemini"] as const;

const EnvSchema = z
  .object({
    DEEPGRAM_API_KEY: z.string().min(1, "DEEPGRAM_API_KEY is required"),
    ELEVENLABS_API_KEY: z.string().min(1, "ELEVENLABS_API_KEY is required"),
    LLM_PROVIDER: z.enum(providerNames).default("anthropic"),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    PORT: z.coerce.number().default(3001),
  })
  .superRefine((data, ctx) => {
    const keyMap: Record<string, string | undefined> = {
      anthropic: data.ANTHROPIC_API_KEY,
      openai: data.OPENAI_API_KEY,
      gemini: data.GEMINI_API_KEY,
    };
    const key = keyMap[data.LLM_PROVIDER];
    if (!key) {
      const envVar = `${data.LLM_PROVIDER.toUpperCase()}_API_KEY`;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${envVar} is required when LLM_PROVIDER is "${data.LLM_PROVIDER}"`,
        path: [envVar],
      });
    }
  });

export const env = EnvSchema.parse(process.env);
