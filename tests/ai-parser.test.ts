import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { AiParserService } from "../src/services/ai-parser.service";
import { FallbackParserService } from "../src/services/fallback-parser.service";
import { ParserService } from "../src/services/parser.service";

const options = {
  model: "test-model",
  defaultCurrency: "SGD",
  defaultTimezone: "Asia/Singapore",
};

describe("AI expense parser", () => {
  it("maps structured model output into a validated expense draft", async () => {
    const parse = vi.fn().mockResolvedValue({
      output_parsed: {
        amount: 19.98,
        currency: null,
        merchant: "Netflix",
        description: "Monthly streaming plan",
        category: "Subscriptions",
        expenseDate: "2026-07-18",
        paymentMethod: "DBS Card",
        notes: null,
      },
    });
    const client = { responses: { parse } } as unknown as Pick<OpenAI, "responses">;
    const parser = new AiParserService(client, options);

    const result = await parser.parse({
      input: "Netflix renewed for $19.98 using my DBS card",
      inputType: "voice",
      timezone: "Asia/Singapore",
    });

    expect(result).toEqual({
      amount: 19.98,
      currency: "SGD",
      merchant: "Netflix",
      description: "Monthly streaming plan",
      category: "Subscriptions",
      expenseDate: "2026-07-18",
      paymentMethod: "DBS Card",
      inputType: "voice",
    });
    expect(parse).toHaveBeenCalledWith(expect.objectContaining({
      model: "test-model",
      store: false,
      text: { format: expect.anything() },
    }));
  });

  it("uses the deterministic parser if the AI provider is unavailable", async () => {
    const primary = {
      parse: vi.fn().mockRejectedValue(new Error("provider unavailable")),
    };
    const parser = new FallbackParserService(primary, new ParserService());

    const result = await parser.parse({
      input: "Lunch at Toast Box, $7.80 using my DBS card",
      inputType: "text",
      timezone: "Asia/Singapore",
    });

    expect(result).toMatchObject({
      amount: 7.8,
      merchant: "Toast Box",
      category: "Food & Drinks",
      paymentMethod: "DBS Card",
    });
  });
});
