import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import { PaymentStatus } from '../../common/enums/admin-panel.enums.js';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { isUniqueViolation } from '../../common/utils/db-errors.js';
import { normalizePhoneNumber } from '../../common/validators/is-iranian-phone.validator.js';
import { ClinicServiceItem } from '../clinics/entities/clinic-service-item.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  User,
} from '../users/entities/user.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetReview } from '../vets/entities/vet-review.entity.js';
import {
  ALL_CLINIC_PERMISSIONS,
  ClinicMemberType,
  ClinicPermission,
  DEFAULT_ROLES,
  PERMISSION_GROUPS,
} from './clinic-panel.constants.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import {
  AddExistingMemberDto,
  CreateRoleDto,
  InviteMemberDto,
  UpdateMemberDto,
  UpdateRoleDto,
} from './dto/team.dto.js';
import { ClinicMember } from './entities/clinic-member.entity.js';
import { ClinicRole } from './entities/clinic-role.entity.js';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ClinicTeamService {
  constructor(
    @InjectRepository(ClinicMember)
    private readonly membersRepository: Repository<ClinicMember>,
    @InjectRepository(ClinicRole)
    private readonly rolesRepository: Repository<ClinicRole>,
    @InjectRepository(Clinic)
    private readonly clinicsRepository: Repository<Clinic>,
    @InjectRepository(ClinicServiceItem)
    private readonly servicesRepository: Repository<ClinicServiceItem>,
    @InjectRepository(VetProfile)
    private readonly vetsRepository: Repository<VetProfile>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  // ---- members ----

  async listMembers(ctx: ClinicContext) {
    const [clinic, members] = await Promise.all([
      this.getClinic(ctx.clinicId),
      this.membersRepository.find({
        where: { clinicId: ctx.clinicId },
        relations: { user: true, role: true },
        order: { joinedAt: 'ASC' },
      }),
    ]);
    const manager = await this.usersRepository.findOneByOrFail({
      id: ctx.clinicId,
    });
    const specialties = await this.specialtiesOf(members);
    return {
      total: members.length + 1,
      items: [
        {
          id: null,
          isManager: true,
          user: this.personView(manager),
          memberType: 'manager',
          jobTitle: 'مدیر کلینیک',
          role: null,
          isActive: true,
          status: 'active',
          joinedAt: clinic.createdAt,
          workingHours: [],
          primarySpecialty: null,
          email: manager.email ?? null,
        },
        ...members.map((member) =>
          this.toListItem(member, specialties.get(member.userId)),
        ),
      ],
    };
  }

  async getMember(ctx: ClinicContext, memberId: string) {
    const member = await this.getMemberOrThrow(ctx.clinicId, memberId);
    const userId = member.userId;
    const since = new Date(Date.now() - 30 * DAY_MS);
    const canSeePatients = ctx.permissions.has(ClinicPermission.PATIENTS_VIEW);

    const [
      vetProfile,
      services,
      rating,
      performance,
      lastReservations,
      reviews,
    ] = await Promise.all([
      this.vetsRepository.findOne({ where: { userId } }),
      member.serviceIds.length
        ? this.servicesRepository.find({
            where: { id: In(member.serviceIds), clinicId: ctx.clinicId },
          })
        : [],
      this.getRating(userId),
      this.getPerformance(ctx.clinicId, userId, since),
      this.dataSource.getRepository(Reservation).find({
        where: { clinicId: ctx.clinicId, vetId: userId },
        relations: { pet: canSeePatients ? { owner: true } : true },
        order: { scheduledAt: 'DESC' },
        take: 20,
      }),
      this.dataSource.getRepository(VetReview).find({
        where: { vetId: userId, status: ApprovalStatus.APPROVED },
        relations: { author: true },
        order: { createdAt: 'DESC' },
        take: 5,
      }),
    ]);

    const seen = new Set<string>();
    const recentPatients: (Pick<Pet, 'id' | 'type' | 'breed' | 'photoUrl'> & {
      name: string | null;
      lastVisitAt: Date;
      owner: Pick<
        User,
        'fullName' | 'phoneNumber' | 'profilePictureUrl'
      > | null;
    })[] = [];
    for (const reservation of lastReservations) {
      if (!reservation.pet || seen.has(reservation.pet.id)) continue;
      seen.add(reservation.pet.id);
      const owner = canSeePatients ? reservation.pet.owner : null;
      recentPatients.push({
        id: reservation.pet.id,
        name: reservation.pet.name,
        type: reservation.pet.type,
        breed: reservation.pet.breed,
        photoUrl: reservation.pet.photoUrl,
        owner: owner
          ? {
              fullName: owner.fullName,
              phoneNumber: owner.phoneNumber,
              profilePictureUrl: owner.profilePictureUrl,
            }
          : null,
        lastVisitAt: reservation.scheduledAt,
      });
      if (recentPatients.length === 5) break;
    }

    return {
      ...this.toListItem(member, vetProfile?.primarySpecialty),
      medicalCouncilNumber: vetProfile?.medicalCouncilNumber ?? null,
      permissions: member.role?.permissions ?? [],
      services: services.map((service) => ({
        id: service.id,
        name: service.name,
        basePrice: service.basePrice,
      })),
      rating,
      performanceLast30Days: performance,
      recentPatients,
      reviews: reviews.map((review) => ({
        id: review.id,
        rating: review.rating,
        comment: review.comment,
        author: review.author?.fullName ?? null,
        createdAt: review.createdAt,
      })),
    };
  }

  /** A registered vet, so a clinic can check a phone number before adding. */
  async lookupVet(rawPhoneNumber: string) {
    const phoneNumber = normalizePhoneNumber(rawPhoneNumber);
    const user = await this.usersRepository.findOne({ where: { phoneNumber } });
    if (!user || user.role !== UserRole.VET) {
      throw new NotFoundException('دامپزشکی با این شماره موبایل یافت نشد');
    }
    const [vetProfile, alreadyMember] = await Promise.all([
      this.vetsRepository.findOne({ where: { userId: user.id } }),
      this.membersRepository.exists({ where: { userId: user.id } }),
    ]);
    return {
      id: user.id,
      fullName: user.fullName,
      profilePictureUrl: user.profilePictureUrl,
      primarySpecialty: vetProfile?.primarySpecialty ?? null,
      alreadyMember,
    };
  }

  async invite(ctx: ClinicContext, dto: InviteMemberDto) {
    const clinic = await this.getClinic(ctx.clinicId);
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const email = dto.email?.toLowerCase();
    const role = dto.roleId
      ? await this.getRoleOrThrow(ctx.clinicId, dto.roleId)
      : await this.defaultRoleFor(ctx.clinicId, dto.memberType);
    if (role) this.assertCanGrant(ctx, role.permissions);

    const isVet = dto.memberType === ClinicMemberType.VET;
    if (isVet && !dto.medicalCouncilNumber) {
      throw new BadRequestException('کد نظام دامپزشکی الزامی است');
    }
    await this.assertUnique(phoneNumber, email);

    try {
      const memberId = await this.dataSource.transaction(async (manager) => {
        const user = await manager.save(
          manager.create(User, {
            role: isVet ? UserRole.VET : UserRole.CLINIC_STAFF,
            fullName: dto.fullName,
            phoneNumber,
            email,
            notificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
          }),
        );
        if (isVet) {
          await manager.save(
            manager.create(VetProfile, {
              userId: user.id,
              medicalCouncilNumber: dto.medicalCouncilNumber,
              city: clinic.city,
              primarySpecialty: dto.primarySpecialty ?? 'عمومی',
              clinicId: clinic.userId,
              clinicName: clinic.name,
            }),
          );
        }
        const member = await manager.save(
          manager.create(ClinicMember, {
            clinicId: ctx.clinicId,
            userId: user.id,
            roleId: role?.id ?? null,
            memberType: dto.memberType,
            jobTitle: dto.jobTitle ?? null,
          }),
        );
        return member.id;
      });
      return await this.getMember(ctx, memberId);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'شماره موبایل، ایمیل یا کد نظام قبلاً ثبت شده است',
        );
      }
      throw error;
    }
  }

  async addExisting(ctx: ClinicContext, dto: AddExistingMemberDto) {
    const clinic = await this.getClinic(ctx.clinicId);
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const user = await this.usersRepository.findOne({ where: { phoneNumber } });
    if (!user || user.role !== UserRole.VET) {
      throw new NotFoundException('دامپزشکی با این شماره موبایل یافت نشد');
    }
    if (await this.membersRepository.exists({ where: { userId: user.id } })) {
      throw new ConflictException('این دامپزشک عضو یک کلینیک است');
    }
    const role = dto.roleId
      ? await this.getRoleOrThrow(ctx.clinicId, dto.roleId)
      : await this.defaultRoleFor(ctx.clinicId, ClinicMemberType.VET);
    if (role) this.assertCanGrant(ctx, role.permissions);

    const member = await this.dataSource.transaction(async (manager) => {
      await manager.update(
        VetProfile,
        { userId: user.id },
        { clinicId: clinic.userId, clinicName: clinic.name },
      );
      return manager.save(
        manager.create(ClinicMember, {
          clinicId: ctx.clinicId,
          userId: user.id,
          roleId: role?.id ?? null,
          memberType: ClinicMemberType.VET,
          jobTitle: dto.jobTitle ?? null,
        }),
      );
    });
    return this.getMember(ctx, member.id);
  }

  async updateMember(
    ctx: ClinicContext,
    memberId: string,
    dto: UpdateMemberDto,
  ) {
    const member = await this.getMemberOrThrow(ctx.clinicId, memberId);

    if (dto.roleId !== undefined) {
      if (dto.roleId === null) {
        member.roleId = null;
      } else {
        const role = await this.getRoleOrThrow(ctx.clinicId, dto.roleId);
        this.assertCanGrant(ctx, role.permissions);
        member.roleId = role.id;
      }
    }
    if (dto.jobTitle !== undefined) member.jobTitle = dto.jobTitle;
    if (dto.isActive !== undefined) member.isActive = dto.isActive;
    if (dto.workingHours !== undefined) {
      for (const day of dto.workingHours) {
        if (!day.isClosed) {
          for (const shift of day.shifts) {
            if (shift.start >= shift.end) {
              throw new BadRequestException(
                'ساعت شروع باید قبل از ساعت پایان باشد',
              );
            }
          }
        }
      }
      member.workingHours = dto.workingHours;
    }
    if (dto.serviceIds !== undefined) {
      const count = dto.serviceIds.length
        ? await this.servicesRepository.count({
            where: { id: In(dto.serviceIds), clinicId: ctx.clinicId },
          })
        : 0;
      if (count !== dto.serviceIds.length) {
        throw new BadRequestException(
          'برخی از خدمات انتخاب‌شده متعلق به این کلینیک نیستند',
        );
      }
      member.serviceIds = dto.serviceIds;
    }

    // Write only the editable columns, not the loaded relations.
    await this.membersRepository.update(member.id, {
      roleId: member.roleId,
      jobTitle: member.jobTitle,
      isActive: member.isActive,
      workingHours: member.workingHours,
      serviceIds: member.serviceIds,
    });
    return this.getMember(ctx, memberId);
  }

  async removeMember(ctx: ClinicContext, memberId: string): Promise<void> {
    const member = await this.getMemberOrThrow(ctx.clinicId, memberId);
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(ClinicMember, { id: member.id });
      await manager.update(
        VetProfile,
        { userId: member.userId, clinicId: ctx.clinicId },
        { clinicId: null, clinicName: null },
      );
    });
  }

  // ---- roles ----

  permissionCatalog() {
    return { groups: PERMISSION_GROUPS };
  }

  /** Creates the starter roles once, the first time a clinic needs them. */
  async ensureDefaultRoles(clinicId: string): Promise<ClinicRole[]> {
    const existing = await this.rolesRepository.find({ where: { clinicId } });
    if (existing.length > 0) return existing;
    await this.rolesRepository
      .createQueryBuilder()
      .insert()
      .values(
        DEFAULT_ROLES.map((role) => ({
          clinicId,
          name: role.name,
          color: role.color,
          description: role.description,
          permissions: role.permissions,
        })),
      )
      .orIgnore()
      .execute();
    return this.rolesRepository.find({ where: { clinicId } });
  }

  /** The starter role that fits a member type, if the clinic still has it. */
  private async defaultRoleFor(
    clinicId: string,
    memberType: ClinicMemberType,
  ): Promise<ClinicRole | null> {
    const roles = await this.ensureDefaultRoles(clinicId);
    const preset = DEFAULT_ROLES.find((role) =>
      role.memberTypes.includes(memberType),
    );
    return roles.find((role) => role.name === preset?.name) ?? null;
  }

  /** The starter role given to a vet who joins by code or invitation. */
  defaultRoleForVet(clinicId: string): Promise<ClinicRole | null> {
    return this.defaultRoleFor(clinicId, ClinicMemberType.VET);
  }

  async listRoles(ctx: ClinicContext) {
    await this.ensureDefaultRoles(ctx.clinicId);
    const roles = await this.rolesRepository.find({
      where: { clinicId: ctx.clinicId },
      order: { createdAt: 'ASC' },
    });
    const counts = await this.membersRepository
      .createQueryBuilder('m')
      .select('m.roleId', 'roleId')
      .addSelect('COUNT(*)', 'count')
      .where('m.clinicId = :clinicId AND m.roleId IS NOT NULL', {
        clinicId: ctx.clinicId,
      })
      .groupBy('m.roleId')
      .getRawMany<{ roleId: string; count: string }>();
    const byRole = new Map(
      counts.map((row) => [row.roleId, Number(row.count)]),
    );
    return roles.map((role) => ({
      ...this.toRoleView(role),
      memberCount: byRole.get(role.id) ?? 0,
    }));
  }

  async getRole(ctx: ClinicContext, roleId: string) {
    const role = await this.getRoleOrThrow(ctx.clinicId, roleId);
    const members = await this.membersRepository.find({
      where: { clinicId: ctx.clinicId, roleId },
      relations: { user: true, role: true },
    });
    const candidates = await this.membersRepository.find({
      where: { clinicId: ctx.clinicId },
      relations: { user: true },
    });
    const specialties = await this.specialtiesOf(members);
    return {
      ...this.toRoleView(role),
      members: members.map((member) =>
        this.toListItem(member, specialties.get(member.userId)),
      ),
      otherMembers: candidates
        .filter((member) => member.roleId !== roleId)
        .map((member) => ({
          id: member.id,
          user: this.personView(member.user),
          memberType: member.memberType,
        })),
    };
  }

  async createRole(ctx: ClinicContext, dto: CreateRoleDto) {
    this.assertCanGrant(ctx, dto.permissions);
    try {
      const role = await this.rolesRepository.save(
        this.rolesRepository.create({
          clinicId: ctx.clinicId,
          name: dto.name,
          color: dto.color ?? null,
          description: dto.description || null,
          permissions: dto.permissions,
        }),
      );
      return this.toRoleView(role);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('نقشی با این نام وجود دارد');
      }
      throw error;
    }
  }

  async updateRole(ctx: ClinicContext, roleId: string, dto: UpdateRoleDto) {
    const role = await this.getRoleOrThrow(ctx.clinicId, roleId);
    if (dto.permissions) {
      this.assertCanGrant(ctx, dto.permissions);
      // Non-managers must not strip a role they themselves hold... or
      // downgrade others' access beyond what they could grant.
      this.assertCanGrant(ctx, role.permissions);
      role.permissions = dto.permissions;
    }
    if (dto.name !== undefined) role.name = dto.name;
    if (dto.color !== undefined) role.color = dto.color;
    if (dto.description !== undefined) {
      role.description = dto.description || null;
    }
    try {
      return this.toRoleView(await this.rolesRepository.save(role));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('نقشی با این نام وجود دارد');
      }
      throw error;
    }
  }

  /** Members of a deleted role are left without a role (no permissions). */
  async deleteRole(ctx: ClinicContext, roleId: string): Promise<void> {
    const role = await this.getRoleOrThrow(ctx.clinicId, roleId);
    this.assertCanGrant(ctx, role.permissions);
    await this.rolesRepository.remove(role);
  }

  async assignRoleMember(ctx: ClinicContext, roleId: string, memberId: string) {
    const role = await this.getRoleOrThrow(ctx.clinicId, roleId);
    this.assertCanGrant(ctx, role.permissions);
    const member = await this.getMemberOrThrow(ctx.clinicId, memberId);
    await this.membersRepository.update(member.id, { roleId });
    return this.getRole(ctx, roleId);
  }

  async unassignRoleMember(
    ctx: ClinicContext,
    roleId: string,
    memberId: string,
  ) {
    const role = await this.getRoleOrThrow(ctx.clinicId, roleId);
    this.assertCanGrant(ctx, role.permissions);
    const member = await this.getMemberOrThrow(ctx.clinicId, memberId);
    if (member.roleId === roleId) {
      await this.membersRepository.update(member.id, { roleId: null });
    }
    return this.getRole(ctx, roleId);
  }

  // ---- helpers ----

  /** Staff can only hand out permissions they hold themselves. */
  private assertCanGrant(ctx: ClinicContext, permissions: readonly string[]) {
    if (ctx.isManager) return;
    const known = new Set<string>(ALL_CLINIC_PERMISSIONS);
    for (const permission of permissions) {
      if (!known.has(permission) || !ctx.permissions.has(permission)) {
        throw new ForbiddenException(
          'نمی‌توانید دسترسی‌ای را بدهید که خودتان ندارید',
        );
      }
    }
  }

  private async getClinic(clinicId: string): Promise<Clinic> {
    const clinic = await this.clinicsRepository.findOne({
      where: { userId: clinicId },
    });
    if (!clinic) throw new NotFoundException('کلینیک یافت نشد');
    return clinic;
  }

  private async getMemberOrThrow(clinicId: string, memberId: string) {
    const member = await this.membersRepository.findOne({
      where: { id: memberId, clinicId },
      relations: { user: true, role: true },
    });
    if (!member) throw new NotFoundException('عضو یافت نشد');
    return member;
  }

  private async getRoleOrThrow(clinicId: string, roleId: string) {
    const role = await this.rolesRepository.findOne({
      where: { id: roleId, clinicId },
    });
    if (!role) throw new NotFoundException('نقش یافت نشد');
    return role;
  }

  private async assertUnique(phoneNumber: string, email?: string) {
    if (
      await this.usersRepository.exists({
        where: { phoneNumber },
        withDeleted: true,
      })
    ) {
      throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
    }
    if (
      email &&
      (await this.usersRepository.exists({
        where: { email },
        withDeleted: true,
      }))
    ) {
      throw new ConflictException('این ایمیل قبلاً ثبت شده است');
    }
  }

  private async getPerformance(clinicId: string, vetId: string, since: Date) {
    const completed = await this.dataSource
      .getRepository(Reservation)
      .createQueryBuilder('r')
      .where('r.clinicId = :clinicId AND r.vetId = :vetId', { clinicId, vetId })
      .andWhere('r.status = :status', { status: ReservationStatus.COMPLETED })
      .andWhere('r.scheduledAt >= :since', { since })
      .getCount();
    const revenue = await this.dataSource
      .getRepository(Payment)
      .createQueryBuilder('p')
      .innerJoin('p.reservation', 'r')
      .select('COALESCE(SUM(p.finalAmount - p.refundedAmount), 0)', 'sum')
      .where('r.clinicId = :clinicId AND r.vetId = :vetId', { clinicId, vetId })
      .andWhere('p.status IN (:...statuses)', {
        statuses: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED],
      })
      .andWhere('p.paidAt >= :since', { since })
      .getRawOne<{ sum: string }>();
    const activity = await this.dataSource
      .getRepository(Reservation)
      .createQueryBuilder('r')
      .select('COUNT(*)', 'total')
      .addSelect('COUNT(*) FILTER (WHERE r.status = :cancelled)', 'cancelled')
      .addSelect(
        'COUNT(DISTINCT r.petId) FILTER (WHERE r.status != :cancelled)',
        'patients',
      )
      .where('r.clinicId = :clinicId AND r.vetId = :vetId', { clinicId, vetId })
      .andWhere('r.scheduledAt >= :since AND r.scheduledAt <= :now', {
        since,
        now: new Date(),
      })
      .setParameter('cancelled', ReservationStatus.CANCELLED)
      .getRawOne<{ total: string; cancelled: string; patients: string }>();
    return {
      completedReservations: completed,
      revenue: Number(revenue?.sum ?? 0),
      totalReservations: Number(activity?.total ?? 0),
      cancelledReservations: Number(activity?.cancelled ?? 0),
      activePatients: Number(activity?.patients ?? 0),
    };
  }

  /** Approved reviews of the vet: average, count and count per star. */
  private async getRating(vetId: string) {
    const rows = await this.dataSource
      .getRepository(VetReview)
      .createQueryBuilder('v')
      .select('v.rating', 'rating')
      .addSelect('COUNT(*)', 'count')
      .where('v.vetId = :vetId AND v.status = :status', {
        vetId,
        status: ApprovalStatus.APPROVED,
      })
      .groupBy('v.rating')
      .getRawMany<{ rating: number; count: string }>();
    const distribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let count = 0;
    let sum = 0;
    for (const row of rows) {
      distribution[String(row.rating) as keyof typeof distribution] = Number(
        row.count,
      );
      count += Number(row.count);
      sum += Number(row.rating) * Number(row.count);
    }
    return {
      average: count ? Math.round((sum / count) * 10) / 10 : 0,
      count,
      distribution,
    };
  }

  /** Primary specialty by user id, in one query for a whole member list. */
  private async specialtiesOf(members: ClinicMember[]) {
    const profiles = members.length
      ? await this.vetsRepository.find({
          where: { userId: In(members.map((member) => member.userId)) },
          select: { userId: true, primarySpecialty: true },
        })
      : [];
    return new Map(
      profiles.map((profile) => [profile.userId, profile.primarySpecialty]),
    );
  }

  private personView(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      phoneNumber: user.phoneNumber,
      profilePictureUrl: user.profilePictureUrl,
    };
  }

  private toListItem(member: ClinicMember, primarySpecialty?: string) {
    return {
      id: member.id,
      isManager: false,
      user: this.personView(member.user),
      memberType: member.memberType,
      jobTitle: member.jobTitle,
      role: member.role ? this.toRoleView(member.role) : null,
      isActive: member.isActive,
      // Invited accounts show as pending until the person signs in once.
      status: !member.isActive
        ? 'inactive'
        : member.user.lastLoginAt
          ? 'active'
          : 'invited',
      joinedAt: member.joinedAt,
      workingHours: member.workingHours,
      primarySpecialty: primarySpecialty ?? null,
      email: member.user.email ?? null,
    };
  }

  private toRoleView(role: ClinicRole) {
    return {
      id: role.id,
      name: role.name,
      color: role.color,
      description: role.description,
      permissions: role.permissions,
    };
  }
}
