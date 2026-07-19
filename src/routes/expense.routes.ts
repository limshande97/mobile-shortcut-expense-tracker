import { Router } from "express";
import { ExpenseController } from "../controllers/expense.controller";
import { validate } from "../middleware/validate";
import {
  createExpenseSchema,
  expenseIdSchema,
  listExpensesSchema,
  parseExpenseSchema,
  quickAddExpenseSchema,
  updateExpenseSchema,
} from "../schemas/expense.schemas";
import { asyncHandler } from "../utils/async-handler";

export function expenseRoutes(controller: ExpenseController): Router {
  const router = Router();
  router.post(
    "/parse",
    validate(parseExpenseSchema),
    asyncHandler(controller.parse),
  );
  router.post(
    "/quick-add",
    validate(quickAddExpenseSchema),
    asyncHandler(controller.quickAdd),
  );
  router.post(
    "/",
    (req, _res, next) => {
      if (process.env.NODE_ENV !== "production") {
        console.log(
          "[DEBUG] POST /api/expenses raw body:",
          JSON.stringify(req.body, null, 2),
        );
      }
      next();
    },
    validate(createExpenseSchema),
    asyncHandler(controller.create),
  );
  router.get(
    "/",
    validate(listExpensesSchema, "query"),
    asyncHandler(controller.list),
  );
  router.get(
    "/:id",
    validate(expenseIdSchema, "params"),
    asyncHandler(controller.get),
  );
  router.patch(
    "/:id",
    validate(expenseIdSchema, "params"),
    validate(updateExpenseSchema),
    asyncHandler(controller.update),
  );
  router.delete(
    "/:id",
    validate(expenseIdSchema, "params"),
    asyncHandler(controller.delete),
  );
  return router;
}
