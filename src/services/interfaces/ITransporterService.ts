import { CreateTransporterDto, updateTransporterDto } from "../../domain/dto/TransporterDto";
import { Transporter } from "../../domain/entities/mysql/Transporter";
import { InactiveTime } from "../../domain/enums/InactiveTime";
import { Status } from "../../domain/enums/status";

export interface TransporterResponse {
    id: string;
    client: {
        id: string;
        name: string | null;
        companyName: string;
    } | null;
    language: {
        id: string;
        languageName: string;
    } | null;
    timezone: {
        id: string;
        timeZone: string;
    } | null;
    inactiveTime: InactiveTime | null;
    userName: string;
    subscriptionStartDate: string | null;
    subscriptionDueDate: string | null;
    subscriptionExtendDate: string | null;
    subscriptionExpiryCount: string | null;
    maximumRadiusForNearestPOI: string | null;
    minimumDistanceForAddress: string | null;
    dataRestriction: string | null;
    companyName: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    status: Status | null;
    reason: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface ITransporterService {

    getTransporter(clientExternalId?: string): Promise<TransporterResponse[]>;

    getTransporterById(externalId: string): Promise<TransporterResponse>;

    createTransporter(
        payload: CreateTransporterDto,
        actorUserId: number
    ): Promise<Transporter>;

    updateTransporter(
        externalId: string,
        payload: updateTransporterDto,
    ): Promise<Transporter>;

    deleteTransporter(
        externalId: string,
    ): Promise<void>;
}