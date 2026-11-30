import "reflect-metadata";
import { EntityManager } from "@mikro-orm/mysql";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import {
  CreateDriverDetailDto,
  UpdateDriverDetailDto,
} from "../domain/dto/DriverDetailDto";
import { AddVehicle } from "../domain/entities/mysql/AddVehicle";
import { Client } from "../domain/entities/mysql/Client";
import { DriverDetail } from "../domain/entities/mysql/DriverDetail";
import { Geofence } from "../domain/entities/mysql/Geofence";
import { License } from "../domain/entities/mysql/License";
import { User } from "../domain/entities/mysql/User";
import { Status } from "../domain/enums/status";
import { IDriverDetailRepository } from "../domain/repositories/mysql/IDriverDetailRepository";
import { DriverDetailService } from "../services/DriverDetailService";

jest.mock("../domain/entities/mysql/DriverDetail", () => {
  const createCollection = () => ({
    items: [] as unknown[],
    getItems() {
      return this.items;
    },
    set(items: unknown[]) {
      this.items = items;
    },
  });
  return {
    DriverDetail: class {
      licenseToDrive = createCollection();
      geofences = createCollection();
      createdAt = new Date();
      updatedAt = new Date();
    },
  };
});

const client = Object.assign(new Client(), {
  id: 1,
  externalId: "client-id",
  name: "Client",
  companyName: "Client Company",
});

const makeLicense = (externalId: string) =>
  Object.assign(new License(), {
    id: Number(externalId.replace("license-", "")),
    externalId,
    license: externalId,
  });

const makeGeofence = (externalId: string) =>
  Object.assign(new Geofence(), {
    id: Number(externalId.replace("geofence-", "")),
    externalId,
    name: externalId,
  });

const makeVehicle = (externalId: string, vehicleNumber = externalId) =>
  Object.assign(new AddVehicle(), {
    id: Number(externalId.replace("vehicle-", "")),
    externalId,
    vehicle: vehicleNumber,
    isDeleted: false,
  });

const makeDriverDetail = () => {
  const detail = Object.assign(new DriverDetail(), {
    id: 1,
    externalId: "driver-id",
    client,
    firstName: "Test",
    lastName: "Driver",
  });
  return detail;
};

function makeService() {
  const licenses = ["license-1", "license-2"].map(makeLicense);
  const geofences = ["geofence-1", "geofence-2"].map(makeGeofence);
  const vehicles = [
    makeVehicle("vehicle-1", "MH12AB1234"),
    makeVehicle("vehicle-2", "MH14CD5678"),
  ];
  const detail = makeDriverDetail();
  detail.licenseToDrive.set([licenses[0]]);
  detail.geofences.set([geofences[0]]);
  detail.vehicle = vehicles[0];

  const em = {
    fork: () => ({
      findOne: jest.fn(async (entity: unknown, where: Record<string, unknown>) => {
        if (entity === Client) return client;
        if (entity === AddVehicle) {
          return (
            vehicles.find(
              (vehicle) =>
                vehicle.externalId === where.externalId && !vehicle.isDeleted,
            ) ?? null
          );
        }
        return null;
      }),
      find: jest.fn(
        async (entity: unknown, where: { externalId: { $in: string[] } }) => {
          const available =
            entity === License
              ? licenses
              : entity === Geofence
                ? geofences
                : [];
          return available.filter((record) =>
            where.externalId.$in.includes(record.externalId),
          );
        },
      ),
    }),
  } as unknown as EntityManager;

  const repository = {
    getDriverDetails: jest.fn(async () => [detail]),
    getDriverDetailById: jest.fn(async () => detail),
    createDriverDetail: jest.fn(async (created: DriverDetail) => created),
    updateDriverDetail: jest.fn(async (updated: DriverDetail) => updated),
    deleteDriverDetail: jest.fn(async () => undefined),
  } as unknown as IDriverDetailRepository;

  return {
    service: new DriverDetailService(repository, em),
    repository,
    detail,
    vehicles,
  };
}

const relationCases = [
  {
    name: "one ID",
    licenseToDrive: ["license-1"],
    geofences: ["geofence-1"],
    expectedCount: 1,
  },
  {
    name: "multiple IDs",
    licenseToDrive: ["license-1", "license-2"],
    geofences: ["geofence-1", "geofence-2"],
    expectedCount: 2,
  },
  {
    name: "empty arrays",
    licenseToDrive: [],
    geofences: [],
    expectedCount: 0,
  },
  {
    name: "omitted fields",
    licenseToDrive: undefined,
    geofences: undefined,
    expectedCount: 0,
  },
];

describe("DriverDetail ManyToMany relation inputs", () => {
  test.each([
    "dateOfJoining",
    "dateOfLeaving",
    "dateOfBirth",
    "licenseIssueDate",
    "licenseExpiryDate",
    "lifeInsuranceExpiryDate",
    "mediclaimExpiryDate",
  ])(
    "%s rejects invalid calendar dates and remains optional",
    async (field) => {
      const omittedDate = plainToInstance(UpdateDriverDetailDto, {});
      expect(await validate(omittedDate)).toEqual([]);

      const invalidDate = plainToInstance(UpdateDriverDetailDto, {
        [field]: "2024-02-30",
      });
      expect(
        (await validate(invalidDate)).map(({ property }) => property),
      ).toContain(field);
    },
  );

  test.each([
    ["firstName", { lastName: "Driver" }],
    ["lastName", { firstName: "Test" }],
  ])("create requires %s", async (_field, names) => {
    const dto = plainToInstance(CreateDriverDetailDto, {
      client: "client-id",
      ...names,
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map(({ property }) => property)).toContain(_field);
  });

  test("create rejects empty first and last names", async () => {
    const dto = plainToInstance(CreateDriverDetailDto, {
      client: "client-id",
      firstName: " ",
      lastName: "",
    });

    const errors = await validate(dto);
    expect(errors.map(({ property }) => property)).toEqual(
      expect.arrayContaining(["firstName", "lastName"]),
    );
  });

  test("update allows omitted names and validates provided names", async () => {
    const omittedNames = plainToInstance(UpdateDriverDetailDto, {});
    expect(
      await validate(omittedNames, {
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    ).toEqual([]);

    const emptyName = plainToInstance(UpdateDriverDetailDto, {
      firstName: "",
    });
    expect(
      (await validate(emptyName)).map(({ property }) => property),
    ).toContain("firstName");
  });

  test("driver detail response includes vehicle from vehicle master", async () => {
    const { service, vehicles } = makeService();

    const [response] = await service.getDriverDetails();

    expect(response.vehicle).toEqual({
      id: vehicles[0].externalId,
      vehicle: vehicles[0].vehicle,
    });
  });

  test("driver detail response omits soft-deleted vehicle", async () => {
    const { service, detail, vehicles } = makeService();
    detail.vehicle = Object.assign(vehicles[0], { isDeleted: true });

    const [response] = await service.getDriverDetails();

    expect(response.vehicle).toBeNull();
  });

  test("create and update resolve vehicle by externalId", async () => {
    const { service, repository, vehicles } = makeService();

    const created = await service.createDriverDetail(
      plainToInstance(CreateDriverDetailDto, {
        client: "client-id",
        firstName: "Test",
        lastName: "Driver",
        vehicle: "vehicle-2",
      }),
    );
    expect(created.vehicle).toEqual({
      id: vehicles[1].externalId,
      vehicle: vehicles[1].vehicle,
    });
    expect(repository.createDriverDetail).toHaveBeenCalledWith(
      expect.objectContaining({ vehicle: vehicles[1] }),
    );

    const updated = await service.updateDriverDetail(
      "driver-id",
      plainToInstance(UpdateDriverDetailDto, { vehicle: "vehicle-1" }),
    );
    expect(updated.vehicle).toEqual({
      id: vehicles[0].externalId,
      vehicle: vehicles[0].vehicle,
    });
    expect(repository.updateDriverDetail).toHaveBeenCalledWith(
      expect.objectContaining({ vehicle: vehicles[0] }),
    );
  });

  test("update clears vehicle when null is sent", async () => {
    const { service, repository, detail } = makeService();

    const result = await service.updateDriverDetail(
      "driver-id",
      plainToInstance(UpdateDriverDetailDto, { vehicle: null }),
    );

    expect(detail.vehicle).toBeNull();
    expect(result.vehicle).toBeNull();
    expect(repository.updateDriverDetail).toHaveBeenCalledWith(
      expect.objectContaining({ vehicle: null }),
    );
  });

  test("create rejects unknown vehicle with HTTP 404", async () => {
    const { service } = makeService();

    await expect(
      service.createDriverDetail(
        plainToInstance(CreateDriverDetailDto, {
          client: "client-id",
          firstName: "Test",
          lastName: "Driver",
          vehicle: "unknown-vehicle",
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test("driver detail response omits soft-deleted licenses", async () => {
    const { service, detail } = makeService();
    const activeLicense = makeLicense("license-1");
    const deletedLicense = Object.assign(makeLicense("license-2"), {
      isDeleted: true,
    });
    detail.licenseToDrive.set([activeLicense, deletedLicense]);

    const [response] = await service.getDriverDetails();

    expect(response.licenseToDrive).toEqual([
      { id: activeLicense.externalId, license: activeLicense.license },
    ]);
  });

  test("driver detail responses omit soft-deleted geofences", async () => {
    const { service, detail } = makeService();
    const activeGeofence = makeGeofence("geofence-1");
    const deletedGeofence = Object.assign(makeGeofence("geofence-2"), {
      isDeleted: true,
    });
    detail.geofences.set([activeGeofence, deletedGeofence]);

    const [listResponse] = await service.getDriverDetails();
    const byIdResponse = await service.getDriverDetailById("driver-id");

    expect(listResponse.geofences).toEqual([
      { id: activeGeofence.externalId, name: activeGeofence.name },
    ]);
    expect(byIdResponse.geofences).toEqual([
      { id: activeGeofence.externalId, name: activeGeofence.name },
    ]);
  });

  test("create resolves audit actor via User.externalId, not User.id as Client.id", async () => {
    const actorClient = Object.assign(new Client(), {
      id: 99,
      externalId: "shared-external-id",
      name: "Actor",
      companyName: "Actor Co",
      isDeleted: false,
      status: Status.ACTIVE,
    });
    const user = Object.assign(new User(), {
      id: 7,
      externalId: "shared-external-id",
      isDeleted: false,
      status: Status.ACTIVE,
    });
    const findOne = jest.fn(async (entity: unknown, where: Record<string, unknown>) => {
      if (entity === Client && where.externalId === "client-id") return client;
      if (entity === User && where.externalId === "shared-external-id") return user;
      if (entity === Client && where.externalId === "shared-external-id") {
        return actorClient;
      }
      if (entity === User && where.id !== undefined) {
        throw new Error("must not look up actor by User.id");
      }
      if (entity === Client && where.id !== undefined) {
        throw new Error("must not treat User.id as Client.id");
      }
      return null;
    });
    const { service, repository } = makeService();
    (service as unknown as { em: EntityManager }).em = {
      fork: () => ({
        findOne,
        find: jest.fn(async () => []),
      }),
    } as unknown as EntityManager;

    await service.createDriverDetail(
      plainToInstance(CreateDriverDetailDto, {
        client: "client-id",
        firstName: "Test",
        lastName: "Driver",
      }),
      "shared-external-id",
    );

    expect(repository.createDriverDetail).toHaveBeenCalledWith(
      expect.objectContaining({ createdBy: actorClient }),
    );
    expect(findOne).toHaveBeenCalledWith(
      User,
      expect.objectContaining({ externalId: "shared-external-id" }),
    );
    expect(findOne).toHaveBeenCalledWith(
      Client,
      expect.objectContaining({ externalId: "shared-external-id" }),
    );
  });

  test.each(["create", "update", "delete"] as const)(
    "%s allows an authenticated User without a matching Client (e.g. admin)",
    async (operation) => {
      const user = Object.assign(new User(), {
        id: 7,
        externalId: "user-only-external-id",
        isDeleted: false,
        status: Status.ACTIVE,
      });
      const findOne = jest.fn(
        async (entity: unknown, where: Record<string, unknown>) => {
          if (entity === Client && where.externalId === "client-id") return client;
          if (entity === User && where.externalId === "user-only-external-id") {
            return user;
          }
          return null;
        },
      );
      const { service, repository } = makeService();
      (service as unknown as { em: EntityManager }).em = {
        fork: () => ({
          findOne,
          find: jest.fn(async () => []),
        }),
      } as unknown as EntityManager;

      if (operation === "create") {
        await service.createDriverDetail(
          plainToInstance(CreateDriverDetailDto, {
            client: "client-id",
            firstName: "Test",
            lastName: "Driver",
          }),
          "user-only-external-id",
        );
        expect(repository.createDriverDetail).toHaveBeenCalledWith(
          expect.objectContaining({ createdBy: undefined }),
        );
      } else if (operation === "update") {
        await service.updateDriverDetail(
          "driver-id",
          plainToInstance(UpdateDriverDetailDto, { firstName: "Updated" }),
          "user-only-external-id",
        );
        expect(repository.updateDriverDetail).toHaveBeenCalledWith(
          expect.objectContaining({ updatedBy: undefined }),
        );
      } else {
        await service.deleteDriverDetail("driver-id", "user-only-external-id");
        expect(repository.deleteDriverDetail).toHaveBeenCalledWith(
          "driver-id",
          undefined,
        );
      }
    },
  );

  test("update preserves explicit null for deviceId, phoneNumber, and date fields", async () => {
    const { service, detail } = makeService();
    detail.deviceId = "device-1";
    detail.phoneNumber = "9999999999";
    detail.dateOfJoining = "2024-01-15";
    detail.dateOfLeaving = "2024-06-15";
    detail.dateOfBirth = "1990-01-01";
    detail.licenseIssueDate = "2023-01-15";
    detail.licenseExpiryDate = "2025-01-15";
    detail.lifeInsuranceExpiryDate = "2025-06-15";
    detail.mediclaimExpiryDate = "2025-12-15";

    const dto = plainToInstance(UpdateDriverDetailDto, {
      deviceId: null,
      phoneNumber: null,
      dateOfJoining: null,
      dateOfLeaving: null,
      dateOfBirth: null,
      licenseIssueDate: null,
      licenseExpiryDate: null,
      lifeInsuranceExpiryDate: null,
      mediclaimExpiryDate: null,
    });
    expect(await validate(dto)).toEqual([]);

    const result = await service.updateDriverDetail("driver-id", dto);

    expect(detail.deviceId).toBeNull();
    expect(detail.phoneNumber).toBeNull();
    expect(detail.dateOfJoining).toBeNull();
    expect(detail.dateOfLeaving).toBeNull();
    expect(detail.dateOfBirth).toBeNull();
    expect(detail.licenseIssueDate).toBeNull();
    expect(detail.licenseExpiryDate).toBeNull();
    expect(detail.lifeInsuranceExpiryDate).toBeNull();
    expect(detail.mediclaimExpiryDate).toBeNull();
    expect(result.deviceId).toBeNull();
    expect(result.phoneNumber).toBeNull();
    expect(result.dateOfJoining).toBeNull();
    expect(result.dateOfLeaving).toBeNull();
    expect(result.dateOfBirth).toBeNull();
    expect(result.licenseIssueDate).toBeNull();
    expect(result.licenseExpiryDate).toBeNull();
    expect(result.lifeInsuranceExpiryDate).toBeNull();
    expect(result.mediclaimExpiryDate).toBeNull();
  });

  test("update leaves omitted deviceId and date fields unchanged", async () => {
    const { service, detail } = makeService();
    const joining = "2024-01-15";
    detail.deviceId = "device-1";
    detail.dateOfJoining = joining;

    await service.updateDriverDetail(
      "driver-id",
      plainToInstance(UpdateDriverDetailDto, { firstName: "Updated" }),
    );

    expect(detail.deviceId).toBe("device-1");
    expect(detail.dateOfJoining).toBe(joining);
  });

  test("update reuses only non-deleted geofences when geofences are omitted", async () => {
    const { service, repository, detail } = makeService();
    const activeGeofence = makeGeofence("geofence-1");
    const deletedGeofence = Object.assign(makeGeofence("geofence-2"), {
      isDeleted: true,
    });
    detail.geofences.set([activeGeofence, deletedGeofence]);

    const result = await service.updateDriverDetail(
      "driver-id",
      plainToInstance(UpdateDriverDetailDto, { firstName: "Updated" }),
    );

    expect(detail.geofences.getItems()).toEqual([activeGeofence]);
    expect(result.geofences).toEqual([
      { id: activeGeofence.externalId, name: activeGeofence.name },
    ]);
    expect(repository.updateDriverDetail).toHaveBeenCalledTimes(1);
  });

  test.each(relationCases)("create accepts $name", async (relations) => {
    const { service, repository } = makeService();
    const dto = plainToInstance(CreateDriverDetailDto, {
      client: "client-id",
      firstName: "Test",
      lastName: "Driver",
      ...(relations.licenseToDrive !== undefined && {
        licenseToDrive: relations.licenseToDrive,
      }),
      ...(relations.geofences !== undefined && {
        geofences: relations.geofences,
      }),
    });

    expect(
      await validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toEqual([]);
    const result = await service.createDriverDetail(dto);
    expect(result.licenseToDrive).toHaveLength(relations.expectedCount);
    expect(result.geofences).toHaveLength(relations.expectedCount);
    expect(repository.createDriverDetail).toHaveBeenCalledTimes(1);
  });

  test.each(relationCases)("update accepts $name", async (relations) => {
    const { service, repository, detail } = makeService();
    const payload = {
      ...(relations.licenseToDrive !== undefined && {
        licenseToDrive: relations.licenseToDrive,
      }),
      ...(relations.geofences !== undefined && {
        geofences: relations.geofences,
      }),
    };
    const dto = plainToInstance(UpdateDriverDetailDto, payload);

    expect(
      await validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).toEqual([]);
    const result = await service.updateDriverDetail("driver-id", dto);
    const expectedCount =
      relations.licenseToDrive === undefined ? 1 : relations.expectedCount;
    expect(result.licenseToDrive).toHaveLength(expectedCount);
    expect(result.geofences).toHaveLength(
      relations.geofences === undefined ? 1 : relations.expectedCount,
    );
    expect(repository.updateDriverDetail).toHaveBeenCalledTimes(1);
    expect(detail.licenseToDrive.getItems()).toHaveLength(expectedCount);
  });

  test.each([
    ["licenseToDrive", ["unknown-license"]],
    ["geofences", ["unknown-geofence"]],
  ] as const)(
    "create rejects an unknown %s ID with HTTP 400",
    async (field, ids) => {
      const { service } = makeService();
      const payload = {
        client: "client-id",
        firstName: "Test",
        lastName: "Driver",
        [field]: ids,
      };
      const dto = plainToInstance(CreateDriverDetailDto, payload);

      await expect(service.createDriverDetail(dto)).rejects.toMatchObject({
        statusCode: 400,
      });
    },
  );

  test.each([
    ["licenseToDrive", ["unknown-license"]],
    ["geofences", ["unknown-geofence"]],
  ] as const)(
    "update rejects an unknown %s ID with HTTP 400",
    async (field, ids) => {
      const { service } = makeService();
      const dto = plainToInstance(UpdateDriverDetailDto, { [field]: ids });

      await expect(
        service.updateDriverDetail("driver-id", dto),
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    },
  );

  test("validation requires each relation field to be an array of strings", async () => {
    const dto = plainToInstance(UpdateDriverDetailDto, {
      licenseToDrive: "license-1",
      geofences: [1],
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map(({ property }) => property)).toEqual(
      expect.arrayContaining(["licenseToDrive", "geofences"]),
    );
  });
});
