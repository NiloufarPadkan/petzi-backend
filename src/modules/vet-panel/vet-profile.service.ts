import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VetProfile } from '../vets/entities/vet-profile.entity.js';
import { VetsService } from '../vets/vets.service.js';
import { VetUpdateProfileDto } from './dto/vet-profile.dto.js';
import type { VetContext } from './vet-panel.guard.js';

@Injectable()
export class VetProfileService {
  constructor(
    private readonly vetsService: VetsService,
    @InjectRepository(VetProfile)
    private readonly profilesRepository: Repository<VetProfile>,
  ) {}

  /** The vet's professional profile without admin-only fields. */
  async getProfile(ctx: VetContext) {
    const [detail, profile] = await Promise.all([
      this.vetsService.findOne(ctx.vetId),
      this.profilesRepository.findOneByOrFail({ userId: ctx.vetId }),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { adminNotes, statusChangeReason, ...safe } = detail;
    return {
      ...safe,
      yearsOfExperience: profile.yearsOfExperience,
      practiceMode: profile.practiceMode,
    };
  }

  async update(ctx: VetContext, dto: VetUpdateProfileDto) {
    const { yearsOfExperience, practiceMode, ...rest } = dto;
    await this.vetsService.update(ctx.vetId, rest, ctx.userId);
    const extra: Partial<VetProfile> = {};
    if (yearsOfExperience !== undefined)
      extra.yearsOfExperience = yearsOfExperience;
    if (practiceMode !== undefined) extra.practiceMode = practiceMode;
    if (Object.keys(extra).length > 0) {
      await this.profilesRepository.update(ctx.vetId, extra);
    }
    return this.getProfile(ctx);
  }

  async setPhoto(ctx: VetContext, url: string) {
    await this.vetsService.updateProfilePicture(ctx.vetId, url);
    return this.getProfile(ctx);
  }

  async removePhoto(ctx: VetContext) {
    await this.vetsService.removeProfilePicture(ctx.vetId);
    return this.getProfile(ctx);
  }
}
