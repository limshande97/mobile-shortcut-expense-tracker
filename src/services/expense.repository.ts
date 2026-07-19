import type {
  Expense,
  ExpenseDraft,
  ExpenseFilters,
  ExpenseListResult,
} from "../types/expense";

export type ExpenseUpdate = Partial<Omit<ExpenseDraft, "inputType">>;

export interface ExpenseRepository {
  create(expense: ExpenseDraft): Promise<Expense>;
  list(filters: ExpenseFilters): Promise<ExpenseListResult>;
  listAll(filters: Omit<ExpenseFilters, "pageSize" | "cursor">): Promise<Expense[]>;
  getById(id: string): Promise<Expense | null>;
  update(id: string, changes: ExpenseUpdate): Promise<Expense | null>;
  delete(id: string): Promise<boolean>;
}
