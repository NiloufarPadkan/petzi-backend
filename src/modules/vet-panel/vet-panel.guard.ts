import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { VetCollaborationStatus } from '../../common/enums/vet-collaboration-status.enum.js';
import { JwtAuthGuard } from '../auth/guards/auth.guards.js';
import type { JwtPayload } from '../auth/interfaces/auth.interface.js';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';

/** The signed-in vet; every vet-panel query is scoped by `vetId`. */
export interface VetContext {
  vetId: string;
  userId: string;
}

type VetRequest = Request & { user: JwtPayload; vetContext?: VetContext };

@Injectable()
export class VetPanelGuard {
  constructor(
    @InjectRepository(VetProfile)
    private readonly profilesRepository: Repository<VetProfile>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<VetRequest>();
    const { sub: userId, role } = request.user;
    if (role !== UserRole.VET) throw new ForbiddenException('دسترسی غیرمجاز');

    const profile = await this.profilesRepository.findOne({
      where: { userId },
      select: { userId: true, collaborationStatus: true },
    });
    if (!profile) throw new ForbiddenException('پروفایل دامپزشک یافت نشد');
    if (profile.collaborationStatus === VetCollaborationStatus.SUSPENDED) {
      throw new ForbiddenException('حساب دامپزشک تعلیق شده است');
    }
    request.vetContext = { vetId: userId, userId };
    return true;
  }
}

/** JWT + the `vet` role with a vet profile. */
export const VetPanel = () =>
  applyDecorators(ApiBearerAuth('JWT'), UseGuards(JwtAuthGuard, VetPanelGuard));

export const CurrentVet = createParamDecorator(
  (_data: unknown, context: ExecutionContext): VetContext => {
    return context.switchToHttp().getRequest<VetRequest>().vetContext!;
  },
);
