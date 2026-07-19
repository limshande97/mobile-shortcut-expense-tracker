import type { SummaryQueryInput } from "../schemas/expense.schemas";
import type { ExpenseCategory } from "../types/expense";
import type { ExpenseRepository } from "./expense.repository";

export class SummaryService {
  constructor(private readonly repository: ExpenseRepository) {}

  async getSummary(filters: SummaryQueryInput) {
    const expenses = await this.repository.listAll(filters);
    const byCategory: Partial<Record<ExpenseCategory, number>> = {};
    const byCurrency: Record<string, number> = {};

    for (const expense of expenses) {
      byCategory[expense.category] = round((byCategory[expense.category] ?? 0) + expense.amount);
      byCurrency[expense.currency] = round((byCurrency[expense.currency] ?? 0) + expense.amount);
    }

    return {
      count: expenses.length,
      totalsByCurrency: byCurrency,
      totalsByCategory: byCategory,
      filters,
    };
  }
}

function round(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
