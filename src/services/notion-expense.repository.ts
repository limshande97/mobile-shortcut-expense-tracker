import { randomUUID } from "node:crypto";
import { Client, isFullPage } from "@notionhq/client";
import { getEnv } from "../config/env";
import { NOTION_PROPERTIES as P } from "../config/notion";
import type { Expense, ExpenseDraft, ExpenseFilters, ExpenseListResult } from "../types/expense";
import { ApiError } from "../utils/api-error";
import { logger } from "../utils/logger";
import type { ExpenseRepository, ExpenseUpdate } from "./expense.repository";

type NotionProperty = Record<string, unknown>;
type NotionPage = { id: string; properties: Record<string, NotionProperty> };

function richText(content?: string): Array<{ text: { content: string } }> {
  return content ? [{ text: { content } }] : [];
}

function propertyText(property?: NotionProperty): string | undefined {
  if (!property) return undefined;
  const values = (property.rich_text ?? property.title) as Array<{ plain_text?: string }> | undefined;
  const result = values?.map((value) => value.plain_text ?? "").join("").trim();
  return result || undefined;
}

function propertySelect(property?: NotionProperty): string | undefined {
  return (property?.select as { name?: string } | null | undefined)?.name;
}

function propertyDate(property?: NotionProperty): string | undefined {
  return (property?.date as { start?: string } | null | undefined)?.start;
}

function pageToExpense(page: NotionPage): Expense {
  const properties = page.properties;
  const id = propertyText(properties[P.id]);
  const description = propertyText(properties[P.description]);
  const category = propertySelect(properties[P.category]);
  const expenseDate = propertyDate(properties[P.expenseDate]);
  const inputType = propertySelect(properties[P.inputType]);
  const createdAt = propertyDate(properties[P.createdAt]);
  const updatedAt = propertyDate(properties[P.updatedAt]);
  const amount = properties[P.amount]?.number;
  const currency = propertySelect(properties[P.currency]);

  if (!id || !description || !category || !expenseDate || !inputType || !createdAt
    || !updatedAt || typeof amount !== "number" || !currency) {
    throw new ApiError(500, "INVALID_NOTION_RECORD", "A Notion expense record is missing required properties");
  }

  return {
    id,
    amount,
    currency,
    ...(propertyText(properties[P.merchant]) ? { merchant: propertyText(properties[P.merchant]) } : {}),
    description,
    category: category as Expense["category"],
    expenseDate: expenseDate.slice(0, 10),
    ...(propertyText(properties[P.paymentMethod]) ? { paymentMethod: propertyText(properties[P.paymentMethod]) } : {}),
    ...(propertyText(properties[P.notes]) ? { notes: propertyText(properties[P.notes]) } : {}),
    inputType: inputType as Expense["inputType"],
    createdAt,
    updatedAt,
  };
}

function propertiesForDraft(expense: ExpenseDraft, id: string, now: string): Record<string, unknown> {
  return {
    [P.id]: { rich_text: richText(id) },
    [P.amount]: { number: expense.amount },
    [P.currency]: { select: { name: expense.currency } },
    [P.merchant]: { rich_text: richText(expense.merchant) },
    [P.description]: { title: richText(expense.description) },
    [P.category]: { select: { name: expense.category } },
    [P.expenseDate]: { date: { start: expense.expenseDate } },
    [P.paymentMethod]: { rich_text: richText(expense.paymentMethod) },
    [P.notes]: { rich_text: richText(expense.notes) },
    [P.inputType]: { select: { name: expense.inputType } },
    [P.createdAt]: { date: { start: now } },
    [P.updatedAt]: { date: { start: now } },
  };
}

function propertiesForUpdate(changes: ExpenseUpdate, now: string): Record<string, unknown> {
  const properties: Record<string, unknown> = { [P.updatedAt]: { date: { start: now } } };
  if (changes.amount !== undefined) properties[P.amount] = { number: changes.amount };
  if (changes.currency !== undefined) properties[P.currency] = { select: { name: changes.currency } };
  if (changes.merchant !== undefined) properties[P.merchant] = { rich_text: richText(changes.merchant) };
  if (changes.description !== undefined) properties[P.description] = { title: richText(changes.description) };
  if (changes.category !== undefined) properties[P.category] = { select: { name: changes.category } };
  if (changes.expenseDate !== undefined) properties[P.expenseDate] = { date: { start: changes.expenseDate } };
  if (changes.paymentMethod !== undefined) properties[P.paymentMethod] = { rich_text: richText(changes.paymentMethod) };
  if (changes.notes !== undefined) properties[P.notes] = { rich_text: richText(changes.notes) };
  return properties;
}

function filtersFor(filters: Omit<ExpenseFilters, "pageSize" | "cursor">): Record<string, unknown> | undefined {
  const conditions: Record<string, unknown>[] = [];
  if (filters.category) {
    conditions.push({ property: P.category, select: { equals: filters.category } });
  }
  if (filters.dateFrom) {
    conditions.push({ property: P.expenseDate, date: { on_or_after: filters.dateFrom } });
  }
  if (filters.dateTo) {
    conditions.push({ property: P.expenseDate, date: { on_or_before: filters.dateTo } });
  }
  if (conditions.length === 0) return undefined;
  return conditions.length === 1 ? conditions[0] : { and: conditions };
}

export class NotionExpenseRepository implements ExpenseRepository {
  private readonly client: Client;
  private readonly dataSourceId: string;

  constructor(client?: Client, dataSourceId?: string) {
    const env = getEnv();
    this.client = client ?? new Client({ auth: env.NOTION_TOKEN, notionVersion: "2025-09-03" });
    this.dataSourceId = dataSourceId ?? env.NOTION_DATA_SOURCE_ID;
  }

  async create(expense: ExpenseDraft): Promise<Expense> {
    const id = randomUUID();
    const now = new Date().toISOString();
    logger.info("notion.expense.create.started", {
      id,
      amount: expense.amount,
      currency: expense.currency,
      category: expense.category,
      expenseDate: expense.expenseDate,
    });
    const page = await this.client.pages.create({
      parent: { type: "data_source_id", data_source_id: this.dataSourceId },
      properties: propertiesForDraft(expense, id, now) as never,
    });
    if (!isFullPage(page)) throw new ApiError(502, "NOTION_ERROR", "Notion returned an incomplete page");
    const created = pageToExpense(page as unknown as NotionPage);
    logger.info("notion.expense.create.succeeded", { id: created.id });
    return created;
  }

  async list(filters: ExpenseFilters): Promise<ExpenseListResult> {
    const filter = filtersFor(filters);
    const response = await this.client.dataSources.query({
      data_source_id: this.dataSourceId,
      page_size: filters.pageSize,
      ...(filters.cursor ? { start_cursor: filters.cursor } : {}),
      ...(filter ? { filter: filter as never } : {}),
      sorts: [{ property: P.expenseDate, direction: "descending" }],
    });
    return {
      expenses: response.results.filter(isFullPage).map((page) => pageToExpense(page as unknown as NotionPage)),
      nextCursor: response.next_cursor,
      hasMore: response.has_more,
    };
  }

  async listAll(filters: Omit<ExpenseFilters, "pageSize" | "cursor">): Promise<Expense[]> {
    const expenses: Expense[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.list({ ...filters, pageSize: 100, ...(cursor ? { cursor } : {}) });
      expenses.push(...page.expenses);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return expenses;
  }

  async getById(id: string): Promise<Expense | null> {
    const page = await this.findPage(id);
    return page ? pageToExpense(page) : null;
  }

  async update(id: string, changes: ExpenseUpdate): Promise<Expense | null> {
    const existing = await this.findPage(id);
    if (!existing) return null;
    const updated = await this.client.pages.update({
      page_id: existing.id,
      properties: propertiesForUpdate(changes, new Date().toISOString()) as never,
    });
    if (!isFullPage(updated)) throw new ApiError(502, "NOTION_ERROR", "Notion returned an incomplete page");
    return pageToExpense(updated as unknown as NotionPage);
  }

  async delete(id: string): Promise<boolean> {
    const existing = await this.findPage(id);
    if (!existing) return false;
    await this.client.pages.update({ page_id: existing.id, archived: true });
    return true;
  }

  private async findPage(id: string): Promise<NotionPage | null> {
    const response = await this.client.dataSources.query({
      data_source_id: this.dataSourceId,
      page_size: 1,
      filter: { property: P.id, rich_text: { equals: id } },
    });
    const page = response.results.find(isFullPage);
    return page ? page as unknown as NotionPage : null;
  }
}
