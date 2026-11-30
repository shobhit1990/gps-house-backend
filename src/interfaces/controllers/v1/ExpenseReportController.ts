import { Request, Response } from "express";
import { inject, injectable } from "tsyringe";
import { ExpenseReportType } from "../../../domain/enums/ExpenseReportType";
import { IExpenseReportService } from "../../../services/interfaces/IExpenseReportService";
import { asyncHandler } from "../../../utils/asyncHandler";
import { AppError } from "../../../utils/errors";
import { parseTravelDateTime } from "../../../utils/travelSummary";

@injectable()
export class ExpenseReportController {
  constructor(
    @inject("IExpenseReportService")
    private readonly expenseReportService: IExpenseReportService,
  ) {}

  /**
   * Expense Report filter API (UI):
   * 1) type = ExpenseReportType (Vehicle Wise | Driver Wise | Trip Wise | General Wise)
   * 2) Secondary column from master:
   *    - Vehicle Wise → vehicle (GET /master/vehicle)
   *    - Driver Wise  → driver  (GET /master/driver)
   *    - Trip Wise / General Wise → no secondary entity
   * 3) from / to datetime range
   * 4) optional search (table search box)
   *
   * GET /expense-report?type=Vehicle Wise&client=&transporter=&vehicle=&from=&to=&search=
   * GET /expense-report?type=Driver Wise&client=&transporter=&driver=&from=&to=&search=
   */
  getExpenseReport = asyncHandler(async (req: Request, res: Response) => {
    const fromRaw = readQuery(req, "from") ?? readQuery(req, "startDate");
    const toRaw = readQuery(req, "to") ?? readQuery(req, "endDate");
    if (!fromRaw || !toRaw) {
      throw new AppError("from and to datetimes are required", 400);
    }

    const type = parseExpenseReportType(
      readQuery(req, "type") ?? readQuery(req, "reportType"),
    );

    const from = parseTravelDateTime(fromRaw, "from");
    const to = parseTravelDateTime(toRaw, "to");
    const clientId = readQuery(req, "client") ?? readQuery(req, "clientId");
    const transporterId =
      readQuery(req, "transporter") ?? readQuery(req, "transporterId");
    const vehicleId = readQuery(req, "vehicle") ?? readQuery(req, "vehicleId");
    const driverId = readQuery(req, "driver") ?? readQuery(req, "driverId");
    const search = readQuery(req, "search");

    const data = await this.expenseReportService.getExpenseReport({
      type,
      clientId,
      transporterId,
      vehicleId,
      driverId,
      search,
      from,
      to,
    });

    res.status(200).json({
      message: "Expense Report fetched successfully",
      filter: {
        type,
        client: clientId ?? null,
        transporter: transporterId ?? null,
        vehicle: vehicleId ?? null,
        driver: driverId ?? null,
        search: search ?? null,
        from: from.toISOString(),
        to: to.toISOString(),
      },
      data,
    });
  });
}

function readQuery(req: Request, key: string): string | undefined {
  const value = req.query[key];
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    return parts.length ? parts.join(",") : undefined;
  }
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseExpenseReportType(raw: string | undefined): ExpenseReportType {
  if (!raw) {
    throw new AppError(
      `type is required (${Object.values(ExpenseReportType).join(", ")})`,
      400,
    );
  }

  const normalized = raw.trim();
  const match = Object.values(ExpenseReportType).find(
    (value) => value.toLowerCase() === normalized.toLowerCase(),
  );
  if (match) {
    return match;
  }

  throw new AppError(
    `type must be one of: ${Object.values(ExpenseReportType).join(", ")}`,
    400,
  );
}
