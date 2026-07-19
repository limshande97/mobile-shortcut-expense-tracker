import type { Request, Response } from "express";
import type {
  CreateExpenseInput,
  ListExpensesInput,
  ParseExpenseInput,
  QuickAddExpenseInput,
  UpdateExpenseInput,
} from "../schemas/expense.schemas";
import type { ExpenseRepository } from "../services/expense.repository";
import type { ExpenseParser } from "../services/expense-parser";
import { ApiError } from "../utils/api-error";

export class ExpenseController {
  constructor(
    private readonly repository: ExpenseRepository,
    private readonly parser: ExpenseParser,
  ) {}

  parse = async (req: Request, res: Response): Promise<void> => {
    const input = req.validated?.body as ParseExpenseInput;
    const expense = await this.parser.parse(input);
    res.json({ success: true, requiresConfirmation: true, expense });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { expense } = req.validated?.body as CreateExpenseInput;
    const created = await this.repository.create(expense);
    res.status(201).json({ success: true, expense: created });
  };

  quickAdd = async (req: Request, res: Response): Promise<void> => {
    const { confirmed: _confirmed, ...parseInput } = req.validated
      ?.body as QuickAddExpenseInput;
    const draft = await this.parser.parse(parseInput);
    const expense = await this.repository.create(draft);
    res.status(201).json({ success: true, expense });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const filters = req.validated?.query as ListExpensesInput;
    const result = await this.repository.list(filters);
    res.json({
      success: true,
      expenses: result.expenses,
      pagination: { nextCursor: result.nextCursor, hasMore: result.hasMore },
    });
  };

  get = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const expense = await this.repository.getById(id);
    if (!expense)
      throw new ApiError(
        404,
        "EXPENSE_NOT_FOUND",
        `Expense ${id} was not found`,
      );
    res.json({ success: true, expense });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const changes = req.validated?.body as UpdateExpenseInput;
    const expense = await this.repository.update(id, changes);
    if (!expense)
      throw new ApiError(
        404,
        "EXPENSE_NOT_FOUND",
        `Expense ${id} was not found`,
      );
    res.json({ success: true, expense });
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const deleted = await this.repository.delete(id);
    if (!deleted)
      throw new ApiError(
        404,
        "EXPENSE_NOT_FOUND",
        `Expense ${id} was not found`,
      );
    res.json({ success: true, deleted: true, id });
  };
}
