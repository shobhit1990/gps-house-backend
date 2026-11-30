import { Expense } from "../../entities/mysql/Expense";
import { Client } from "../../entities/mysql/Client";
import { ExpenseFor } from "../../enums/ExpenseFor";

export interface ExpenseReportFilter {
  expenseFor?: ExpenseFor;
  clientExternalId?: string;
  transporterExternalId?: string;
  vehicleExternalId?: string;
  driverExternalId?: string;
  from: Date;
  to: Date;
  search?: string;
}

export interface IExpenseRepository {
  getExpenses(limit?: number, offset?: number): Promise<Expense[]>;

  getExpenseById(externalId: string): Promise<Expense | null>;

  findForReport(filter: ExpenseReportFilter): Promise<Expense[]>;

  createExpense(expense: Expense): Promise<Expense>;

  updateExpense(expense: Expense): Promise<Expense>;

  deleteExpense(externalId: string, deletedBy?: Client): Promise<void>;
}
