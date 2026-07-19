export const EXPENSE_CATEGORIES = [
  "Food & Drinks",
  "Transport",
  "Shopping",
  "Groceries",
  "Bills",
  "Entertainment",
  "Travel",
  "Health",
  "Education",
  "Subscriptions",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type InputType = "text" | "voice" | "receipt";

export interface ExpenseDraft {
  amount: number;
  currency: string;
  merchant?: string;
  description: string;
  category: ExpenseCategory;
  expenseDate: string;
  paymentMethod?: string;
  notes?: string;
  inputType: InputType;
}

export interface Expense extends ExpenseDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseListResult {
  expenses: Expense[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ExpenseFilters {
  category?: ExpenseCategory;
  dateFrom?: string;
  dateTo?: string;
  pageSize: number;
  cursor?: string;
}
