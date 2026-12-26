import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { VaccineRecordStatus } from '../../common/enums/pet-file.enums.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { decodeMultipartFilename } from '../../common/utils/multipart-filename.js';
import {
  tehranToday,
  TEHRAN_TIME_ZONE,
} from '../../common/utils/tehran-time.js';
import { removeUploadUrls } from '../../common/utils/upload-cleanup.js';
import { Address } from '../addresses/entities/address.entity.js';
import { Clinic } from '../clinics/entities/clinic.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { User } from '../users/entities/user.entity.js';
import type {
  AdminAddDocumentDto,
  AdminAddVaccineDto,
  AdminUpdatePetDto,
  TransferPetOwnerDto,
} from './dto/admin-pet-file.dto.js';
import { PetDocument } from './entities/pet-document.entity.js';
import { PetImage } from './entities/pet-image.entity.js';
import { PetTransfer } from './entities/pet-transfer.entity.js';
import { PetVaccine } from './entities/pet-vaccine.entity.js';
import { Pet } from './entities/pet.entity.js';
import { PetsService } from './pets.service.js';

export const GALLERY_LIMIT = 30;
const RECENT_HISTORY_LIMIT = 3;
const UPCOMING_STATUSES = [
  ReservationStatus.PENDING,
  ReservationStatus.CONFIRMED,
];

export interface PetHistoryItem {
  kind: 'reservation' | 'vaccine';
  id: string;
  title: string;
  /** Tehran calendar date, YYYY-MM-DD. */
  date: string;
  vetName: string | null;
  place: string | null;
  status: string;
}

/** Newest first across both sources; `date` sorts as text. */
export function mergeRecentHistory(
  visits: PetHistoryItem[],
  vaccines: PetHistoryItem[],
): PetHistoryItem[] {
  return [...visits, ...vaccines]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, RECENT_HISTORY_LIMIT);
}

/** The Admin Dashboard's pet file (User Management → پت‌ها → one pet). */
@Injectable()
export class AdminPetFileService {
  private readonly logger = new Logger(AdminPetFileService.name);

  constructor(
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
    @InjectRepository(PetVaccine)
    private readonly vaccinesRepository: Repository<PetVaccine>,
    @InjectRepository(PetDocument)
    private readonly documentsRepository: Repository<PetDocument>,
    @InjectRepository(PetImage)
    private readonly imagesRepository: Repository<PetImage>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(Address)
    private readonly addressesRepository: Repository<Address>,
    @InjectRepository(Clinic)
    private readonly clinicsRepository: Repository<Clinic>,
    private readonly petsService: PetsService,
    private readonly dataSource: DataSource,
  ) {}

  async findDetail(petId: string) {
    const pet = await this.getPet(petId);
    const [
      address,
      vaccines,
      documents,
      gallery,
      visitCount,
      upcomingReservationCount,
      visits,
    ] = await Promise.all([
      this.addressesRepository.findOne({
        where: { userId: pet.ownerId },
        order: { isDefault: 'DESC', createdAt: 'DESC' },
      }),
      this.findVaccines(petId),
      this.findDocuments(petId),
      this.findGallery(petId),
      this.reservationsRepository.count({
        where: { petId, status: ReservationStatus.COMPLETED },
      }),
      this.countUpcoming(petId),
      this.reservationsRepository.find({
        where: { petId, status: ReservationStatus.COMPLETED },
        relations: { vet: true },
        order: { scheduledAt: 'DESC' },
        take: RECENT_HISTORY_LIMIT,
      }),
    ]);
    const given = vaccines.filter(
      (vaccine) => vaccine.status === VaccineRecordStatus.DONE,
    );

    return {
      ...this.petsService.formatPetResponse(pet),
      statusLabel: pet.status === 'active' ? 'فعال' : 'پیش‌نویس',
      isNeutered: pet.isNeutered ?? null,
      owner: {
        id: pet.owner.id,
        fullName: pet.owner.fullName ?? null,
        phoneNumber: pet.owner.phoneNumber,
        profilePictureUrl: pet.owner.profilePictureUrl ?? null,
        isSuspended: pet.owner.isSuspended,
        address: address
          ? { city: address.city, fullAddress: address.fullAddress }
          : null,
      },
      stats: {
        visitCount,
        lastVisitAt: visits[0]?.scheduledAt ?? null,
        vaccinationCount: given.length,
        upcomingReservationCount,
      },
      vaccines,
      documents,
      gallery,
      recentHistory: await this.recentHistory(visits, given),
    };
  }

  async update(petId: string, dto: AdminUpdatePetDto) {
    const { ownerId } = await this.getPet(petId);
    const { isNeutered, ...fields } = dto;
    // Validates everything before writing anything.
    await this.petsService.update(ownerId, petId, fields, {
      allowActive: true,
    });
    if (isNeutered !== undefined) {
      await this.petsRepository.update(petId, { isNeutered });
    }
    return {
      message: 'اطلاعات ذخیره شد',
      pet: await this.findDetail(petId),
    };
  }

  async assertExists(petId: string): Promise<void> {
    await this.getPet(petId);
  }

  async setPhoto(petId: string, photoUrl: string) {
    const { ownerId } = await this.getPet(petId);
    await this.petsService.setPhoto(ownerId, petId, photoUrl);
    return { message: 'تصویر ذخیره شد', photoUrl };
  }

  async removePhoto(petId: string) {
    const { ownerId } = await this.getPet(petId);
    await this.petsService.removePhoto(ownerId, petId);
  }

  // ---- gallery ----

  async assertGalleryRoom(petId: string, adding: number): Promise<void> {
    await this.getPet(petId);
    const current = await this.imagesRepository.count({ where: { petId } });
    if (current + adding > GALLERY_LIMIT) {
      throw new BadRequestException(
        `گالری هر پت حداکثر ${GALLERY_LIMIT} تصویر دارد`,
      );
    }
  }

  async addImages(petId: string, urls: string[]) {
    await this.imagesRepository.save(
      urls.map((url) => this.imagesRepository.create({ petId, url })),
    );
    return {
      message: 'تصاویر به گالری اضافه شدند',
      gallery: await this.findGallery(petId),
    };
  }

  async removeImage(petId: string, imageId: string): Promise<void> {
    await this.getPet(petId);
    const image = await this.imagesRepository.findOne({
      where: { id: imageId, petId },
    });
    if (!image) throw new NotFoundException('تصویر یافت نشد');
    await this.imagesRepository.delete({ id: imageId });
    await this.removeFileQuietly(image.url);
  }

  // ---- vaccines ----

  async listVaccines(petId: string) {
    await this.getPet(petId);
    return this.findVaccines(petId);
  }

  async addVaccine(petId: string, dto: AdminAddVaccineDto) {
    await this.getPet(petId);
    const status = dto.status ?? VaccineRecordStatus.DONE;
    if (
      status === VaccineRecordStatus.DONE &&
      dto.vaccineDate > tehranToday()
    ) {
      throw new BadRequestException(
        'تاریخ تزریق واکسن انجام‌شده نمی‌تواند در آینده باشد',
      );
    }
    if (dto.nextDueDate && dto.nextDueDate <= dto.vaccineDate) {
      throw new BadRequestException(
        'تاریخ نوبت بعدی باید بعد از تاریخ تزریق باشد',
      );
    }
    await this.assertVet(dto.vetId);

    const saved = await this.vaccinesRepository.save(
      this.vaccinesRepository.create({
        petId,
        vaccineName: dto.vaccineName,
        type: dto.type,
        vaccineDate: dto.vaccineDate,
        nextDueDate: dto.nextDueDate ?? null,
        vetId: dto.vetId,
        batchNumber: dto.batchNumber ?? null,
        place: dto.place ?? null,
        status,
        notes: dto.notes ?? null,
      }),
    );
    const vaccine = await this.vaccinesRepository.findOne({
      where: { id: saved.id },
      relations: { vet: true },
    });
    return { message: 'واکسن اضافه شد', vaccine: toVaccine(vaccine!) };
  }

  async removeVaccine(petId: string, vaccineId: string): Promise<void> {
    await this.getPet(petId);
    const result = await this.vaccinesRepository.delete({
      id: vaccineId,
      petId,
    });
    if (!result.affected) throw new NotFoundException('واکسن یافت نشد');
  }

  // ---- documents ----

  async listDocuments(petId: string) {
    await this.getPet(petId);
    return this.findDocuments(petId);
  }

  async addDocument(
    petId: string,
    dto: AdminAddDocumentDto,
    file: Express.Multer.File,
  ) {
    await this.getPet(petId);
    if (dto.documentDate && dto.documentDate > tehranToday()) {
      throw new BadRequestException('تاریخ مدرک نمی‌تواند در آینده باشد');
    }
    if (dto.vetId) await this.assertVet(dto.vetId);

    const saved = await this.documentsRepository.save(
      this.documentsRepository.create({
        petId,
        originalName: decodeMultipartFilename(file.originalname),
        fileUrl: `/uploads/pet-documents/${file.filename}`,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        type: dto.type,
        title: dto.title,
        documentDate: dto.documentDate ?? null,
        vetId: dto.vetId ?? null,
        notes: dto.notes ?? null,
      }),
    );
    const document = await this.documentsRepository.findOne({
      where: { id: saved.id },
      relations: { vet: true },
    });
    return { message: 'مدرک آپلود شد', document: toDocument(document!) };
  }

  async getDocument(petId: string, documentId: string): Promise<PetDocument> {
    await this.getPet(petId);
    const document = await this.documentsRepository.findOne({
      where: { id: documentId, petId },
    });
    if (!document) throw new NotFoundException('فایل یافت نشد');
    return document;
  }

  async removeDocument(petId: string, documentId: string): Promise<void> {
    const document = await this.getDocument(petId, documentId);
    await this.documentsRepository.delete({ id: documentId });
    await this.removeFileQuietly(document.fileUrl);
  }

  // ---- ownership ----

  /**
   * Past reservations stay with the old owner. Upcoming ones carry that
   * owner's id, so they must be cancelled or finished first.
   */
  async transferOwner(
    petId: string,
    dto: TransferPetOwnerDto,
    adminId: string,
  ) {
    await this.getPet(petId);
    await this.dataSource.transaction(async (manager) => {
      const pet = await manager.findOne(Pet, {
        where: { id: petId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!pet) throw new NotFoundException('حیوان خانگی یافت نشد');
      if (pet.ownerId === dto.newOwnerId) {
        throw new BadRequestException('این پت هم‌اکنون متعلق به همین صاحب است');
      }
      // Soft-deleted accounts are not returned.
      const target = await manager.findOne(User, {
        where: { id: dto.newOwnerId },
      });
      if (!target || target.role !== UserRole.USER || target.isSuspended) {
        throw new BadRequestException(
          'صاحب جدید باید یک حساب فعال صاحب پت باشد',
        );
      }
      const upcoming = await manager.count(Reservation, {
        where: {
          petId,
          status: In(UPCOMING_STATUSES),
          scheduledAt: MoreThanOrEqual(new Date()),
        },
      });
      if (upcoming > 0) {
        throw new ConflictException(
          'این پت نوبت پیش‌رو دارد؛ ابتدا نوبت‌ها را لغو یا تکمیل کنید',
        );
      }
      await manager.update(Pet, { id: petId }, { ownerId: target.id });
      await manager.insert(PetTransfer, {
        petId,
        fromOwnerId: pet.ownerId,
        toOwnerId: target.id,
        adminId,
        reason: dto.reason,
        notes: dto.notes ?? null,
      });
    });
    return {
      message: 'مالکیت پت منتقل شد',
      pet: await this.findDetail(petId),
    };
  }

  // ---- helpers ----

  /** Same visibility as the pets list: the owner account must still exist. */
  private async getPet(petId: string): Promise<Pet> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId },
      relations: { owner: true },
    });
    if (!pet?.owner) throw new NotFoundException('حیوان خانگی یافت نشد');
    return pet;
  }

  private countUpcoming(petId: string): Promise<number> {
    return this.reservationsRepository.count({
      where: {
        petId,
        status: In(UPCOMING_STATUSES),
        scheduledAt: MoreThanOrEqual(new Date()),
      },
    });
  }

  private async assertVet(vetId: string): Promise<void> {
    const exists = await this.usersRepository.exists({
      where: { id: vetId, role: UserRole.VET },
    });
    if (!exists) {
      throw new BadRequestException('دامپزشک انتخاب‌شده معتبر نیست');
    }
  }

  private async findVaccines(petId: string) {
    const vaccines = await this.vaccinesRepository.find({
      where: { petId },
      relations: { vet: true },
      order: { vaccineDate: 'DESC', createdAt: 'DESC' },
    });
    return vaccines.map(toVaccine);
  }

  private async findDocuments(petId: string) {
    const documents = await this.documentsRepository.find({
      where: { petId },
      relations: { vet: true },
      order: { createdAt: 'DESC' },
    });
    return documents.map(toDocument);
  }

  private async findGallery(petId: string) {
    const images = await this.imagesRepository.find({
      where: { petId },
      order: { createdAt: 'DESC', id: 'ASC' },
    });
    return images.map(({ id, url, createdAt }) => ({ id, url, createdAt }));
  }

  private async recentHistory(
    visits: Reservation[],
    given: ReturnType<typeof toVaccine>[],
  ): Promise<PetHistoryItem[]> {
    const clinicIds = visits
      .map((visit) => visit.clinicId)
      .filter((id): id is string => !!id);
    const clinics = clinicIds.length
      ? await this.clinicsRepository.find({
          where: { userId: In(clinicIds) },
        })
      : [];
    const clinicNames = new Map(clinics.map((c) => [c.userId, c.name]));

    return mergeRecentHistory(
      visits.map((visit) => ({
        kind: 'reservation',
        id: visit.id,
        title: visit.serviceName,
        date: visit.scheduledAt.toLocaleDateString('en-CA', {
          timeZone: TEHRAN_TIME_ZONE,
        }),
        vetName: visit.vet?.fullName ?? null,
        place: visit.clinicId
          ? (clinicNames.get(visit.clinicId) ?? null)
          : null,
        status: visit.status,
      })),
      given.map((vaccine) => ({
        kind: 'vaccine',
        id: vaccine.id,
        title: vaccine.vaccineName,
        date: vaccine.vaccineDate,
        vetName: vaccine.vet?.fullName ?? null,
        place: vaccine.place,
        status: vaccine.status,
      })),
    );
  }

  private async removeFileQuietly(url: string): Promise<void> {
    try {
      await removeUploadUrls([url]);
    } catch (error) {
      this.logger.warn(
        `Could not remove ${url}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}

function toVet(vet: User | null | undefined) {
  return vet ? { id: vet.id, fullName: vet.fullName ?? null } : null;
}

function toVaccine(vaccine: PetVaccine) {
  return {
    id: vaccine.id,
    vaccineName: vaccine.vaccineName,
    type: vaccine.type,
    vaccineDate: vaccine.vaccineDate,
    nextDueDate: vaccine.nextDueDate,
    vet: toVet(vaccine.vet),
    batchNumber: vaccine.batchNumber,
    place: vaccine.place,
    status: vaccine.status,
    notes: vaccine.notes,
    createdAt: vaccine.createdAt,
  };
}

function toDocument(document: PetDocument) {
  return {
    id: document.id,
    type: document.type,
    title: document.title,
    documentDate: document.documentDate,
    vet: toVet(document.vet),
    notes: document.notes,
    originalName: decodeMultipartFilename(document.originalName),
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    fileUrl: `/api/v1/admin/pets/${document.petId}/documents/${document.id}/download`,
    createdAt: document.createdAt,
  };
}
