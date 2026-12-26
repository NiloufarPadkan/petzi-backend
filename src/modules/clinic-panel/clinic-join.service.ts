import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { DataSource, In, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { isUniqueViolation } from '../../common/utils/db-errors.js';
import { normalizePhoneNumber } from '../../common/validators/is-iranian-phone.validator.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { User } from '../users/entities/user.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { ClinicMemberType } from './clinic-panel.constants.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ClinicTeamService } from './clinic-team.service.js';
import { QueryJoinRequestsDto } from './dto/join.dto.js';
import {
  ClinicJoinRequest,
  JoinRequestOrigin,
  JoinRequestStatus,
} from './entities/clinic-join-request.entity.js';
import { ClinicMember } from './entities/clinic-member.entity.js';

const CODE_PREFIX = 'PETZI-';

/**
 * Team membership by invite code (vet asks, clinic manager approves) or by
 * invitation (clinic asks, vet accepts). Shared by the clinic and vet panels.
 */
@Injectable()
export class ClinicJoinService {
  constructor(
    @InjectRepository(ClinicJoinRequest)
    private readonly requestsRepository: Repository<ClinicJoinRequest>,
    @InjectRepository(ClinicMember)
    private readonly membersRepository: Repository<ClinicMember>,
    @InjectRepository(Clinic)
    private readonly clinicsRepository: Repository<Clinic>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly teamService: ClinicTeamService,
    private readonly dataSource: DataSource,
  ) {}

  // ---- clinic side ----

  async getInviteCode(clinicId: string) {
    const clinic = await this.getClinic(clinicId);
    if (clinic.inviteCode) return { code: clinic.inviteCode };
    return this.regenerateInviteCode(clinicId);
  }

  async regenerateInviteCode(clinicId: string) {
    await this.getClinic(clinicId);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `${CODE_PREFIX}${randomInt(1000, 10000)}`;
      try {
        await this.clinicsRepository.update(clinicId, { inviteCode: code });
        return { code };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new ConflictException('ساخت کد دعوت ناموفق بود؛ دوباره تلاش کنید');
  }

  async listForClinic(ctx: ClinicContext, query: QueryJoinRequestsDto) {
    const requests = await this.requestsRepository.find({
      where: {
        clinicId: ctx.clinicId,
        ...(query.status ? { status: query.status } : {}),
      },
      relations: { vet: true },
      order: { createdAt: 'DESC' },
    });
    const profiles = await this.profilesFor(requests.map((r) => r.vetId));
    return requests.map((r) => ({
      id: r.id,
      origin: r.origin,
      status: r.status,
      message: r.message,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      vet: this.vetView(r.vet, profiles.get(r.vetId)),
    }));
  }

  /** The clinic invites a registered vet; the vet accepts in their app. */
  async inviteVet(ctx: ClinicContext, phoneNumber: string, message?: string) {
    const user = await this.usersRepository.findOne({
      where: { phoneNumber: normalizePhoneNumber(phoneNumber) },
    });
    if (!user || user.role !== UserRole.VET) {
      throw new NotFoundException('دامپزشکی با این شماره موبایل یافت نشد');
    }
    await this.assertNotMember(user.id, ctx.clinicId);
    await this.assertNoPending(ctx.clinicId, user.id);
    const request = await this.requestsRepository.save(
      this.requestsRepository.create({
        clinicId: ctx.clinicId,
        vetId: user.id,
        origin: JoinRequestOrigin.CLINIC,
        message: message ?? null,
      }),
    );
    return { id: request.id, status: request.status };
  }

  async approve(ctx: ClinicContext, requestId: string) {
    const request = await this.getPending(requestId, {
      clinicId: ctx.clinicId,
      origin: JoinRequestOrigin.VET,
    });
    await this.join(request);
    return { id: request.id, status: JoinRequestStatus.APPROVED };
  }

  async decline(ctx: ClinicContext, requestId: string) {
    const request = await this.getPending(requestId, {
      clinicId: ctx.clinicId,
    });
    return this.finish(request, JoinRequestStatus.DECLINED);
  }

  // ---- vet side ----

  async teamsFor(vetId: string) {
    const [membership, requests] = await Promise.all([
      this.membersRepository.findOne({
        where: { userId: vetId },
        relations: { role: true },
      }),
      this.requestsRepository.find({
        where: { vetId },
        order: { createdAt: 'DESC' },
        take: 50,
      }),
    ]);
    const clinicIds = [
      ...new Set([
        ...(membership ? [membership.clinicId] : []),
        ...requests.map((r) => r.clinicId),
      ]),
    ];
    const clinics = clinicIds.length
      ? await this.clinicsRepository.find({ where: { userId: In(clinicIds) } })
      : [];
    const byId = new Map(clinics.map((c) => [c.userId, c]));
    const clinicView = (id: string) => this.clinicView(id, byId.get(id));
    return {
      clinics: membership
        ? [
            {
              memberId: membership.id,
              clinic: clinicView(membership.clinicId),
              roleName: membership.role?.name ?? null,
              jobTitle: membership.jobTitle,
              isActive: membership.isActive,
              joinedAt: membership.joinedAt,
            },
          ]
        : [],
      invitations: requests
        .filter(
          (r) =>
            r.status === JoinRequestStatus.PENDING &&
            r.origin === JoinRequestOrigin.CLINIC,
        )
        .map((r) => this.requestView(r, clinicView(r.clinicId))),
      requests: requests
        .filter((r) => r.origin === JoinRequestOrigin.VET)
        .map((r) => this.requestView(r, clinicView(r.clinicId))),
    };
  }

  async requestByCode(vetId: string, code: string, message?: string) {
    const normalized = code
      .trim()
      .toUpperCase()
      .replace(/^PETZI[-–—_ ]?/, CODE_PREFIX);
    const clinic = await this.clinicsRepository.findOne({
      where: { inviteCode: normalized },
    });
    if (!clinic) throw new NotFoundException('کد دعوت معتبر نیست');
    await this.assertNotMember(vetId, clinic.userId);
    await this.assertNoPending(clinic.userId, vetId);
    const request = await this.requestsRepository.save(
      this.requestsRepository.create({
        clinicId: clinic.userId,
        vetId,
        origin: JoinRequestOrigin.VET,
        message: message ?? null,
      }),
    );
    return this.requestView(request, this.clinicView(clinic.userId, clinic));
  }

  async acceptInvitation(vetId: string, requestId: string) {
    const request = await this.getPending(requestId, {
      vetId,
      origin: JoinRequestOrigin.CLINIC,
    });
    await this.join(request);
    return { id: request.id, status: JoinRequestStatus.APPROVED };
  }

  async declineInvitation(vetId: string, requestId: string) {
    const request = await this.getPending(requestId, {
      vetId,
      origin: JoinRequestOrigin.CLINIC,
    });
    return this.finish(request, JoinRequestStatus.DECLINED);
  }

  async cancelRequest(vetId: string, requestId: string) {
    const request = await this.getPending(requestId, {
      vetId,
      origin: JoinRequestOrigin.VET,
    });
    return this.finish(request, JoinRequestStatus.CANCELLED);
  }

  async leave(vetId: string, clinicId: string): Promise<void> {
    const member = await this.membersRepository.findOne({
      where: { userId: vetId, clinicId },
    });
    if (!member) throw new NotFoundException('شما عضو این کلینیک نیستید');
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(ClinicMember, { id: member.id });
      await manager.update(
        VetProfile,
        { userId: vetId, clinicId },
        { clinicId: null, clinicName: null },
      );
    });
  }

  // ---- helpers ----

  private async join(request: ClinicJoinRequest) {
    await this.assertNotMember(request.vetId, request.clinicId);
    const clinic = await this.getClinic(request.clinicId);
    const role = await this.teamService.defaultRoleForVet(request.clinicId);
    await this.dataSource.transaction(async (manager) => {
      await manager.save(
        manager.create(ClinicMember, {
          clinicId: request.clinicId,
          userId: request.vetId,
          roleId: role?.id ?? null,
          memberType: ClinicMemberType.VET,
        }),
      );
      await manager.update(
        VetProfile,
        { userId: request.vetId },
        { clinicId: clinic.userId, clinicName: clinic.name },
      );
      await manager.update(ClinicJoinRequest, request.id, {
        status: JoinRequestStatus.APPROVED,
        decidedAt: new Date(),
      });
      // A vet belongs to one clinic: close their other pending requests.
      await manager
        .createQueryBuilder()
        .update(ClinicJoinRequest)
        .set({ status: JoinRequestStatus.CANCELLED, decidedAt: new Date() })
        .where('"vetId" = :vetId AND status = :pending AND id != :id', {
          vetId: request.vetId,
          pending: JoinRequestStatus.PENDING,
          id: request.id,
        })
        .execute();
    });
  }

  private async finish(request: ClinicJoinRequest, status: JoinRequestStatus) {
    await this.requestsRepository.update(request.id, {
      status,
      decidedAt: new Date(),
    });
    return { id: request.id, status };
  }

  private async getPending(
    id: string,
    where: Partial<Pick<ClinicJoinRequest, 'clinicId' | 'vetId' | 'origin'>>,
  ) {
    const request = await this.requestsRepository.findOne({
      where: { id, ...where },
    });
    if (!request) throw new NotFoundException('درخواست یافت نشد');
    if (request.status !== JoinRequestStatus.PENDING) {
      throw new BadRequestException('این درخواست قبلاً بررسی شده است');
    }
    return request;
  }

  private async assertNotMember(vetId: string, clinicId: string) {
    const member = await this.membersRepository.findOne({
      where: { userId: vetId },
    });
    if (member?.clinicId === clinicId) {
      throw new ConflictException('این دامپزشک عضو همین کلینیک است');
    }
    if (member) throw new ConflictException('این دامپزشک عضو یک کلینیک است');
  }

  private async assertNoPending(clinicId: string, vetId: string) {
    const exists = await this.requestsRepository.exists({
      where: { clinicId, vetId, status: JoinRequestStatus.PENDING },
    });
    if (exists) {
      throw new ConflictException('درخواست در انتظار بررسی از قبل وجود دارد');
    }
  }

  private async getClinic(clinicId: string) {
    const clinic = await this.clinicsRepository.findOne({
      where: { userId: clinicId },
    });
    if (!clinic) throw new NotFoundException('کلینیک یافت نشد');
    return clinic;
  }

  private async profilesFor(vetIds: string[]) {
    if (!vetIds.length) return new Map<string, VetProfile>();
    const profiles = await this.dataSource
      .getRepository(VetProfile)
      .find({ where: { userId: In(vetIds) } });
    return new Map(profiles.map((p) => [p.userId, p]));
  }

  private vetView(user: User, profile?: VetProfile) {
    return {
      id: user.id,
      fullName: user.fullName,
      phoneNumber: user.phoneNumber,
      profilePictureUrl: user.profilePictureUrl,
      primarySpecialty: profile?.primarySpecialty ?? null,
      medicalCouncilNumber: profile?.medicalCouncilNumber ?? null,
    };
  }

  private clinicView(id: string, clinic?: Clinic) {
    return {
      id,
      name: clinic?.name ?? null,
      type: clinic?.type ?? null,
      city: clinic?.city ?? null,
      address: clinic?.address ?? null,
      phone: clinic?.phone ?? null,
      logoUrl: clinic?.logoUrl ?? null,
    };
  }

  private requestView(
    r: ClinicJoinRequest,
    clinic: ReturnType<ClinicJoinService['clinicView']>,
  ) {
    return {
      id: r.id,
      origin: r.origin,
      status: r.status,
      message: r.message,
      clinic,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
    };
  }
}
