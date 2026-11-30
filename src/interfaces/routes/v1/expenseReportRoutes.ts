import { Router } from "express";
import { container } from "tsyringe";
import { ExpenseReportController } from "../../controllers/v1/ExpenseReportController";

const router = Router();
const controller = container.resolve(ExpenseReportController);

router.get("/", controller.getExpenseReport);

export default router;
