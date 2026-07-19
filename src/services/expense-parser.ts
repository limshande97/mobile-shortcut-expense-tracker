import type { ParseExpenseInput } from "../schemas/expense.schemas";
import type { ExpenseDraft } from "../types/expense";

export interface ExpenseParser {
  parse(input: ParseExpenseInput): Promise<ExpenseDraft>;
}
