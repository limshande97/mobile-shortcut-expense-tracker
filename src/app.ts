import express, { type Express } from "express";
import { ExpenseController } from "./controllers/expense.controller";
import { ReceiptController } from "./controllers/receipt.controller";
import { SummaryController } from "./controllers/summary.controller";
import { requireApiKey } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestLogger } from "./middleware/request-logger";
import { expenseRoutes } from "./routes/expense.routes";
import { receiptRoutes } from "./routes/receipt.routes";
import { summaryRoutes } from "./routes/summary.routes";
import type { ExpenseRepository } from "./services/expense.repository";
import type { ExpenseParser } from "./services/expense-parser";
import { NotionExpenseRepository } from "./services/notion-expense.repository";
import { createExpenseParser } from "./services/parser.factory";
import { SummaryService } from "./services/summary.service";

export interface AppDependencies {
  expenseRepository?: ExpenseRepository;
  parserService?: ExpenseParser;
}

export function createApp(dependencies: AppDependencies = {}): Express {
  const repository = dependencies.expenseRepository ?? new NotionExpenseRepository();
  const parser = dependencies.parserService ?? createExpenseParser();
  const expenseController = new ExpenseController(repository, parser);

  const app = express();
  app.disable("x-powered-by");
  app.use(requestLogger);
  app.use(express.json({ limit: "10mb" }));

  app.get("/health", (_req, res) => {
    res.json({ success: true, status: "ok", timestamp: new Date().toISOString() });
  });

  app.use("/api", requireApiKey);
  app.use("/api/expenses", expenseRoutes(expenseController));
  app.use("/api/receipts", receiptRoutes(new ReceiptController()));
  app.use("/api/summary", summaryRoutes(new SummaryController(new SummaryService(repository))));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
