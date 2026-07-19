import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { ExpenseRepository, ExpenseUpdate } from "../src/services/expense.repository";
import { ParserService } from "../src/services/parser.service";
import type { Expense, ExpenseDraft, ExpenseFilters } from "../src/types/expense";

process.env.NODE_ENV = "test";
process.env.API_KEY = "test-api-key-that-is-long";
process.env.NOTION_TOKEN = "test-notion-token";
process.env.NOTION_DATA_SOURCE_ID = "test-data-source-id";
process.env.DEFAULT_CURRENCY = "SGD";
process.env.DEFAULT_TIMEZONE = "Asia/Singapore";

class MemoryExpenseRepository implements ExpenseRepository {
  private expenses: Expense[] = [];

  async create(draft: ExpenseDraft): Promise<Expense> {
    const now = new Date().toISOString();
    const expense = { ...draft, id: randomUUID(), createdAt: now, updatedAt: now };
    this.expenses.push(expense);
    return expense;
  }

  async list(filters: ExpenseFilters) {
    const filtered = this.filter(filters);
    return { expenses: filtered.slice(0, filters.pageSize), nextCursor: null, hasMore: false };
  }

  async listAll(filters: Omit<ExpenseFilters, "pageSize" | "cursor">): Promise<Expense[]> {
    return this.filter(filters);
  }

  async getById(id: string): Promise<Expense | null> {
    return this.expenses.find((expense) => expense.id === id) ?? null;
  }

  async update(id: string, changes: ExpenseUpdate): Promise<Expense | null> {
    const index = this.expenses.findIndex((expense) => expense.id === id);
    if (index < 0) return null;
    const existing = this.expenses[index];
    if (!existing) return null;
    const updated = { ...existing, ...changes, updatedAt: new Date().toISOString() };
    this.expenses[index] = updated;
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const previousLength = this.expenses.length;
    this.expenses = this.expenses.filter((expense) => expense.id !== id);
    return this.expenses.length !== previousLength;
  }

  private filter(filters: Omit<ExpenseFilters, "pageSize" | "cursor">): Expense[] {
    return this.expenses.filter((expense) =>
      (!filters.category || expense.category === filters.category)
      && (!filters.dateFrom || expense.expenseDate >= filters.dateFrom)
      && (!filters.dateTo || expense.expenseDate <= filters.dateTo));
  }
}

const apiKey = process.env.API_KEY;
let repository: MemoryExpenseRepository;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  repository = new MemoryExpenseRepository();
  app = createApp({ expenseRepository: repository, parserService: new ParserService() });
});

describe("expense API", () => {
  it("exposes a public health check and protects API routes", async () => {
    await request(app).get("/health").expect(200).expect(({ body }) => {
      expect(body.success).toBe(true);
      expect(body.status).toBe("ok");
    });

    await request(app).get("/api/expenses").expect(401).expect(({ body }) => {
      expect(body.error.code).toBe("UNAUTHORIZED");
    });
  });

  it("parses the documented voice example without saving it", async () => {
    const response = await request(app)
      .post("/api/expenses/parse")
      .set("X-API-Key", apiKey)
      .send({
        input: "Lunch at Toast Box, $7.80 using my DBS card",
        inputType: "voice",
        timezone: "Asia/Singapore",
      })
      .expect(200);

    expect(response.body).toMatchObject({
      success: true,
      requiresConfirmation: true,
      expense: {
        amount: 7.8,
        currency: "SGD",
        merchant: "Toast Box",
        description: "Lunch",
        category: "Food & Drinks",
        paymentMethod: "DBS Card",
        inputType: "voice",
      },
    });
    expect((await repository.listAll({}))).toHaveLength(0);
  });

  it("rejects saving unless confirmation is explicit", async () => {
    const response = await request(app)
      .post("/api/expenses")
      .set("X-API-Key", apiKey)
      .send({ expense: validDraft() })
      .expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(await repository.listAll({})).toHaveLength(0);
  });

  it("rejects malformed JSON and impossible dates consistently", async () => {
    await request(app)
      .post("/api/expenses/parse")
      .set("X-API-Key", apiKey)
      .set("Content-Type", "application/json")
      .send("{broken")
      .expect(400)
      .expect(({ body }) => expect(body.error.code).toBe("INVALID_JSON"));

    await request(app)
      .post("/api/expenses")
      .set("X-API-Key", apiKey)
      .send({ confirmed: true, expense: { ...validDraft(), expenseDate: "2026-02-30" } })
      .expect(400)
      .expect(({ body }) => expect(body.error.code).toBe("VALIDATION_ERROR"));
  });

  it("creates, reads, updates, lists, summarizes, and deletes an expense", async () => {
    const createResponse = await request(app)
      .post("/api/expenses")
      .set("X-API-Key", apiKey)
      .send({ confirmed: true, expense: validDraft() })
      .expect(201);
    const id = createResponse.body.expense.id as string;

    await request(app)
      .get(`/api/expenses/${id}`)
      .set("X-API-Key", apiKey)
      .expect(200)
      .expect(({ body }) => expect(body.expense.amount).toBe(7.8));

    await request(app)
      .patch(`/api/expenses/${id}`)
      .set("X-API-Key", apiKey)
      .send({ amount: 8.2, notes: "Added kopi" })
      .expect(200)
      .expect(({ body }) => expect(body.expense.notes).toBe("Added kopi"));

    await request(app)
      .get("/api/expenses?category=Food%20%26%20Drinks")
      .set("X-API-Key", apiKey)
      .expect(200)
      .expect(({ body }) => expect(body.expenses).toHaveLength(1));

    await request(app)
      .get("/api/summary")
      .set("X-API-Key", apiKey)
      .expect(200)
      .expect(({ body }) => {
        expect(body.summary.count).toBe(1);
        expect(body.summary.totalsByCurrency.SGD).toBe(8.2);
      });

    await request(app)
      .delete(`/api/expenses/${id}`)
      .set("X-API-Key", apiKey)
      .expect(200);

    await request(app).get(`/api/expenses/${id}`).set("X-API-Key", apiKey).expect(404);
  });

  it("validates receipt input before returning the placeholder response", async () => {
    await request(app)
      .post("/api/receipts/parse")
      .set("X-API-Key", apiKey)
      .send({ image: "base64-data", mimeType: "image/jpeg" })
      .expect(501)
      .expect(({ body }) => {
        expect(body.error.code).toBe("RECEIPT_PARSING_NOT_IMPLEMENTED");
      });
  });
});

function validDraft(): ExpenseDraft {
  return {
    amount: 7.8,
    currency: "SGD",
    merchant: "Toast Box",
    description: "Lunch",
    category: "Food & Drinks",
    expenseDate: "2026-07-18",
    paymentMethod: "DBS Card",
    inputType: "voice",
  };
}
