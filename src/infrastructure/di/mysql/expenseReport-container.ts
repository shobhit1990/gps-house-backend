import { container } from "tsyringe";
import { IExpenseReportService } from "../../../services/interfaces/IExpenseReportService";
import { ExpenseReportService } from "../../../services/ExpenseReportService";

export function registerExpenseReportDependencies() {
  container.register<IExpenseReportService>(
    "IExpenseReportService",
    ExpenseReportService,
  );
}
