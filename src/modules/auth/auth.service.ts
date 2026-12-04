import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { createHash, randomInt } from 'node:crypto';
import { QueryFailedError } from 'typeorm';
import { OtpPurpose } from '../../common/enums/otp-purpose.enum.js';
import { OneTimeTokenPurpose } from '../../common/enums/one-time-token-purpose.enum.js';
import {
  isNormalizedIranianMobile,
  normalizePhoneNumber,
} from '../../common/validators/is-iranian-phone.validator.js';
import { IsStrongPasswordConstraint } from '../../common/validators/is-strong-password.validator.js';
import { OtpService } from '../otp/otp.service.js';
import { removeUploadUrls } from '../../common/utils/upload-cleanup.js';
import { SmsService } from '../sms/sms.service.js';
import { UsersService } from '../users/users.service.js';
import { User } from '../users/entities/user.entity.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';
import { AdminLoginDto } from './dto/admin-login.dto.js';
import {
  AdminForgotPasswordDto,
  AdminForgotPasswordVerifyDto,
  AdminResetPasswordDto,
} from './dto/admin-password-reset.dto.js';
import { VerifyOtpDto } from './dto/phone-otp.dto.js';
import { TwoFactorLoginDto } from './dto/two-factor.dto.js';
import { JwtPayload } from './interfaces/auth.interface.js';
import { OneTimeTokenService } from './one-time-token.service.js';

interface RegistrationTokenPayload {
  sub: string;
  jti: string;
  purpose: 'register';
  type: 'registration';
}

const TWO_FACTOR_TOKEN_TTL_SECONDS = 300;
const TWO_FACTOR_MAX_ATTEMPTS = 5;
const RECOVERY_CODE_COUNT = 10;
// No 0/O/1/I so a code read aloud or copied by hand is not misread.
const RECOVERY_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const hashRecoveryCode = (code: string): string =>
  createHash('sha256')
    .update(code.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .digest('hex');

@Injectable()
export class AuthService {
  private readonly passwordValidator = new IsStrongPasswordConstraint();

  constructor(
    private readonly usersService: UsersService,
    private readonly otpService: OtpService,
    private readonly smsService: SmsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly oneTimeTokenService: OneTimeTokenService,
  ) {}

  async sendRegisterOtp(phoneNumber: string) {
    const normalized = normalizePhoneNumber(phoneNumber);

    const existing = await this.usersService.findByPhone(normalized);
    if (existing) {
      return this.buildOtpSentResponse();
    }

    const code = await this.sendOtpWithCooldown(
      normalized,
      OtpPurpose.REGISTER,
    );
    return this.buildOtpSentResponse(code);
  }

  async verifyRegisterOtp(phoneNumber: string, code: string) {
    const normalized = normalizePhoneNumber(phoneNumber);

    const existing = await this.usersService.findByPhone(normalized);
    if (existing) {
      throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
    }

    const valid = await this.otpService.verifyOtp(
      normalized,
      code,
      OtpPurpose.REGISTER,
    );
    if (!valid) {
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی شده است');
    }

    const expiresIn = this.configService.get<number>(
      'otp.registrationTokenExpiresInSeconds',
    )!;
    const { jti } = await this.oneTimeTokenService.issue({
      purpose: OneTimeTokenPurpose.REGISTER,
      expiresInSeconds: expiresIn,
      phoneNumber: normalized,
    });

    const registrationToken = this.jwtService.sign(
      {
        sub: normalized,
        jti,
        purpose: 'register',
        type: 'registration',
      } satisfies RegistrationTokenPayload,
      { expiresIn },
    );

    return {
      message: 'شماره موبایل تأیید شد',
      registrationToken,
      expiresIn,
    };
  }

  async register(dto: RegisterDto, profilePictureUrl?: string) {
    const normalized = normalizePhoneNumber(dto.phoneNumber);
    const normalizedEmail = dto.email.trim().toLowerCase();

    if (!this.passwordValidator.validate(dto.password)) {
      throw new BadRequestException(this.passwordValidator.defaultMessage());
    }

    if (new Date(`${dto.dateOfBirth}T00:00:00.000Z`) > new Date()) {
      throw new BadRequestException('تاریخ تولد نمی‌تواند در آینده باشد');
    }

    const existingPhone = await this.usersService.findByPhone(normalized);
    if (existingPhone) {
      throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
    }

    const existingEmail = await this.usersService.findByEmail(normalizedEmail);
    if (existingEmail) {
      throw new ConflictException('این ایمیل قبلاً ثبت شده است');
    }

    await this.consumeRegistrationToken(dto.registrationToken, normalized);

    const hashed = await bcrypt.hash(dto.password, 12);

    let user: User;
    try {
      user = await this.usersService.create({
        phoneNumber: normalized,
        fullName: dto.fullName,
        email: normalizedEmail,
        dateOfBirth: dto.dateOfBirth,
        password: hashed,
        profilePictureUrl,
        isPhoneVerified: true,
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('شماره موبایل یا ایمیل قبلاً ثبت شده است');
      }
      throw error;
    }

    return this.buildAuthResponse(user, 'ثبت‌نام با موفقیت انجام شد');
  }

  async sendLoginOtp(phoneNumber: string) {
    const normalized = normalizePhoneNumber(phoneNumber);

    const user = await this.usersService.findByPhone(normalized);
    if (!user) {
      return this.buildOtpSentResponse();
    }

    const code = await this.sendOtpWithCooldown(normalized, OtpPurpose.LOGIN);
    return this.buildOtpSentResponse(code);
  }

  async verifyLoginOtp(phoneNumber: string, code: string) {
    const normalized = normalizePhoneNumber(phoneNumber);

    const user = await this.usersService.findByPhone(normalized);
    if (!user) {
      throw new NotFoundException('کاربری با این شماره موبایل یافت نشد');
    }

    const valid = await this.otpService.verifyOtp(
      normalized,
      code,
      OtpPurpose.LOGIN,
    );

    if (!valid) {
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی شده است');
    }

    if (user.twoFactorEnabled) return this.startTwoFactor(user);
    return this.buildAuthResponse(user, 'ورود با موفقیت انجام شد');
  }

  async adminLogin(dto: AdminLoginDto) {
    const user = await this.usersService.findByUsernameWithPassword(
      dto.username,
    );

    if (
      !user ||
      user.role !== UserRole.ADMIN ||
      !user.password ||
      !(await bcrypt.compare(dto.password, user.password))
    ) {
      throw new UnauthorizedException('نام کاربری یا رمز عبور نادرست است');
    }

    return this.buildAuthResponse(user, 'ورود با موفقیت انجام شد');
  }

  // ---- admin forgot-password (OTP to the admin's mobile) ----

  private async findAdminByIdentifier(
    identifier: string,
  ): Promise<User | null> {
    const value = identifier.trim();
    let user: User | null = null;
    if (value.includes('@')) {
      user = await this.usersService.findByEmail(value.toLowerCase());
    } else if (/^(\+98|0098|98|0)?9\d{9}$/.test(value.replace(/\s/g, ''))) {
      user = await this.usersService.findByPhone(normalizePhoneNumber(value));
    } else {
      user = await this.usersService.findByUsernameWithPassword(value);
    }
    return user && user.role === UserRole.ADMIN && !user.isSuspended
      ? user
      : null;
  }

  async sendAdminPasswordResetOtp(dto: AdminForgotPasswordDto) {
    const admin = await this.findAdminByIdentifier(dto.identifier);
    // Same response whether or not the account exists.
    if (!admin) return this.buildOtpSentResponse();
    const code = await this.sendOtpWithCooldown(
      admin.phoneNumber,
      OtpPurpose.ADMIN_PASSWORD_RESET,
    );
    return this.buildOtpSentResponse(code);
  }

  async verifyAdminPasswordResetOtp(dto: AdminForgotPasswordVerifyDto) {
    const admin = await this.findAdminByIdentifier(dto.identifier);
    const valid =
      !!admin &&
      (await this.otpService.verifyOtp(
        admin.phoneNumber,
        dto.code,
        OtpPurpose.ADMIN_PASSWORD_RESET,
      ));
    if (!admin || !valid) {
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی شده است');
    }
    const expiresIn = this.configService.get<number>(
      'otp.registrationTokenExpiresInSeconds',
    )!;
    const { jti } = await this.oneTimeTokenService.issue({
      purpose: OneTimeTokenPurpose.ADMIN_PASSWORD_RESET,
      expiresInSeconds: expiresIn,
      phoneNumber: admin.phoneNumber,
      userId: admin.id,
    });
    return { message: 'کد تأیید شد', resetToken: jti, expiresIn };
  }

  async resetAdminPassword(dto: AdminResetPasswordDto) {
    const token = await this.oneTimeTokenService.consume(
      dto.resetToken,
      OneTimeTokenPurpose.ADMIN_PASSWORD_RESET,
    );
    const admin = token?.userId
      ? await this.usersService.findById(token.userId)
      : null;
    if (!admin || admin.role !== UserRole.ADMIN) {
      throw new BadRequestException('لینک بازیابی نامعتبر یا منقضی شده است');
    }
    await this.usersService.update(admin.id, {
      password: await bcrypt.hash(dto.newPassword, 12),
      tokenVersion: admin.tokenVersion + 1,
    });
    return { message: 'رمز عبور با موفقیت تغییر کرد' };
  }

  async handleGoogleLogin(googleUser: {
    googleId: string;
    email?: string;
    emailVerified?: boolean;
    fullName?: string;
    profilePictureUrl?: string;
  }) {
    const normalizedEmail = googleUser.email?.trim().toLowerCase();
    let user = await this.usersService.findByGoogleId(googleUser.googleId);

    if (!user && !googleUser.emailVerified) {
      throw new BadRequestException('ایمیل حساب گوگل تأیید نشده است');
    }

    if (!user && normalizedEmail) {
      const existingEmailUser =
        await this.usersService.findByEmail(normalizedEmail);
      if (existingEmailUser) {
        user = await this.usersService.update(existingEmailUser.id, {
          googleId: googleUser.googleId,
          ...(googleUser.profilePictureUrl &&
          !existingEmailUser.profilePictureUrl
            ? { profilePictureUrl: googleUser.profilePictureUrl }
            : {}),
        });
      }
    }

    if (!user) {
      user = await this.usersService.create({
        googleId: googleUser.googleId,
        email: normalizedEmail,
        fullName: googleUser.fullName,
        profilePictureUrl: googleUser.profilePictureUrl,
        phoneNumber: `google_${googleUser.googleId}`,
        isEmailVerified: true,
      });
    }

    const expiresIn = this.configService.get<number>(
      'otp.googleExchangeExpiresInSeconds',
    )!;
    const { jti } = await this.oneTimeTokenService.issue({
      purpose: OneTimeTokenPurpose.GOOGLE_EXCHANGE,
      expiresInSeconds: expiresIn,
      userId: user.id,
    });

    return { exchangeCode: jti, expiresIn };
  }

  async exchangeGoogleCode(code: string) {
    const token = await this.oneTimeTokenService.consume(
      code,
      OneTimeTokenPurpose.GOOGLE_EXCHANGE,
    );
    if (!token?.userId) {
      throw new BadRequestException('کد تبادل گوگل نامعتبر یا منقضی شده است');
    }

    const user = await this.usersService.findById(token.userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    if (user.twoFactorEnabled) return this.startTwoFactor(user);
    return this.buildAuthResponse(user, 'ورود با گوگل موفقیت‌آمیز بود');
  }

  async logout(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    await this.usersService.update(userId, {
      tokenVersion: user.tokenVersion + 1,
    });
    return { message: 'با موفقیت خارج شدید' };
  }

  buildFrontendRedirectUrl(params: Record<string, string>): string {
    const base =
      this.configService.get<string>('frontend.redirectUrl') ??
      'http://localhost:5173/auth/callback';
    const url = new URL(base);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (
      dto.fullName === undefined &&
      dto.email === undefined &&
      dto.dateOfBirth === undefined
    ) {
      throw new BadRequestException('حداقل یک فیلد باید ارسال شود');
    }

    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    const changes: Partial<User> = {};

    if (dto.fullName !== undefined) {
      changes.fullName = dto.fullName;
    }

    if (dto.dateOfBirth !== undefined) {
      if (new Date(`${dto.dateOfBirth}T00:00:00.000Z`) > new Date()) {
        throw new BadRequestException('تاریخ تولد نمی‌تواند در آینده باشد');
      }
      changes.dateOfBirth = dto.dateOfBirth;
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const existingEmail =
          await this.usersService.findByEmail(normalizedEmail);
        if (existingEmail) {
          throw new ConflictException('این ایمیل قبلاً ثبت شده است');
        }
        changes.email = normalizedEmail;
        changes.isEmailVerified = false;
      }
    }

    let updated = user;
    if (Object.keys(changes).length > 0) {
      try {
        updated = await this.usersService.update(userId, changes);
      } catch (error) {
        if (this.isUniqueConstraintError(error)) {
          throw new ConflictException('این ایمیل قبلاً ثبت شده است');
        }
        throw error;
      }
    }

    return this.sanitizeUser(updated);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    if (!user.password) {
      throw new BadRequestException(
        'این حساب رمز عبور ندارد؛ از ورود با گوگل استفاده کنید',
      );
    }

    const currentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.password,
    );
    if (!currentPasswordValid) {
      throw new UnauthorizedException('رمز عبور فعلی نادرست است');
    }

    const sameAsOld = await bcrypt.compare(dto.newPassword, user.password);
    if (sameAsOld) {
      throw new BadRequestException(
        'رمز عبور جدید نمی‌تواند با رمز عبور فعلی یکسان باشد',
      );
    }

    const hashed = await bcrypt.hash(dto.newPassword, 12);
    await this.usersService.update(userId, { password: hashed });

    return { message: 'رمز عبور با موفقیت تغییر کرد' };
  }

  // ---- two-step login ----

  /**
   * First factor passed (SMS code or Google) but two-step login is on: hand
   * out a short-lived token instead of an access token.
   */
  private async startTwoFactor(user: User) {
    if (user.isSuspended) {
      throw new ForbiddenException('حساب کاربری شما تعلیق شده است');
    }
    const { jti } = await this.oneTimeTokenService.issue({
      purpose: OneTimeTokenPurpose.TWO_FACTOR,
      expiresInSeconds: TWO_FACTOR_TOKEN_TTL_SECONDS,
      userId: user.id,
    });
    return {
      requiresTwoFactor: true as const,
      twoFactorToken: jti,
      expiresIn: TWO_FACTOR_TOKEN_TTL_SECONDS,
      message: 'رمز عبور یا یکی از کدهای بازیابی را وارد کنید',
    };
  }

  /** Second sign-in step: the password or one recovery code. */
  async completeTwoFactorLogin(dto: TwoFactorLoginDto) {
    if (!!dto.password === !!dto.recoveryCode) {
      throw new BadRequestException(
        'فقط یکی از رمز عبور یا کد بازیابی را ارسال کنید',
      );
    }
    const token = await this.oneTimeTokenService.peek(
      dto.twoFactorToken,
      OneTimeTokenPurpose.TWO_FACTOR,
    );
    const user = token?.userId
      ? await this.usersService.findForTwoFactor(token.userId)
      : null;
    if (!token || !user?.twoFactorEnabled) {
      throw new BadRequestException(
        'نشست ورود منقضی شده است؛ دوباره وارد شوید',
      );
    }

    const verified = dto.password
      ? !!user.password && (await bcrypt.compare(dto.password, user.password))
      : await this.usersService.consumeRecoveryCode(
          user.id,
          hashRecoveryCode(dto.recoveryCode!),
        );
    if (!verified) {
      const failures = await this.oneTimeTokenService.recordFailure(
        token.id,
        TWO_FACTOR_MAX_ATTEMPTS,
      );
      throw new UnauthorizedException(
        failures >= TWO_FACTOR_MAX_ATTEMPTS
          ? 'تلاش‌های ناموفق بیش از حد مجاز بود؛ دوباره وارد شوید'
          : 'رمز عبور یا کد بازیابی نادرست است',
      );
    }

    const consumed = await this.oneTimeTokenService.consume(
      dto.twoFactorToken,
      OneTimeTokenPurpose.TWO_FACTOR,
    );
    if (!consumed) {
      throw new BadRequestException(
        'نشست ورود منقضی شده است؛ دوباره وارد شوید',
      );
    }
    return this.buildAuthResponse(user, 'ورود با موفقیت انجام شد');
  }

  async getTwoFactorStatus(userId: string) {
    const user = await this.requireUserForTwoFactor(userId);
    return {
      enabled: user.twoFactorEnabled,
      hasPassword: !!user.password,
      recoveryCodesRemaining: user.twoFactorRecoveryCodes?.length ?? 0,
    };
  }

  /** Turns two-step login on; the recovery codes are shown only this once. */
  async enableTwoFactor(userId: string, password: string) {
    const user = await this.requireUserForTwoFactor(userId);
    if (user.twoFactorEnabled) {
      throw new ConflictException('ورود دومرحله‌ای قبلاً فعال شده است');
    }
    await this.assertPassword(user, password);

    const codes = this.generateRecoveryCodes();
    await this.usersService.update(userId, {
      twoFactorEnabled: true,
      twoFactorRecoveryCodes: codes.map(hashRecoveryCode),
    });
    return {
      enabled: true,
      recoveryCodes: codes,
      message:
        'ورود دومرحله‌ای فعال شد. کدهای بازیابی را در جای امنی نگه دارید؛ دوباره نمایش داده نمی‌شوند.',
    };
  }

  async disableTwoFactor(userId: string, password: string) {
    const user = await this.requireUserForTwoFactor(userId);
    if (!user.twoFactorEnabled) {
      throw new BadRequestException('ورود دومرحله‌ای فعال نیست');
    }
    await this.assertPassword(user, password);

    await this.usersService.update(userId, {
      twoFactorEnabled: false,
      twoFactorRecoveryCodes: null,
    });
    return { enabled: false, message: 'ورود دومرحله‌ای غیرفعال شد' };
  }

  /** Replaces all recovery codes with a fresh set (the old ones stop working). */
  async regenerateRecoveryCodes(userId: string, password: string) {
    const user = await this.requireUserForTwoFactor(userId);
    if (!user.twoFactorEnabled) {
      throw new BadRequestException('ورود دومرحله‌ای فعال نیست');
    }
    await this.assertPassword(user, password);

    const codes = this.generateRecoveryCodes();
    await this.usersService.update(userId, {
      twoFactorRecoveryCodes: codes.map(hashRecoveryCode),
    });
    return { recoveryCodes: codes };
  }

  private async requireUserForTwoFactor(userId: string): Promise<User> {
    const user = await this.usersService.findForTwoFactor(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    return user;
  }

  private async assertPassword(user: User, password: string): Promise<void> {
    if (!user.password) {
      throw new BadRequestException(
        'این حساب رمز عبور ندارد؛ برای ورود دومرحله‌ای ابتدا رمز عبور داشته باشید',
      );
    }
    if (!(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('رمز عبور نادرست است');
    }
  }

  /** Ten codes like `K7M2Q-9XWPD`. */
  private generateRecoveryCodes(): string[] {
    const part = () =>
      Array.from(
        { length: 5 },
        () => RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)],
      ).join('');
    return Array.from(
      { length: RECOVERY_CODE_COUNT },
      () => `${part()}-${part()}`,
    );
  }

  /** Stores a new profile picture URL and deletes the one it replaces. */
  async setProfilePicture(userId: string, profilePictureUrl: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    const previous = user.profilePictureUrl;
    await this.usersService.update(userId, { profilePictureUrl });
    // Only files under uploads/ are ever deleted; a Google avatar URL is left.
    if (previous) await removeUploadUrls([previous]);
    return this.getProfile(userId);
  }

  async removeProfilePicture(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    if (user.profilePictureUrl) {
      await this.usersService.clearProfilePicture(userId);
      await removeUploadUrls([user.profilePictureUrl]);
    }
    return this.getProfile(userId);
  }

  /** Step 1 of changing the mobile number: text a code to the NEW number. */
  async sendChangePhoneOtp(userId: string, phoneNumber: string) {
    const normalized = normalizePhoneNumber(phoneNumber);
    await this.assertPhoneChangeAllowed(userId, normalized);

    const code = await this.sendOtpWithCooldown(
      normalized,
      OtpPurpose.CHANGE_PHONE,
    );
    return this.buildOtpSentResponse(code);
  }

  /**
   * Step 2: the code proves the person holds the new number. Other sessions
   * are signed out (the token version is bumped) and a fresh token returned.
   */
  async changePhone(userId: string, dto: VerifyOtpDto) {
    const normalized = normalizePhoneNumber(dto.phoneNumber);
    const user = await this.assertPhoneChangeAllowed(userId, normalized);

    const valid = await this.otpService.verifyOtp(
      normalized,
      dto.code,
      OtpPurpose.CHANGE_PHONE,
    );
    if (!valid) {
      throw new BadRequestException('کد تأیید نامعتبر یا منقضی شده است');
    }

    try {
      await this.usersService.update(userId, {
        phoneNumber: normalized,
        isPhoneVerified: true,
        tokenVersion: user.tokenVersion + 1,
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
      }
      throw error;
    }

    // Tell the previous number (best effort) so a hijacked change is noticed.
    if (isNormalizedIranianMobile(user.phoneNumber)) {
      await this.smsService
        .sendText(
          user.phoneNumber,
          'شماره موبایل حساب شما در پتزی تغییر کرد. اگر این کار را شما انجام نداده‌اید با پشتیبانی تماس بگیرید.',
        )
        .catch(() => undefined);
    }

    const updated = await this.usersService.findById(userId);
    return this.buildAuthResponse(updated!, 'شماره موبایل با موفقیت تغییر کرد');
  }

  private async assertPhoneChangeAllowed(
    userId: string,
    normalizedPhone: string,
  ): Promise<User> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    if (user.phoneNumber === normalizedPhone) {
      throw new BadRequestException('این شماره همان شماره فعلی شماست');
    }
    if (await this.usersService.findByPhone(normalizedPhone)) {
      throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
    }
    return user;
  }

  async sendDeleteAccountOtp(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    if (!isNormalizedIranianMobile(user.phoneNumber)) {
      throw new BadRequestException(
        'ارسال کد حذف برای این حساب ممکن نیست؛ از تأیید گوگل استفاده کنید',
      );
    }

    const code = await this.sendOtpWithCooldown(
      user.phoneNumber,
      OtpPurpose.DELETE_ACCOUNT,
    );
    return this.buildOtpSentResponse(code);
  }

  async deleteAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    const steppedUp = await this.verifyDeleteStepUp(user, dto);
    if (!steppedUp) {
      throw new UnauthorizedException(
        'برای حذف حساب، رمز عبور، کد تأیید یا تأیید گوگل لازم است',
      );
    }

    await this.usersService.softDeleteAccount(user);

    return { message: 'حساب کاربری با موفقیت حذف شد' };
  }

  private async verifyDeleteStepUp(
    user: User,
    dto: DeleteAccountDto,
  ): Promise<boolean> {
    if (user.password) {
      if (dto.currentPassword) {
        return bcrypt.compare(dto.currentPassword, user.password);
      }
      if (dto.code && isNormalizedIranianMobile(user.phoneNumber)) {
        return this.otpService.verifyOtp(
          user.phoneNumber,
          dto.code,
          OtpPurpose.DELETE_ACCOUNT,
        );
      }
      return false;
    }

    // Google-only: require a fresh Google exchange code (not the access JWT alone).
    if (dto.googleExchangeCode) {
      const token = await this.oneTimeTokenService.consume(
        dto.googleExchangeCode,
        OneTimeTokenPurpose.GOOGLE_EXCHANGE,
      );
      return !!token?.userId && token.userId === user.id;
    }

    if (dto.code && isNormalizedIranianMobile(user.phoneNumber)) {
      return this.otpService.verifyOtp(
        user.phoneNumber,
        dto.code,
        OtpPurpose.DELETE_ACCOUNT,
      );
    }

    return false;
  }

  async consumeRegistrationToken(
    registrationToken: string,
    expectedPhone: string,
  ): Promise<void> {
    let payload: RegistrationTokenPayload;
    try {
      payload =
        this.jwtService.verify<RegistrationTokenPayload>(registrationToken);
    } catch {
      throw new BadRequestException('توکن ثبت‌نام نامعتبر یا منقضی شده است');
    }

    if (
      payload.type !== 'registration' ||
      payload.purpose !== 'register' ||
      payload.sub !== expectedPhone ||
      !payload.jti
    ) {
      throw new BadRequestException('توکن ثبت‌نام نامعتبر است');
    }

    const consumed = await this.oneTimeTokenService.consume(
      payload.jti,
      OneTimeTokenPurpose.REGISTER,
    );
    if (!consumed || consumed.phoneNumber !== expectedPhone) {
      throw new BadRequestException(
        'توکن ثبت‌نام نامعتبر یا قبلاً استفاده شده است',
      );
    }
  }

  private async sendOtpWithCooldown(
    phoneNumber: string,
    purpose: OtpPurpose,
  ): Promise<string> {
    try {
      const code = await this.otpService.createOtp(phoneNumber, purpose);
      try {
        await this.smsService.sendOtp(phoneNumber, code);
      } catch (smsError) {
        await this.otpService.invalidateActiveOtps(phoneNumber, purpose);
        throw smsError;
      }
      return code;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.startsWith('RESEND_COOLDOWN:')
      ) {
        const waitSeconds = error.message.split(':')[1];
        throw new BadRequestException(
          `لطفاً ${waitSeconds} ثانیه دیگر برای ارسال مجدد کد صبر کنید`,
        );
      }
      throw error;
    }
  }

  private signToken(payload: JwtPayload, expiresIn: string): string {
    return this.jwtService.sign(payload, {
      expiresIn: expiresIn as `${number}d` | `${number}m` | `${number}h`,
    });
  }

  async buildAuthResponse(user: User, message: string) {
    if (user.isSuspended) {
      throw new ForbiddenException('حساب کاربری شما تعلیق شده است');
    }
    await this.usersService.update(user.id, { lastLoginAt: new Date() });

    const accessToken = this.signToken(
      {
        sub: user.id,
        role: user.role,
        type: 'access',
        tokenVersion: user.tokenVersion,
      },
      this.configService.get<string>('jwt.expiresIn')!,
    );

    return {
      message,
      accessToken,
      user: this.sanitizeUser(user),
    };
  }

  private sanitizeUser(user: User) {
    const safeUser: Partial<User> = { ...user };
    delete safeUser.password;
    delete safeUser.twoFactorRecoveryCodes;
    return safeUser as Omit<User, 'password'>;
  }

  private buildOtpSentResponse(code?: string) {
    const isDev = this.configService.get<string>('nodeEnv') === 'development';

    return {
      message:
        isDev && code
          ? 'کد تأیید ارسال شد'
          : 'اگر شماره واجد شرایط باشد، کد تأیید ارسال می‌شود',
      expiresIn: this.configService.get<number>('otp.expiresInSeconds'),
      ...(isDev && code ? { code } : {}),
    };
  }

  private isUniqueConstraintError(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driverError = error.driverError as { code?: string };
    return driverError.code === '23505';
  }
}
