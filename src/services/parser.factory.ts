import { getEnv } from "../config/env";
import { createAiParser } from "./ai-parser.service";
import type { ExpenseParser } from "./expense-parser";
import { FallbackParserService } from "./fallback-parser.service";
import { ParserService } from "./parser.service";
import { logger } from "../utils/logger";

export function createExpenseParser(): ExpenseParser {
  const env = getEnv();
  const ruleParser = new ParserService();
  if (!env.AI_PARSING_ENABLED || !env.OPENAI_API_KEY) {
    logger.info("parser.configured", {
      mode: "rules-only",
      reason: env.AI_PARSING_ENABLED ? "OPENAI_API_KEY is not configured" : "AI parsing is disabled",
    });
    return ruleParser;
  }
  logger.info("parser.configured", { mode: "ai-with-rules-fallback", model: env.OPENAI_MODEL });
  return new FallbackParserService(createAiParser(), ruleParser);
}
