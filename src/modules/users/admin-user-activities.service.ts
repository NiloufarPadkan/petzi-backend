import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  MessageSenderRole,
  PaymentPurpose,
  PaymentStatus,
} from '../../common/enums/admin-panel.enums.js';
import { PetStatus } from '../../common/enums/pet-status.enum.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { ChatMessage } from '../messages/entities/chat-message.entity.js';
import { Payment } from '../payments/entities/payment.entity.js';
import { Pet } from '../pets/entities/pet.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { SupportTicket } from '../support/entities/support-ticket.entity.js';
import {
  UserActivityItemDto,
  UserActivityListResponseDto,
} from './dto/user-activity.dto.js';
import { User } from './entities/user.entity.js';

const MAX_ITEMS = 5;
const MAX_SUBTITLE = 80;

const PAYMENT_TITLE: Record<PaymentStatus, string> = {
  [PaymentStatus.PENDING]: 'پرداخت در انتظار تکمیل',
  [PaymentStatus.SUCCESS]: 'پرداخت موفق',
  [PaymentStatus.FAILED]: 'پرداخت ناموفق',
  [PaymentStatus.REFUNDED]: 'بازگشت وجه',
};

const PAYMENT_PURPOSE: Record<PaymentPurpose, string> = {
  [PaymentPurpose.RESERVATION]: 'رزرو',
  [PaymentPurpose.SUBSCRIPTION]: 'اشتراک',
};

const toman = new Intl.NumberFormat('fa-IR');

const shorten = (text: string) =>
  text.length > MAX_SUBTITLE ? `${text.slice(0, MAX_SUBTITLE - 1)}…` : text;

/** The latest things a pet owner did or received, read from their records. */
@Injectable()
export class AdminUserActivitiesService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(Payment)
    private readonly paymentsRepository: Repository<Payment>,
    @InjectRepository(ChatMessage)
    private readonly messagesRepository: Repository<ChatMessage>,
    @InjectRepository(SupportTicket)
    private readonly ticketsRepository: Repository<SupportTicket>,
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
  ) {}

  async findAll(userId: string): Promise<UserActivityListResponseDto> {
    await this.assertPetOwner(userId);
    const newest = { order: { createdAt: 'DESC' }, take: MAX_ITEMS } as const;
    const [reservations, payments, messages, tickets, pets] = await Promise.all(
      [
        this.reservationsRepository.find({
          where: { ownerId: userId },
          relations: { clinic: true, vet: true, pet: true },
          ...newest,
        }),
        this.paymentsRepository.find({ where: { userId }, ...newest }),
        this.messagesRepository.find({
          where: { conversation: { userId } },
          ...newest,
        }),
        this.ticketsRepository.find({
          where: { creatorId: userId },
          ...newest,
        }),
        this.petsRepository.find({
          where: { ownerId: userId, status: PetStatus.ACTIVE },
          ...newest,
        }),
      ],
    );

    const items: UserActivityItemDto[] = [
      ...reservations.map((item) => {
        const provider = item.clinic?.fullName ?? item.vet?.fullName;
        return {
          id: item.id,
          type: 'reservation' as const,
          title: provider ? `رزرو جدید در ${provider}` : 'رزرو جدید',
          subtitle: item.pet?.name
            ? `${item.serviceName} (${item.pet.name})`
            : item.serviceName,
          occurredAt: item.createdAt,
        };
      }),
      ...payments.map((item) => ({
        id: item.id,
        type: 'payment' as const,
        title: PAYMENT_TITLE[item.status],
        subtitle: `${toman.format(item.finalAmount)} تومان - ${PAYMENT_PURPOSE[item.purpose]}`,
        occurredAt: item.refundedAt ?? item.paidAt ?? item.createdAt,
      })),
      ...messages.map((item) => ({
        id: item.id,
        type: 'message' as const,
        title:
          item.senderRole === MessageSenderRole.ADMIN
            ? 'پیام جدید از پشتیبانی'
            : 'پیام به پشتیبانی',
        subtitle: shorten(item.body),
        occurredAt: item.createdAt,
      })),
      ...tickets.map((item) => ({
        id: item.id,
        type: 'other' as const,
        title: 'ثبت تیکت پشتیبانی',
        subtitle: shorten(item.subject),
        occurredAt: item.createdAt,
      })),
      ...pets.map((item) => ({
        id: item.id,
        type: 'pet' as const,
        title: 'ثبت پت جدید',
        subtitle: item.name,
        occurredAt: item.createdAt,
      })),
    ];
    return {
      items: items
        .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
        .slice(0, MAX_ITEMS),
    };
  }

  private async assertPetOwner(userId: string): Promise<void> {
    const user = await this.usersRepository.findOne({
      where: { id: userId, role: UserRole.USER },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('کاربر یافت نشد');
    }
  }
}
