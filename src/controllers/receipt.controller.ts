import type { Request, Response } from "express";
import { ApiError } from "../utils/api-error";

export class ReceiptController {
  parse = async (_req: Request, _res: Response): Promise<void> => {
    throw new ApiError(
      501,
      "RECEIPT_PARSING_NOT_IMPLEMENTED",
      "Receipt image extraction is not available in this iteration",
    );
  };
}
