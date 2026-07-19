import { Router } from "express";
import { ReceiptController } from "../controllers/receipt.controller";
import { validate } from "../middleware/validate";
import { receiptParseSchema } from "../schemas/expense.schemas";
import { asyncHandler } from "../utils/async-handler";

export function receiptRoutes(controller: ReceiptController): Router {
  const router = Router();
  router.post("/parse", validate(receiptParseSchema), asyncHandler(controller.parse));
  return router;
}
