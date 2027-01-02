import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { OrganizationKind } from '../../common/enums/admin-panel.enums.js';
import { ApprovalStatus } from '../../common/enums/approval-status.enum.js';
import {
  QueryVetReviewsDto,
  VetReviewListResponseDto,
  VetReviewResponseDto,
  VetReviewSummaryDto,
} from '../vets/dto/vet-review.dto.js';
import { OrganizationReview } from './entities/organization-review.entity.js';
import { Organization } from './entities/organization.entity.js';

/** Average (one decimal) and count of the approved reviews. */
export interface OrganizationRating {
  average: number;
  count: number;
}

/** Reviews of petshops and shelters. */
@Injectable()
export class OrganizationReviewsService {
  constructor(
    @InjectRepository(OrganizationReview)
    private readonly reviewsRepository: Repository<OrganizationReview>,
    @InjectRepository(Organization)
    private readonly organizationsRepository: Repository<Organization>,
  ) {}

  async findReviews(
    kind: OrganizationKind,
    organizationId: string,
    query: QueryVetReviewsDto,
  ): Promise<VetReviewListResponseDto> {
    await this.assertOrganization(kind, organizationId);
    const [reviews, total] = await this.reviewsRepository.findAndCount({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
      },
      relations: { author: true },
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return {
      items: reviews.map((review) => this.toResponse(review)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getReviewSummary(
    kind: OrganizationKind,
    organizationId: string,
  ): Promise<VetReviewSummaryDto> {
    await this.assertOrganization(kind, organizationId);
    const [totals, rows] = await Promise.all([
      this.totals(organizationId),
      this.reviewsRepository
        .createQueryBuilder('r')
        .select('r.rating', 'rating')
        .addSelect('COUNT(*)', 'count')
        .where('r.organizationId = :organizationId AND r.status = :status', {
          organizationId,
          status: ApprovalStatus.APPROVED,
        })
        .groupBy('r.rating')
        .getRawMany<{ rating: number; count: string }>(),
    ]);
    const { average, count, satisfied, pending } = totals;
    const ratingCounts = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const row of rows) {
      ratingCounts[String(row.rating) as keyof typeof ratingCounts] = Number(
        row.count,
      );
    }
    return {
      averageRating: average,
      totalReviews: count,
      satisfactionPercent: count ? Math.round((satisfied / count) * 100) : 0,
      pendingReviews: pending,
      ratingCounts,
    };
  }

  async getRating(organizationId: string): Promise<OrganizationRating> {
    const { average, count } = await this.totals(organizationId);
    return { average, count };
  }

  async replyToReview(
    kind: OrganizationKind,
    organizationId: string,
    reviewId: string,
    reply: string,
  ): Promise<VetReviewResponseDto> {
    const review = await this.getReviewOrThrow(kind, organizationId, reviewId);
    review.reply = reply;
    review.repliedAt = new Date();
    return this.toResponse(await this.reviewsRepository.save(review));
  }

  async setReviewStatus(
    kind: OrganizationKind,
    organizationId: string,
    reviewId: string,
    status: ApprovalStatus,
  ): Promise<VetReviewResponseDto> {
    const review = await this.getReviewOrThrow(kind, organizationId, reviewId);
    review.status = status;
    return this.toResponse(await this.reviewsRepository.save(review));
  }

  async removeReview(
    kind: OrganizationKind,
    organizationId: string,
    reviewId: string,
  ): Promise<void> {
    await this.reviewsRepository.remove(
      await this.getReviewOrThrow(kind, organizationId, reviewId),
    );
  }

  private async totals(organizationId: string) {
    const row = await this.reviewsRepository
      .createQueryBuilder('r')
      .select('AVG(r.rating) FILTER (WHERE r.status = :approved)', 'average')
      .addSelect('COUNT(*) FILTER (WHERE r.status = :approved)', 'count')
      .addSelect(
        'COUNT(*) FILTER (WHERE r.status = :approved AND r.rating >= 4)',
        'satisfied',
      )
      .addSelect('COUNT(*) FILTER (WHERE r.status = :pending)', 'pending')
      .where('r.organizationId = :organizationId', { organizationId })
      .setParameters({
        approved: ApprovalStatus.APPROVED,
        pending: ApprovalStatus.PENDING,
      })
      .getRawOne<Record<string, string | null>>();
    return {
      average: Math.round(Number(row?.average ?? 0) * 10) / 10,
      count: Number(row?.count ?? 0),
      satisfied: Number(row?.satisfied ?? 0),
      pending: Number(row?.pending ?? 0),
    };
  }

  private async getReviewOrThrow(
    kind: OrganizationKind,
    organizationId: string,
    reviewId: string,
  ): Promise<OrganizationReview> {
    await this.assertOrganization(kind, organizationId);
    const review = await this.reviewsRepository.findOne({
      where: { id: reviewId, organizationId },
      relations: { author: true },
    });
    if (!review) throw new NotFoundException('نظر یافت نشد');
    return review;
  }

  private async assertOrganization(kind: OrganizationKind, userId: string) {
    const exists = await this.organizationsRepository.exists({
      where: { userId, kind, user: { deletedAt: IsNull() } },
    });
    if (!exists) throw new NotFoundException('مرکز یافت نشد');
  }

  private toResponse(review: OrganizationReview): VetReviewResponseDto {
    return {
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      reply: review.reply,
      repliedAt: review.repliedAt,
      status: review.status,
      author: review.author
        ? {
            id: review.author.id,
            fullName: review.author.fullName,
            profilePictureUrl: review.author.profilePictureUrl,
          }
        : null,
      createdAt: review.createdAt,
    };
  }
}
