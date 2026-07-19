import "dotenv/config";
import { z } from "zod";

const optionalSecret = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  API_KEY: z.string().min(16, "API_KEY must be at least 16 characters"),
  NOTION_TOKEN: z.string().min(1),
  NOTION_DATA_SOURCE_ID: z.string().min(1),
  DEFAULT_CURRENCY: z.string().length(3).default("SGD"),
  DEFAULT_TIMEZONE: z.string().default("Asia/Singapore"),
  AI_PARSING_ENABLED: z.enum(["true", "false"]).default("true")
    .transform((value) => value === "true"),
  OPENAI_API_KEY: optionalSecret,
  OPENAI_MODEL: z.string().trim().min(1).default("gpt-5.6-luna"),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  if (!cachedEnv) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const details = parsed.error.flatten().fieldErrors;
      throw new Error(`Invalid environment configuration: ${JSON.stringify(details)}`);
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = undefined;
}
