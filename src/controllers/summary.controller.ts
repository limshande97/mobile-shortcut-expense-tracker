import type { Request, Response } from "express";
import type { SummaryQueryInput } from "../schemas/expense.schemas";
import { SummaryService } from "../services/summary.service";

export class SummaryController {
  constructor(private readonly summaryService: SummaryService) {}

  get = async (req: Request, res: Response): Promise<void> => {
    const filters = req.validated?.query as SummaryQueryInput;
    const summary = await this.summaryService.getSummary(filters);
    res.json({ success: true, summary });
  };
}
