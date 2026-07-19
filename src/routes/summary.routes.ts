import { Router } from "express";
import { SummaryController } from "../controllers/summary.controller";
import { validate } from "../middleware/validate";
import { summaryQuerySchema } from "../schemas/expense.schemas";
import { asyncHandler } from "../utils/async-handler";

export function summaryRoutes(controller: SummaryController): Router {
  const router = Router();
  router.get("/", validate(summaryQuerySchema, "query"), asyncHandler(controller.get));
  return router;
}
