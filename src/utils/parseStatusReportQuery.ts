import { Request } from "express";
import { IdleSummaryStatus } from "../domain/enums/IdleSummaryStatus";
import { VehicleStatus } from "../domain/enums/VehicleStatus";
import { AppError } from "./errors";

/**
 * Reads multi-select status from query.
 * Accepts:
 * - status=Idle&status=Overspeed
 * - status[]=Idle&status[]=Overspeed
 * - status=Idle,Overspeed
 * - status=["Idle","Overspeed"]
 */
export function readStatusReportStatuses(
  req: Request,
): VehicleStatus[] | undefined {
  const raw = readStatusQueryParts(req);
  if (!raw?.length) {
    return undefined;
  }
  return parseVehicleStatuses(raw);
}

/** Idle Summary Report — IdleSummaryStatus multi-select. */
export function readIdleSummaryStatuses(
  req: Request,
): IdleSummaryStatus[] | undefined {
  const raw = readStatusQueryParts(req);
  if (!raw?.length) {
    return undefined;
  }
  return parseIdleSummaryStatuses(raw);
}

export function parseVehicleStatuses(parts: string[]): VehicleStatus[] {
  return parseEnumStatuses(parts, VehicleStatus, "VehicleStatus");
}

export function parseIdleSummaryStatuses(parts: string[]): IdleSummaryStatus[] {
  return parseEnumStatuses(parts, IdleSummaryStatus, "IdleSummaryStatus");
}

function readStatusQueryParts(req: Request): string[] | undefined {
  return (
    readQueryParts(req, "status") ??
    readQueryParts(req, "statuses") ??
    readQueryParts(req, "status[]") ??
    readQueryParts(req, "statuses[]")
  );
}

function parseEnumStatuses<T extends string>(
  parts: string[],
  enumObject: Record<string, T>,
  enumName: string,
): T[] {
  const values = Object.values(enumObject) as T[];
  const normalized: T[] = [];

  for (const part of parts) {
    const match = values.find(
      (value) => value.toLowerCase() === part.toLowerCase(),
    );
    if (!match) {
      throw new AppError(
        `Invalid status. Use ${enumName} enum values: ${values.join(", ")}`,
        400,
      );
    }
    normalized.push(match);
  }

  return [...new Set(normalized)];
}

function readQueryParts(req: Request, key: string): string[] | undefined {
  const value = req.query[key];
  if (value === undefined || value === null) {
    return undefined;
  }
  const parts = normalizeQueryParts(value);
  return parts.length ? parts : undefined;
}

function normalizeQueryParts(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => normalizeQueryParts(item));
  }
  if (typeof value !== "string") {
    return [];
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return [];
  }

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) =>
            typeof item === "string" ? item.trim() : String(item).trim(),
          )
          .filter(Boolean);
      }
    } catch {
      // Fall through to comma-separated parsing.
    }
  }

  return trimmed
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}
