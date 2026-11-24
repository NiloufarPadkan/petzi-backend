import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { VetStatusLogType } from '../../common/enums/vet-status-log-type.enum.js';
import { isUniqueViolation } from '../../common/utils/db-errors.js';
import { normalizePhoneNumber } from '../../common/validators/is-iranian-phone.validator.js';
import { AuthService } from '../auth/auth.service.js';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  User,
} from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetStatusLog } from '../vets/entities/vet-status-log.entity.js';
import { RegisterVetDto } from './dto/vet-registration.dto.js';

@Injectable()
export class VetRegistrationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    @InjectRepository(VetProfile)
    private readonly profilesRepository: Repository<VetProfile>,
  ) {}

  /**
   * Self-service sign-up for an independent vet. The account starts
   * pending verification (an admin approves the medical council number).
   */
  async register(dto: RegisterVetDto) {
    const phoneNumber = normalizePhoneNumber(dto.phoneNumber);
    const email = dto.email?.toLowerCase();

    if (await this.usersService.findByPhone(phoneNumber)) {
      throw new ConflictException('این شماره موبایل قبلاً ثبت شده است');
    }
    if (email && (await this.usersService.findByEmail(email))) {
      throw new ConflictException('این ایمیل قبلاً ثبت شده است');
    }
    if (
      await this.profilesRepository.exists({
        where: { medicalCouncilNumber: dto.medicalCouncilNumber },
      })
    ) {
      throw new ConflictException('این شماره نظام قبلاً ثبت شده است');
    }
    await this.authService.consumeRegistrationToken(
      dto.registrationToken,
      phoneNumber,
    );

    const password = await bcrypt.hash(dto.password, 12);
    let user: User;
    try {
      user = await this.dataSource.transaction(async (manager) => {
        const created = await manager.save(
          manager.create(User, {
            role: UserRole.VET,
            fullName: `${dto.firstName} ${dto.lastName}`,
            phoneNumber,
            email,
            password,
            isPhoneVerified: true,
            notificationPreferences: {
              ...DEFAULT_NOTIFICATION_PREFERENCES,
              newsletter: dto.newsletter ?? false,
            },
          }),
        );
        await manager.save(
          manager.create(VetProfile, {
            userId: created.id,
            medicalCouncilNumber: dto.medicalCouncilNumber,
            primarySpecialty: dto.primarySpecialty,
            university: dto.university,
            yearsOfExperience: dto.yearsOfExperience,
            practiceMode: dto.practiceMode,
            city: dto.city ?? 'تهران',
          }),
        );
        await manager.insert(VetStatusLog, {
          vetId: created.id,
          type: VetStatusLogType.ACCOUNT_CREATED,
          actorId: created.id,
        });
        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'شماره موبایل، ایمیل یا شماره نظام قبلاً ثبت شده است',
        );
      }
      throw error;
    }

    return this.authService.buildAuthResponse(
      user,
      'ثبت‌نام دامپزشک با موفقیت انجام شد',
    );
  }
}
