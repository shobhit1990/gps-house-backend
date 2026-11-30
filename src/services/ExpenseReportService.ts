import { inject, injectable } from "tsyringe";
import { Expense } from "../domain/entities/mysql/Expense";
import { ExpenseFor } from "../domain/enums/ExpenseFor";
import { ExpenseReportType } from "../domain/enums/ExpenseReportType";
import { IExpenseRepository } from "../domain/repositories/mysql/IExpenseRepository";
import { AppError } from "../utils/errors";
import {
  ExpenseReportQuery,
  ExpenseReportRow,
  IExpenseReportService,
} from "./interfaces/IExpenseReportService";

@injectable()
export class ExpenseReportService implements IExpenseReportService {
  constructor(
    @inject("IExpenseRepository")
    private readonly expenseRepository: IExpenseRepository,
  ) {}

  async getExpenseReport(
    query: ExpenseReportQuery,
  ): Promise<ExpenseReportRow[]> {
    if (Number.isNaN(query.from.getTime()) || Number.isNaN(query.to.getTime())) {
      throw new AppError("Invalid from or to datetime", 400);
    }
    if (query.to.getTime() < query.from.getTime()) {
      throw new AppError("to must be on or after from", 400);
    }

    this.assertTypeParams(query);

    const expenses = await this.expenseRepository.findForReport({
      expenseFor: this.toExpenseFor(query.type),
      clientExternalId: query.clientId,
      transporterExternalId: query.transporterId,
      vehicleExternalId: query.vehicleId,
      driverExternalId: query.driverId,
      from: query.from,
      to: query.to,
      search: query.search,
    });

    return expenses.map((expense, index) => this.toRow(expense, index + 1));
  }

  /**
   * Secondary dropdown rules (UI):
   * - Vehicle Wise → vehicle (master/vehicle)
   * - Driver Wise → driver (master/driver)
   * - Trip Wise / General Wise → no secondary entity required
   */
  private assertTypeParams(query: ExpenseReportQuery): void {
    switch (query.type) {
      case ExpenseReportType.VEHICLE_WISE:
        if (query.driverId) {
          throw new AppError(
            "driver is only allowed when type=Driver Wise",
            400,
          );
        }
        break;
      case ExpenseReportType.DRIVER_WISE:
        if (query.vehicleId) {
          throw new AppError(
            "vehicle is only allowed when type=Vehicle Wise",
            400,
          );
        }
        break;
      case ExpenseReportType.TRIP_WISE:
      case ExpenseReportType.GENERAL_WISE:
        if (query.vehicleId || query.driverId) {
          throw new AppError(
            `vehicle/driver are not allowed when type=${query.type}`,
            400,
          );
        }
        break;
      default:
        break;
    }
  }

  private toExpenseFor(type: ExpenseReportType): ExpenseFor | undefined {
    if (type === ExpenseReportType.VEHICLE_WISE) {
      return ExpenseFor.VEHICLE_WISE;
    }
    if (type === ExpenseReportType.DRIVER_WISE) {
      return ExpenseFor.DRIVER_WISE;
    }
    return undefined;
  }

  private toRow(expense: Expense, sn: number): ExpenseReportRow {
    const vehicle = expense.vehicle;
    const driver = expense.driver;
    const createdBy = expense.createdBy;

    return {
      sn,
      id: expense.externalId,
      tripName: null,
      date: expense.expenseDate,
      expenseName: expense.expenseName ?? null,
      quantity: expense.quantity ?? null,
      amount: Number(expense.amount),
      odometer: expense.odometer ?? null,
      entryBy:
        createdBy && !createdBy.isDeleted
          ? {
              id: createdBy.externalId,
              name: createdBy.name ?? null,
              companyName: createdBy.companyName,
              userName: createdBy.userName,
            }
          : null,
      expenseFor: expense.expenseFor,
      client: {
        id: expense.client.externalId,
        name: expense.client.name ?? null,
        companyName: expense.client.companyName,
      },
      transporter: {
        id: expense.transporter.externalId,
        name: expense.transporter.name ?? null,
        companyName: expense.transporter.companyName,
      },
      vehicle:
        vehicle && !vehicle.isDeleted
          ? {
              id: vehicle.externalId,
              vehicle: vehicle.vehicle,
              vehicleNickname: vehicle.vehicleNickname ?? null,
            }
          : null,
      driver:
        driver && !driver.isDeleted
          ? {
              id: driver.externalId,
              firstName: driver.firstName,
              lastName: driver.lastName,
              name: `${driver.firstName} ${driver.lastName}`.trim(),
            }
          : null,
      expenseType: {
        id: expense.expenseType.externalId,
        expenseName: expense.expenseType.expenseName,
      },
      engineHours: expense.engineHours ?? null,
      description: expense.description ?? null,
      supplier: expense.supplier ?? null,
      buyer: expense.buyer ?? null,
      status: expense.status ?? null,
      createdAt: expense.createdAt,
      updatedAt: expense.updatedAt,
    };
  }
}
