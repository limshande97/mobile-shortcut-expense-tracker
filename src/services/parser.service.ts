import { getEnv } from "../config/env";
import { expenseDraftSchema, type ParseExpenseInput } from "../schemas/expense.schemas";
import type { ExpenseCategory, ExpenseDraft } from "../types/expense";
import { ApiError } from "../utils/api-error";
import { dateInTimezone } from "../utils/date";
import { logger } from "../utils/logger";
import type { ExpenseParser } from "./expense-parser";

const categoryRules: Array<[ExpenseCategory, RegExp]> = [
  ["Food & Drinks", /\b(lunch|dinner|breakfast|coffee|tea|meal|restaurant|cafe|food|drink|toast box|mcdonald'?s|starbucks)\b/i],
  ["Transport", /\b(taxi|grab|gojek|bus|mrt|train|transport|petrol|fuel|parking|toll)\b/i],
  ["Groceries", /\b(grocer(?:y|ies)|supermarket|fairprice|ntuc|cold storage|sheng siong)\b/i],
  ["Subscriptions", /\b(subscription|monthly plan|netflix|spotify|youtube premium|icloud)\b/i],
  ["Bills", /\b(bill|utilities|electricity|water|internet|phone plan|insurance)\b/i],
  ["Entertainment", /\b(movie|cinema|concert|game|entertainment|museum)\b/i],
  ["Travel", /\b(hotel|flight|airfare|airport|holiday|travel|airbnb)\b/i],
  ["Health", /\b(doctor|clinic|hospital|medicine|pharmacy|dental|health|gym)\b/i],
  ["Education", /\b(course|book|tuition|school|education|class|workshop)\b/i],
  ["Shopping", /\b(shopping|clothes|shirt|shoes|amazon|shopee|lazada|mall)\b/i],
];

function extractDate(input: string, timezone: string): string {
  if (/\byesterday\b/i.test(input)) return dateInTimezone(timezone, -1);
  if (/\btoday\b/i.test(input)) return dateInTimezone(timezone);

  const iso = input.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const local = input.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (local) {
    return `${local[3]}-${local[2]?.padStart(2, "0")}-${local[1]?.padStart(2, "0")}`;
  }
  return dateInTimezone(timezone);
}

function extractAmount(input: string): number {
  const match = input.match(/(?:\bSGD\s*|S\$\s*|\$\s*)(\d{1,7}(?:,\d{3})*(?:\.\d{1,2})?)/i)
    ?? input.match(/\b(\d{1,7}(?:\.\d{1,2})?)\s*(?:dollars?|bucks?)\b/i);
  if (!match?.[1]) {
    throw new ApiError(422, "AMOUNT_NOT_FOUND", "Could not find an expense amount in the input");
  }
  return Number(match[1].replace(/,/g, ""));
}

function extractCurrency(input: string, fallback: string): string {
  if (/\bUSD\b|US\$/i.test(input)) return "USD";
  if (/\bEUR\b|€/i.test(input)) return "EUR";
  if (/\bGBP\b|£/i.test(input)) return "GBP";
  if (/\bSGD\b|S\$/i.test(input)) return "SGD";
  return fallback;
}

function extractPaymentMethod(input: string): string | undefined {
  const patterns = [
    /\b(?:using|with|paid (?:by|with))\s+(?:my\s+)?([a-z0-9][a-z0-9 &-]{0,35}?(?:card|pay|cash|paynow|grabpay))\b/i,
    /\b(cash|paynow|grabpay|apple pay|google pay)\b/i,
  ];
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match?.[1]) return titleCase(match[1].trim());
  }
  return undefined;
}

function extractMerchant(input: string): string | undefined {
  const match = input.match(/\b(?:at|from)\s+(.+?)(?=\s*[,;]|\s+(?:for|cost(?:ing)?|using|with|paid)\b|\s+(?:S?\$|SGD|USD|EUR|GBP)\s*\d|$)/i);
  return match?.[1] ? titleCase(match[1].trim()) : undefined;
}

function extractDescription(input: string, merchant?: string): string {
  const beforeMerchant = input.match(/^\s*(.+?)\s+(?:at|from)\s+/i)?.[1];
  if (beforeMerchant) return sentenceCase(beforeMerchant.trim());

  let cleaned = input
    .replace(/(?:\bSGD\s*|S\$\s*|\$\s*)\d[\d,.]*/gi, "")
    .replace(/\b(?:using|with|paid (?:by|with))\s+(?:my\s+)?.+$/i, "")
    .trim().replace(/^[,;\s]+|[,;\s]+$/g, "");
  if (merchant) cleaned = cleaned.replace(new RegExp(`\\b(?:at|from)\\s+${escapeRegExp(merchant)}\\b`, "i"), "").trim();
  return sentenceCase(cleaned || "Expense");
}

function inferCategory(input: string): ExpenseCategory {
  return categoryRules.find(([, pattern]) => pattern.test(input))?.[0] ?? "Other";
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

function sentenceCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class ParserService implements ExpenseParser {
  async parse({ input, inputType, timezone }: ParseExpenseInput): Promise<ExpenseDraft> {
    const env = getEnv();
    const selectedTimezone = timezone ?? env.DEFAULT_TIMEZONE;
    logger.info("rules.parse.started", {
      inputType,
      timezone: selectedTimezone,
      inputLength: input.length,
    });
    const merchant = extractMerchant(input);
    const paymentMethod = extractPaymentMethod(input);
    const expense = expenseDraftSchema.parse({
      amount: extractAmount(input),
      currency: extractCurrency(input, env.DEFAULT_CURRENCY),
      ...(merchant ? { merchant } : {}),
      description: extractDescription(input, merchant),
      category: inferCategory(input),
      expenseDate: extractDate(input, selectedTimezone),
      ...(paymentMethod ? { paymentMethod } : {}),
      inputType,
    });
    logger.info("rules.parse.succeeded", {
      amount: expense.amount,
      currency: expense.currency,
      merchant: expense.merchant,
      category: expense.category,
      expenseDate: expense.expenseDate,
    });
    return expense;
  }
}
