import { EntityManager } from "@mikro-orm/mysql";
import { Client } from "../domain/entities/mysql/Client";
import { User } from "../domain/entities/mysql/User";
import { Status } from "../domain/enums/status";
import { AppError } from "./errors";

/**
 * Resolve the authenticated actor for audit FKs (`createdBy` / `updatedBy`).
 * Auth middleware supplies `users.id`. Client row is matched by `externalId`.
 * Platform admins may have no client row — returns undefined in that case.
 */
export async function resolveActorClient(
  em: EntityManager,
  userId?: number,
): Promise<Client | undefined> {
  if (userId === undefined) return undefined;
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new AppError("Invalid authenticated user ID", 401);
  }

  const fork = em.fork();
  const authUser = await fork.findOne(User, { id: userId });
  assertAuthUserUsable(authUser);

  return (
    (await fork.findOne(Client, {
      externalId: authUser.externalId,
      isDeleted: false,
      status: Status.ACTIVE,
    })) ?? undefined
  );
}

/**
 * Same as {@link resolveActorClient}, but auth identity is `users.externalId`.
 */
export async function resolveActorClientByExternalId(
  em: EntityManager,
  userExternalId?: string,
): Promise<Client | undefined> {
  if (userExternalId === undefined) return undefined;
  if (typeof userExternalId !== "string" || !userExternalId.trim()) {
    throw new AppError("Invalid authenticated user ID", 401);
  }

  const fork = em.fork();
  const authUser = await fork.findOne(User, {
    externalId: userExternalId.trim(),
  });
  assertAuthUserUsable(authUser);

  return (
    (await fork.findOne(Client, {
      externalId: authUser.externalId,
      isDeleted: false,
      status: Status.ACTIVE,
    })) ?? undefined
  );
}

function assertAuthUserUsable(
  authUser: User | null,
): asserts authUser is User {
  if (!authUser) {
    throw new AppError(
      "Authenticated user account not found. Please log in again.",
      401,
    );
  }
  if (authUser.isDeleted) {
    throw new AppError(
      "Authenticated user account has been deleted. Please log in again.",
      401,
    );
  }
  if (authUser.status !== Status.ACTIVE) {
    throw new AppError(
      "Authenticated user account is inactive. Please contact support.",
      401,
    );
  }
}
