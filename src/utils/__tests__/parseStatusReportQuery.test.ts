import { Request } from "express";
import { IdleSummaryStatus } from "../../domain/enums/IdleSummaryStatus";
import { VehicleStatus } from "../../domain/enums/VehicleStatus";
import {
  parseIdleSummaryStatuses,
  parseVehicleStatuses,
  readIdleSummaryStatuses,
  readStatusReportStatuses,
} from "../parseStatusReportQuery";

function makeReq(query: Record<string, unknown>): Request {
  return { query } as Request;
}

describe("parseStatusReportQuery", () => {
  test("parses repeated status query values as an array", () => {
    expect(
      readStatusReportStatuses(
        makeReq({ status: ["Idle", "Overspeed"] }),
      ),
    ).toEqual([VehicleStatus.IDLE, VehicleStatus.OVERSPEED]);
  });

  test("parses status[] query key as an array", () => {
    expect(
      readStatusReportStatuses(
        makeReq({ "status[]": ["Ignition On", "Ignition Off"] }),
      ),
    ).toEqual([VehicleStatus.IGNITION_ON, VehicleStatus.IGNITION_OFF]);
  });

  test("parses comma-separated status string as an array", () => {
    expect(
      readStatusReportStatuses(makeReq({ status: "Idle,Overspeed,Unreachable" })),
    ).toEqual([
      VehicleStatus.IDLE,
      VehicleStatus.OVERSPEED,
      VehicleStatus.UNREACHABLE,
    ]);
  });

  test("parses JSON array status string as an array", () => {
    expect(
      readStatusReportStatuses(
        makeReq({ status: '["Idle","Ac On","Overspeed"]' }),
      ),
    ).toEqual([
      VehicleStatus.IDLE,
      VehicleStatus.AC_ON,
      VehicleStatus.OVERSPEED,
    ]);
  });

  test("deduplicates and normalizes case", () => {
    expect(
      parseVehicleStatuses(["idle", "IDLE", "Overspeed"]),
    ).toEqual([VehicleStatus.IDLE, VehicleStatus.OVERSPEED]);
  });

  test("returns undefined when status is omitted", () => {
    expect(readStatusReportStatuses(makeReq({}))).toBeUndefined();
  });

  test("rejects unknown status values", () => {
    expect(() =>
      readStatusReportStatuses(makeReq({ status: "Idle,NotAStatus" })),
    ).toThrow(/Invalid status/);
  });
});

describe("readIdleSummaryStatuses", () => {
  test("parses IdleSummaryStatus multi-select array", () => {
    expect(
      readIdleSummaryStatuses(
        makeReq({ status: ["Idle", "Ignition Off"] }),
      ),
    ).toEqual([IdleSummaryStatus.IDLE, IdleSummaryStatus.IGNITION_OFF]);
  });

  test("parses JSON array and rejects VehicleStatus-only values", () => {
    expect(
      readIdleSummaryStatuses(
        makeReq({ status: '["Idle","Ignition Off"]' }),
      ),
    ).toEqual([IdleSummaryStatus.IDLE, IdleSummaryStatus.IGNITION_OFF]);

    expect(() =>
      readIdleSummaryStatuses(makeReq({ status: "Overspeed" })),
    ).toThrow(/IdleSummaryStatus/);
  });

  test("deduplicates case-insensitive IdleSummaryStatus values", () => {
    expect(
      parseIdleSummaryStatuses(["idle", "IDLE", "ignition off"]),
    ).toEqual([IdleSummaryStatus.IDLE, IdleSummaryStatus.IGNITION_OFF]);
  });
});
