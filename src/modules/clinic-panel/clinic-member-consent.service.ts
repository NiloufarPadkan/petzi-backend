import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ClinicVerificationStatus } from '../../common/enums/clinic-enums.js';
import { OneTimeTokenPurpose } from '../../common/enums/one-time-token-purpose.enum.js';
import { OtpPurpose } from '../../common/enums/otp-purpose.enum.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { isUniqueViolation } from '../../common/utils/db-errors.js';
import { normalizePhoneNumber } from '../../common/validators/is-iranian-phone.validator.js';
import { OneTimeTokenService } from '../auth/one-time-token.service.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { OtpService } from '../otp/otp.service.js';
import { SmsService } from '../sms/sms.service.js';
import { User } from '../users/entities/user.entity.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { ClinicMemberType } from './clinic-panel.constants.js';
import type { ClinicContext } from './clinic-panel.guard.js';
import { ClinicTeamService } from './clinic-team.service.js';
import {
  AddExistingMemberDto,
  ConsentCodeDto,
  LookupMemberDto,
} from './dto/team.dto.js';
import {
  ClinicJoinRequest,
  JoinRequestStatus,
} from './entities/clinic-join-request.entity.js';
import { ClinicMember } from './entities/clinic-member.entity.js';

/** How long after the code the manager has to finish the form. */
export const CONSENT_TOKEN_TTL_SECONDS = 15 * 60;

/** Accounts a person can bring into a clinic. Staff roles stay as they are. */
const ELIGIBLE_ROLES: readonly UserRole[] = [
  UserRole.USER,
  UserRole.VET,
  UserRole.CLINIC_STAFF,
];

const NOT_FOUND = 'کاربری با این شماره موبایل یافت نشد';
const EXPIRED = 'تأیید کاربر منقضی شده است؛ کد جدید بفرستید';

/**
 * Adding a registered person to a team. They agree first, by reading the code
 * in their SMS to the manager; nothing about them is told before that.
 */
@Injectable()
export class ClinicMemberConsentService {
  private readonly logger = new Logger(ClinicMemberConsentService.name);

  constructor(
    @InjectRepository(Clinic)
    private readonly clinicsRepository: Repository<Clinic>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(ClinicMember)
    private readonly membersRepository: Repository<ClinicMember>,
    @InjectRepository(VetProfile)
    private readonly vetsRepository: Repository<VetProfile>,
    private readonly otpService: OtpService,
    private readonly smsService: SmsService,
    private readonly tokenService: OneTimeTokenService,
    private readonly teamService: ClinicTeamService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Answers every number alike. A code is stored for any number, so the resend
   * cooldown is the same too, but only an account that can join is sent it.
   */
  async sendCode(ctx: ClinicContext, dto: ConsentCodeDto) {
    const clinic = await this.getApprovedClinic(ctx.clinicId);
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const code = await this.createCode(phoneNumber, ctx.clinicId);
    const user = await this.usersRepository.findOne({ where: { phoneNumber } });
    if (user && this.isEligible(user)) {
      // Not awaited: the answer must not take longer for a registered number.
      void this.deliver(
        phoneNumber,
        `کلینیک «${clinic.name}» می‌خواهد شما را به تیم خود اضافه کند. اگر موافقید، این کد را به مدیر کلینیک بگویید: ${code}`,
      );
    }
    const isDev = this.configService.get<string>('nodeEnv') === 'development';
    return {
      message:
        'اگر این شماره در پتزی ثبت‌نام کرده باشد، کد تأیید برای آن پیامک می‌شود',
      expiresIn: this.configService.get<number>('otp.expiresInSeconds'),
      ...(isDev ? { code } : {}),
    };
  }

  /** Spends the code and shows who agreed, with a token to add them. */
  async lookup(ctx: ClinicContext, dto: LookupMemberDto) {
    await this.getApprovedClinic(ctx.clinicId);
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const verified = await this.otpService.verifyOtp(
      phoneNumber,
      dto.code,
      OtpPurpose.MEMBER_CONSENT,
      ctx.clinicId,
    );
    if (!verified) {
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی شده است');
    }
    const user = await this.usersRepository.findOne({ where: { phoneNumber } });
    if (!user || !this.isEligible(user)) {
      throw new NotFoundException(NOT_FOUND);
    }
    const [member, vetProfile] = await Promise.all([
      this.membersRepository.findOne({ where: { userId: user.id } }),
      user.role === UserRole.VET
        ? this.vetsRepository.findOne({ where: { userId: user.id } })
        : null,
    ]);
    const membership = !member
      ? null
      : member.clinicId === ctx.clinicId
        ? ('this_clinic' as const)
        : ('other_clinic' as const);
    const token = membership
      ? null
      : await this.tokenService.issue({
          purpose: OneTimeTokenPurpose.MEMBER_CONSENT,
          expiresInSeconds: CONSENT_TOKEN_TTL_SECONDS,
          userId: user.id,
          phoneNumber,
          clinicId: ctx.clinicId,
        });
    return {
      fullName: user.fullName,
      email: user.email ?? null,
      profilePictureUrl: user.profilePictureUrl,
      accountType:
        user.role === UserRole.VET ? ('vet' as const) : ('member' as const),
      primarySpecialty: vetProfile?.primarySpecialty ?? null,
      membership,
      token: token?.jti ?? null,
    };
  }

  /** Adds the person the token names. Their account keeps its role. */
  async addExisting(ctx: ClinicContext, dto: AddExistingMemberDto) {
    const clinic = await this.getApprovedClinic(ctx.clinicId);
    const token = await this.tokenService.peek(
      dto.token,
      OneTimeTokenPurpose.MEMBER_CONSENT,
    );
    if (!token?.userId || token.clinicId !== ctx.clinicId) {
      throw new BadRequestException(EXPIRED);
    }
    const userId = token.userId;
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user || !this.isEligible(user)) {
      throw new NotFoundException(NOT_FOUND);
    }
    const member = await this.membersRepository.findOne({ where: { userId } });
    if (member) {
      throw new ConflictException(
        member.clinicId === ctx.clinicId
          ? 'این کاربر از قبل عضو تیم شماست'
          : 'این کاربر عضو کلینیک دیگری است',
      );
    }
    const isVet = user.role === UserRole.VET;
    if (isVet !== (dto.memberType === ClinicMemberType.VET)) {
      throw new BadRequestException(
        isVet
          ? 'این کاربر حساب دامپزشک دارد و فقط با نوع «دامپزشک» اضافه می‌شود'
          : 'نوع «دامپزشک» فقط برای حساب دامپزشک است',
      );
    }
    const role = await this.teamService.roleToGrant(
      ctx,
      dto.memberType,
      dto.roleId,
    );
    if (
      !(await this.tokenService.consume(
        dto.token,
        OneTimeTokenPurpose.MEMBER_CONSENT,
      ))
    ) {
      throw new BadRequestException(EXPIRED);
    }

    let memberId: string;
    try {
      memberId = await this.dataSource.transaction(async (manager) => {
        const created = await manager.save(
          manager.create(ClinicMember, {
            clinicId: ctx.clinicId,
            userId,
            roleId: role?.id ?? null,
            memberType: dto.memberType,
            jobTitle: dto.jobTitle ?? null,
          }),
        );
        if (isVet) {
          await manager.update(
            VetProfile,
            { userId },
            { clinicId: clinic.userId, clinicName: clinic.name },
          );
        }
        // One clinic per person, so whatever they had asked or been asked ends.
        await manager.update(
          ClinicJoinRequest,
          { vetId: userId, status: JoinRequestStatus.PENDING },
          { status: JoinRequestStatus.CANCELLED, decidedAt: new Date() },
        );
        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('این کاربر عضو یک کلینیک است');
      }
      throw error;
    }
    return this.teamService.getMember(ctx, memberId);
  }

  private isEligible(user: User): boolean {
    return ELIGIBLE_ROLES.includes(user.role) && !user.isSuspended;
  }

  private async getApprovedClinic(clinicId: string): Promise<Clinic> {
    const clinic = await this.clinicsRepository.findOne({
      where: { userId: clinicId },
    });
    if (!clinic) throw new NotFoundException('کلینیک یافت نشد');
    if (clinic.verificationStatus !== ClinicVerificationStatus.APPROVED) {
      throw new ForbiddenException(
        'پس از تأیید کلینیک توسط پتزی می‌توانید کاربران ثبت‌نام‌شده را اضافه کنید',
      );
    }
    return clinic;
  }

  private async createCode(phoneNumber: string, clinicId: string) {
    try {
      return await this.otpService.createOtp(
        phoneNumber,
        OtpPurpose.MEMBER_CONSENT,
        clinicId,
      );
    } catch (error) {
      const [kind, seconds] =
        error instanceof Error ? error.message.split(':') : [];
      if (kind !== 'RESEND_COOLDOWN') throw error;
      throw new BadRequestException(
        `لطفاً ${seconds} ثانیه دیگر برای ارسال مجدد کد صبر کنید`,
      );
    }
  }

  private async deliver(phoneNumber: string, message: string): Promise<void> {
    try {
      await this.smsService.sendText(phoneNumber, message);
    } catch (error) {
      this.logger.error('Member consent SMS was not sent', error);
      await this.otpService
        .invalidateActiveOtps(phoneNumber, OtpPurpose.MEMBER_CONSENT)
        .catch((reason) => this.logger.error(reason));
    }
  }
}
