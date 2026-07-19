import type { ParseExpenseInput } from "../schemas/expense.schemas";
import type { ExpenseDraft } from "../types/expense";
import { ApiError } from "../utils/api-error";
import type { ExpenseParser } from "./expense-parser";
import { logger } from "../utils/logger";

export class FallbackParserService implements ExpenseParser {
  constructor(
    private readonly primary: ExpenseParser,
    private readonly fallback: ExpenseParser,
  ) {}

  async parse(input: ParseExpenseInput): Promise<ExpenseDraft> {
    try {
      return await this.primary.parse(input);
    } catch (error) {
      if (error instanceof ApiError && error.code === "INVALID_TIMEZONE") throw error;
      logger.warn("parser.fallback.started", {
        reason: error instanceof ApiError ? error.code : "UNEXPECTED_AI_ERROR",
      });
      return this.fallback.parse(input);
    }
  }
}
