import { ExpenseFor } from "../../domain/enums/ExpenseFor";
import { ExpenseReportType } from "../../domain/enums/ExpenseReportType";
import { Status } from "../../domain/enums/status";

export interface ExpenseReportQuery {
  /** Expense Report filter dropdown. */
  type: ExpenseReportType;
  clientId?: string;
  transporterId?: string;
  vehicleId?: string;
  driverId?: string;
  search?: string;
  from: Date;
  to: Date;
}

export interface ExpenseReportRow {
  sn: number;
  id: string;
  /** No trip FK on expense — reserved for UI Trip Name column. */
  tripName: string | null;
  date: Date;
  expenseName: string | null;
  quantity: number | null;
  amount: number;
  odometer: number | null;
  entryBy: {
    id: string;
    name: string | null;
    companyName: string;
    userName?: string;
  } | null;
  expenseFor: ExpenseFor;
  client: {
    id: string;
    name: string | null;
    companyName: string;
  };
  transporter: {
    id: string;
    name: string | null;
    companyName: string;
  };
  vehicle: {
    id: string;
    vehicle: string;
    vehicleNickname: string | null;
  } | null;
  driver: {
    id: string;
    firstName: string;
    lastName: string;
    name: string;
  } | null;
  expenseType: {
    id: string;
    expenseName: string;
  };
  engineHours: number | null;
  description: string | null;
  supplier: string | null;
  buyer: string | null;
  status: Status | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IExpenseReportService {
  getExpenseReport(query: ExpenseReportQuery): Promise<ExpenseReportRow[]>;
}
