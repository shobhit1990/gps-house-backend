import { EntityManager } from "@mikro-orm/mysql";
import { injectable } from "tsyringe";
import { FormError } from "../../../../domain/dto/FormError";
import { AddGroup } from "../../../../domain/entities/mysql/AddGroup";
import { Client } from "../../../../domain/entities/mysql/Client";
import { Language } from "../../../../domain/entities/mysql/Language";
import { Owner } from "../../../../domain/entities/mysql/Owner";
import { Role } from "../../../../domain/entities/mysql/Role";
import { TimeZone } from "../../../../domain/entities/mysql/TimeZone";
import { User } from "../../../../domain/entities/mysql/User";
import { Status } from "../../../../domain/enums/status";
import { UserType } from "../../../../domain/enums/UserType";
import { IUserRepository } from "../../../../domain/repositories/mysql/IUserRepository";
import { ensureUserMenuPermissionsFromRole } from "../../../../utils/defaultMenuPermissions";
import { AppError } from "../../../../utils/errors";

@injectable()
export class UserRepository implements IUserRepository {
  constructor(private readonly em: EntityManager) {}

  async getUsers(): Promise<User[]> {
    return this.em.fork().find(
      User,
      { isDeleted: false, userType: { roleCode: UserType.USER } },
      {
        populate: [
          "group",
          "timezone",
          "owner",
          "language",
          "client",
          "userType",
        ],
      },
    );
  }

  async getUserById(externalId: string): Promise<User | null> {
    return this.em.fork().findOne(
      User,
      { externalId, isDeleted: false },
      {
        populate: [
          "group",
          "timezone",
          "owner",
          "language",
          "client",
          "userType",
        ],
      },
    );
  }

  async getUserByUsername(
    userName: string,
    excludeExternalId?: string,
  ): Promise<User | null> {
    return this.findByUniqueField("userName", userName, excludeExternalId);
  }

  async getUserByEmail(
    email: string,
    excludeExternalId?: string,
  ): Promise<User | null> {
    return this.findByUniqueField("email", email, excludeExternalId);
  }

  async getUserByPhone(
    phone: string,
    excludeExternalId?: string,
  ): Promise<User | null> {
    return this.findByUniqueField("phone", phone, excludeExternalId);
  }

  async getUserByImeiNumber(
    imeiNumber: string,
    excludeExternalId?: string,
  ): Promise<User | null> {
    return this.findByUniqueField("imeiNumber", imeiNumber, excludeExternalId);
  }

  async getUserForLogin(
    userName?: string,
    email?: string,
    phone?: string,
  ): Promise<User | null> {
    return this.em.fork().findOne(
      User,
      {
        ...(userName ? { userName } : email ? { email } : { phone }),
        isDeleted: false,
      },
      {
        populate: [
          "owner",
          "language",
          "timezone",
          "client",
          "group",
          "userType",
        ],
      },
    );
  }

  async getUserForRefreshToken(tokenHash: string): Promise<User | null> {
    return this.em.fork().findOne(
      User,
      {
        refreshTokenHash: tokenHash,
        refreshTokenExpiresAt: { $gt: new Date() },
        isDeleted: false,
        status: Status.ACTIVE,
      },
      {
        populate: [
          "owner",
          "language",
          "timezone",
          "client",
          "group",
          "userType",
        ],
      },
    );
  }

  async updatePasswordHash(
    externalId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.em
      .fork()
      .nativeUpdate(
        User,
        { externalId, isDeleted: false },
        { password: passwordHash, updatedAt: new Date() },
      );
  }

  async updateRefreshToken(
    externalId: string,
    tokenHash: string | null,
    expiresAt: Date | null,
    expectedTokenHash?: string,
  ): Promise<number> {
    return this.em.fork().nativeUpdate(
      User,
      {
        externalId,
        isDeleted: false,
        ...(expectedTokenHash !== undefined
          ? { refreshTokenHash: expectedTokenHash }
          : {}),
      },
      {
        refreshTokenHash: tokenHash,
        refreshTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      },
    );
  }

  async createUser(user: User): Promise<User> {
    const em = this.em.fork();
    if (user.group) {
      user.group = em.getReference(AddGroup, user.group.id);
    }
    if (user.timezone) {
      user.timezone = em.getReference(TimeZone, user.timezone.id);
    }
    if (user.owner) {
      user.owner = em.getReference(Owner, user.owner.id);
    }
    if (user.language) {
      user.language = em.getReference(Language, user.language.id);
    }
    if (user.client) {
      user.client = em.getReference(User, user.client.id);
    }
    if (user.createdBy) {
      user.createdBy = em.getReference(Client, user.createdBy.id);
    }
    if (user.userType) {
      user.userType = em.getReference(Role, user.userType.id);
    }
    em.persist(user);

    try {
      await em.flush();
    } catch (error: unknown) {
      this.throwDuplicateError(error);
    }

    await ensureUserMenuPermissionsFromRole(em, user);

    await em.populate(user, [
      "group",
      "timezone",
      "owner",
      "language",
      "client",
      "userType",
    ]);
    return user;
  }

  async updateUser(user: User, revokeRefreshToken = false): Promise<User> {
    const em = this.em.fork();
    const existing = await em.findOne(
      User,
      { externalId: user.externalId, isDeleted: false },
      { populate: ["group", "timezone", "userType"] },
    );

    if (!existing) {
      throw new AppError("Requested user not found", 404);
    }

    em.assign(existing, {
      userName: user.userName,
      password: user.password,
      ...(user.group
        ? { group: em.getReference(AddGroup, user.group.id) }
        : {}),
      ...(user.timezone
        ? { timezone: em.getReference(TimeZone, user.timezone.id) }
        : {}),
      ...(user.userType
        ? { userType: em.getReference(Role, user.userType.id) }
        : {}),
      companyName: user.companyName,
      contactPersonName: user.contactPersonName,
      email: user.email,
      phone: user.phone,
      companyAddress: user.companyAddress,
      dataRestrictionDays: user.dataRestrictionDays,
      isSchoolUser: user.isSchoolUser,
      imeiNumber: user.imeiNumber,
      sessionVersion: user.sessionVersion,
      ...(revokeRefreshToken
        ? { refreshTokenHash: null, refreshTokenExpiresAt: null }
        : {}),
      status: user.status,
      reason: user.reason,
      ...(user.updatedBy
        ? { updatedBy: em.getReference(Client, user.updatedBy.id) }
        : {}),
      updatedAt: new Date(),
    });

    try {
      await em.flush();
    } catch (error: unknown) {
      this.throwDuplicateError(error);
    }

    await em.populate(existing, ["group", "timezone", "userType"]);
    return existing;
  }

  async deleteUser(externalId: string, deletedBy?: number): Promise<void> {
    const em = this.em.fork();
    const user = await em.findOne(User, { externalId, isDeleted: false });
    if (!user) {
      throw new AppError("Requested user not found", 404);
    }

    user.isDeleted = true;
    user.deletedAt = new Date();
    user.updatedAt = new Date();
    if (deletedBy !== undefined) {
      user.deletedBy = em.getReference(Client, deletedBy);
    }
    await em.flush();
  }

  private async findByUniqueField(
    field: "userName" | "email" | "phone" | "imeiNumber",
    value: string,
    excludeExternalId?: string,
  ): Promise<User | null> {
    const criteria = {
      [field]: value,
      isDeleted: false,
      ...(excludeExternalId ? { externalId: { $ne: excludeExternalId } } : {}),
    };
    return this.em.fork().findOne(User, criteria);
  }

  private throwDuplicateError(error: unknown): never {
    const current = error as {
      code?: string;
      errno?: number;
      message?: string;
      sqlMessage?: string;
    };
    const text = [current.sqlMessage, current.message]
      .filter(Boolean)
      .join(" ");

    if (
      current.code === "ER_DUP_ENTRY" ||
      current.errno === 1062 ||
      /duplicate entry/i.test(text)
    ) {
      const fieldError = new FormError();
      if (/user_name_unique|userName/i.test(text)) {
        fieldError.field = "userName";
        fieldError.message = "Username already exists";
      } else if (/email_unique|email/i.test(text)) {
        fieldError.field = "email";
        fieldError.message = "Email already exists";
      } else if (/phone_unique|phone/i.test(text)) {
        fieldError.field = "phone";
        fieldError.message = "Phone already exists";
      } else {
        fieldError.field = "general";
        fieldError.message = "Duplicate value already exists";
      }

      throw new AppError(
        "Validation failed. Please check the errors and try again.",
        400,
        null,
        [fieldError],
      );
    }

    throw error;
  }
}
