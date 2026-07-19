import { z } from "zod";
import { EXPENSE_CATEGORIES } from "../types/expense";

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    if (year === undefined || month === undefined || day === undefined) return false;
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year
      && parsed.getUTCMonth() === month - 1
      && parsed.getUTCDate() === day;
  }, "Date does not exist");
const currencySchema = z.string().trim().regex(/^[A-Za-z]{3}$/, "Expected a 3-letter currency code")
  .transform((value) => value.toUpperCase());
const optionalText = z.string().trim().min(1).max(500).optional();

export const parseExpenseSchema = z.object({
  input: z.string().trim().min(1).max(2_000),
  inputType: z.enum(["text", "voice"]),
  timezone: z.string().trim().min(1).max(100).optional(),
});

export const expenseDraftSchema = z.object({
  amount: z.coerce.number().positive().finite(),
  currency: currencySchema.default("SGD"),
  merchant: optionalText,
  description: z.string().trim().min(1).max(500),
  category: z.enum(EXPENSE_CATEGORIES),
  expenseDate: dateSchema,
  paymentMethod: optionalText,
  notes: z.string().trim().max(2_000).optional(),
  inputType: z.enum(["text", "voice", "receipt"]),
});

export const createExpenseSchema = z.object({
  confirmed: z.literal(true, {
    errorMap: () => ({ message: "confirmed must be true before an expense can be saved" }),
  }),
  expense: expenseDraftSchema,
});

export const quickAddExpenseSchema = parseExpenseSchema.extend({
  confirmed: z.literal(true, {
    errorMap: () => ({ message: "confirmed must be true before an expense can be saved" }),
  }),
});

export const updateExpenseSchema = expenseDraftSchema
  .omit({ inputType: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "At least one field must be supplied");

export const expenseIdSchema = z.object({
  id: z.string().uuid(),
});

export const listExpensesSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).optional(),
}).refine(
  ({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo,
  { message: "dateFrom must be on or before dateTo", path: ["dateFrom"] },
);

export const summaryQuerySchema = z.object({
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
}).refine(
  ({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo,
  { message: "dateFrom must be on or before dateTo", path: ["dateFrom"] },
);

export const receiptParseSchema = z.object({
  image: z.string().min(1, "A base64 image or image URL is required"),
  mimeType: z.enum(["image/jpeg", "image/png", "image/heic"]),
  timezone: z.string().trim().min(1).max(100).optional(),
});

export type ParseExpenseInput = z.infer<typeof parseExpenseSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type QuickAddExpenseInput = z.infer<typeof quickAddExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ListExpensesInput = z.infer<typeof listExpensesSchema>;
export type SummaryQueryInput = z.infer<typeof summaryQuerySchema>;
