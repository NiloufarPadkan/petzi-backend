import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { User } from './entities/user.entity.js';
import {
  UserActivityItemDto,
  UserActivityListResponseDto,
} from './dto/user-activity.dto.js';

type MockActivity = UserActivityItemDto;

/** In-memory recent-activity feed for Admin pet-owner detail (no activity table yet). */
const mockActivities = new Map<string, MockActivity[]>();

@Injectable()
export class AdminUserActivitiesService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async findAll(userId: string): Promise<UserActivityListResponseDto> {
    await this.assertPetOwner(userId);
    return { items: this.ensureMock(userId) };
  }

  private async assertPetOwner(userId: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id: userId, role: UserRole.USER },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    return user;
  }

  private ensureMock(userId: string): MockActivity[] {
    const existing = mockActivities.get(userId);
    if (existing) return existing;

    const now = Date.now();
    const seeded: MockActivity[] = [
      {
        id: randomUUID(),
        type: 'reservation',
        title: 'رزرو جدید در کلینیک دامپزشکی پاستور',
        subtitle: 'واکسیناسیون سالانه',
        occurredAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
      },
      {
        id: randomUUID(),
        type: 'message',
        title: 'پیام جدید از پشتیبانی',
        subtitle: 'در مورد نوبت روز جمعه',
        occurredAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        id: randomUUID(),
        type: 'pet',
        title: 'رزرو جدید در پت شاپ مهرپا',
        subtitle: 'خرید غذای خشک رفلکس',
        occurredAt: new Date(now - 4 * 24 * 60 * 60 * 1000),
      },
      {
        id: randomUUID(),
        type: 'message',
        title: 'پیام جدید از پشتیبانی',
        subtitle: 'در مورد نوبت روز جمعه',
        occurredAt: new Date(now - 5 * 24 * 60 * 60 * 1000),
      },
    ];
    mockActivities.set(userId, seeded);
    return seeded;
  }
}
