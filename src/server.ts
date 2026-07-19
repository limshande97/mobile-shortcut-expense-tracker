import { createApp } from "./app";
import { getEnv } from "./config/env";
import { logger } from "./utils/logger";

const env = getEnv();
const app = createApp();

app.listen(env.PORT, () => {
  logger.info("server.started", {
    port: env.PORT,
    environment: env.NODE_ENV,
    aiParsingEnabled: env.AI_PARSING_ENABLED && Boolean(env.OPENAI_API_KEY),
    model: env.AI_PARSING_ENABLED && env.OPENAI_API_KEY ? env.OPENAI_MODEL : undefined,
  });
});
