import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { ReservationStatus } from '../../common/enums/admin-panel.enums.js';
import { PetStatus } from '../../common/enums/pet-status.enum.js';
import { ApproximateAge } from '../../common/enums/approximate-age.enum.js';
import { PetType } from '../../common/enums/pet-type.enum.js';
import { UserRole } from '../../common/enums/user-role.enum.js';
import { decodeMultipartFilename } from '../../common/utils/multipart-filename.js';
import { removeUploadUrls } from '../../common/utils/upload-cleanup.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { User } from '../users/entities/user.entity.js';
import { AddVaccineDto } from './dto/add-vaccine.dto.js';
import { UpdatePetDto, validateAgeFields } from './dto/update-pet.dto.js';
import { Pet } from './entities/pet.entity.js';
import { PetVaccine } from './entities/pet-vaccine.entity.js';
import { PetDocument } from './entities/pet-document.entity.js';
import { PetImage } from './entities/pet-image.entity.js';
import { paginated } from '../../common/dto/pagination-query.dto.js';
import {
  AdminPetListItemDto,
  QueryAdminPetsDto,
} from './dto/query-admin-pets.dto.js';

const APPROXIMATE_AGE_LABELS: Record<ApproximateAge, string> = {
  [ApproximateAge.LESS_THAN_6_MONTHS]: 'کمتر از ۶ ماه',
  [ApproximateAge.SIX_MONTHS_TO_1_YEAR]: '۶ ماه تا ۱ سال',
  [ApproximateAge.TWO_TO_4_YEARS]: '۲ تا ۴ سال',
  [ApproximateAge.FOUR_TO_6_YEARS]: '۴ تا ۶ سال',
  [ApproximateAge.ABOVE_7_YEARS]: 'بالای ۷ سال',
};

const PET_TYPE_LABELS: Record<PetType, string> = {
  [PetType.CAT]: 'گربه',
  [PetType.DOG]: 'سگ',
  [PetType.RABBIT]: 'خرگوش',
  [PetType.BIRD]: 'پرنده',
  [PetType.HAMSTER]: 'همستر',
  [PetType.SNAKE]: 'مار',
  [PetType.OTHER]: 'سایر',
};

const PET_STATUS_LABELS: Record<PetStatus, string> = {
  [PetStatus.ACTIVE]: 'فعال',
  [PetStatus.DRAFT]: 'پیش‌نویس',
};

/** Planned and cancelled doses (admin only) are not part of the pet's history. */
function isGivenVaccine(vaccine: PetVaccine): boolean {
  return vaccine.status !== 'pending' && vaccine.status !== 'cancelled';
}

@Injectable()
export class PetsService {
  private readonly logger = new Logger(PetsService.name);

  constructor(
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
    @InjectRepository(PetVaccine)
    private readonly vaccinesRepository: Repository<PetVaccine>,
    @InjectRepository(PetDocument)
    private readonly documentsRepository: Repository<PetDocument>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(PetImage)
    private readonly imagesRepository: Repository<PetImage>,
  ) {}

  async createDraft(ownerId: string, dto?: UpdatePetDto) {
    const pet = this.petsRepository.create({
      ownerId,
      status: PetStatus.DRAFT,
    });
    const saved = await this.petsRepository.save(pet);

    if (dto && Object.keys(dto).length > 0) {
      const result = await this.update(ownerId, saved.id, dto);
      return result.pet;
    }

    return this.formatPetResponse(saved);
  }

  async findAllByOwner(ownerId: string, status?: PetStatus) {
    const where: { ownerId: string; status?: PetStatus } = { ownerId };
    if (status) where.status = status;

    const pets = await this.petsRepository.find({
      where,
      relations: { vaccines: true, documents: true },
      order: { createdAt: 'DESC' },
    });

    return pets.map((pet) => this.formatPetResponse(pet));
  }

  async findOneByOwner(ownerId: string, petId: string) {
    const pet = await this.getOwnedPet(ownerId, petId, true);
    return this.formatPetResponse(pet);
  }

  async update(
    ownerId: string,
    petId: string,
    dto: UpdatePetDto,
    { allowActive = false }: { allowActive?: boolean } = {},
  ) {
    const ageError = validateAgeFields(dto);
    if (ageError) throw new BadRequestException(ageError);
    if (Object.values(dto).some((value) => value === null)) {
      throw new BadRequestException(
        'برای حذف مقدار از null استفاده نکنید؛ مقدار معتبر ارسال کنید',
      );
    }
    if (dto.birthDate && this.isFutureDate(dto.birthDate)) {
      throw new BadRequestException('تاریخ تولد نمی‌تواند در آینده باشد');
    }
    if (dto.lastDewormingDate && this.isFutureDate(dto.lastDewormingDate)) {
      throw new BadRequestException(
        'تاریخ آخرین ضد انگل نمی‌تواند در آینده باشد',
      );
    }

    if (allowActive) {
      await this.getOwnedPet(ownerId, petId);
    } else {
      await this.getEditablePet(ownerId, petId);
    }
    const changes: Partial<Pet> = {};

    if (dto.birthDate !== undefined) {
      changes.birthDate = dto.birthDate;
      changes.approximateAge = null;
    } else if (dto.approximateAge !== undefined) {
      changes.approximateAge = dto.approximateAge;
      changes.birthDate = null;
    }

    const scalarFields = [
      'name',
      'type',
      'breed',
      'gender',
      'color',
      'appearanceFeatures',
      'weight',
      'height',
      'healthStatus',
      'underlyingDiseases',
      'allergies',
      'medications',
      'healthNotes',
      'vaccinationStatus',
      'lastDewormingDate',
      'dewormingType',
      'foodType',
      'foodBrand',
      'mealsPerDay',
      'foodSensitivities',
      'surgeries',
      'previousDiseases',
      'hospitalizations',
      'additionalNotes',
    ] as const;

    for (const field of scalarFields) {
      const value = dto[field];
      if (value !== undefined) {
        Object.assign(changes, { [field]: value });
      }
    }

    // The chip number is stored upper-cased; an empty string clears it.
    if (dto.microchipNumber !== undefined) {
      changes.microchipNumber =
        dto.microchipNumber === '' ? null : dto.microchipNumber.toUpperCase();
    }

    if (Object.keys(changes).length === 0) {
      const unchanged = await this.getOwnedPet(ownerId, petId, true);
      return {
        message: 'تغییری برای ذخیره ارسال نشد',
        pet: this.formatPetResponse(unchanged),
      };
    }

    const result = await this.petsRepository.update(
      {
        id: petId,
        ownerId,
        ...(allowActive ? {} : { status: PetStatus.DRAFT }),
      },
      changes,
    );
    if (result.affected !== 1) {
      if (!allowActive) await this.getEditablePet(ownerId, petId);
      throw new BadRequestException('اطلاعات حیوان خانگی به‌روزرسانی نشد');
    }
    const withRelations = await this.getOwnedPet(ownerId, petId, true);

    return {
      message: 'اطلاعات ذخیره شد',
      pet: this.formatPetResponse(withRelations),
    };
  }

  async addVaccine(ownerId: string, petId: string, dto: AddVaccineDto) {
    await this.getOwnedPet(ownerId, petId);
    if (this.isFutureDate(dto.vaccineDate)) {
      throw new BadRequestException(
        'تاریخ تزریق واکسن نمی‌تواند در آینده باشد',
      );
    }
    const vaccine = this.vaccinesRepository.create({
      petId,
      vaccineName: dto.vaccineType,
      vaccineDate: dto.vaccineDate,
      nextDueDate: dto.nextDueDate ?? null,
      notes: dto.notes ?? null,
    });
    const saved = await this.vaccinesRepository.save(vaccine);
    return {
      message: 'واکسن اضافه شد',
      vaccine: {
        id: saved.id,
        vaccineName: saved.vaccineName,
        vaccineDate: saved.vaccineDate,
      },
    };
  }

  async addDocuments(
    ownerId: string,
    petId: string,
    files: Express.Multer.File[],
  ) {
    await this.getOwnedPet(ownerId, petId);

    if (!files?.length) {
      throw new BadRequestException('حداقل یک فایل باید ارسال شود');
    }

    const documents = files.map((file) =>
      this.documentsRepository.create({
        petId,
        originalName: decodeMultipartFilename(file.originalname),
        fileUrl: `/uploads/pet-documents/${file.filename}`,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      }),
    );

    const saved = await this.documentsRepository.save(documents);
    return {
      message: 'فایل‌ها با موفقیت آپلود شدند',
      documents: saved.map((doc) => ({
        id: doc.id,
        originalName: decodeMultipartFilename(doc.originalName),
        fileUrl: this.getDocumentDownloadUrl(doc),
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
      })),
    };
  }

  async getDocument(ownerId: string, petId: string, documentId: string) {
    await this.getOwnedPet(ownerId, petId);
    const document = await this.documentsRepository.findOne({
      where: { id: documentId, petId },
    });

    if (!document) {
      throw new NotFoundException('فایل یافت نشد');
    }

    return document;
  }

  /**
   * `allowUnknownCare`: an Admin may not know the health, vaccination and food
   * answers, so those stay empty instead of being guessed.
   */
  async submit(
    ownerId: string,
    petId: string,
    { allowUnknownCare = false } = {},
  ) {
    const pet = await this.getOwnedPet(ownerId, petId, true);

    if (pet.status === PetStatus.ACTIVE) {
      throw new BadRequestException('این حیوان خانگی قبلاً ثبت شده است');
    }

    this.validateReadyForSubmit(pet, allowUnknownCare);

    const query = this.petsRepository
      .createQueryBuilder()
      .update(Pet)
      .set({ status: PetStatus.ACTIVE })
      .where('"id" = :petId', { petId })
      .andWhere('"ownerId" = :ownerId', { ownerId })
      .andWhere('"status" = :draft', { draft: PetStatus.DRAFT })
      .andWhere('"name" IS NOT NULL')
      .andWhere('"type" IS NOT NULL')
      .andWhere('"gender" IS NOT NULL')
      .andWhere('("birthDate" IS NOT NULL OR "approximateAge" IS NOT NULL)')
      .andWhere('"weight" IS NOT NULL')
      .andWhere('"height" IS NOT NULL');
    if (!allowUnknownCare) {
      query
        .andWhere('"healthStatus" IS NOT NULL')
        .andWhere('"vaccinationStatus" IS NOT NULL')
        .andWhere('"foodType" IS NOT NULL')
        .andWhere('"mealsPerDay" IS NOT NULL');
    }
    const result = await query.execute();

    if (result.affected !== 1) {
      const current = await this.getOwnedPet(ownerId, petId, true);
      if (current.status === PetStatus.ACTIVE) {
        throw new BadRequestException('این حیوان خانگی قبلاً ثبت شده است');
      }
      this.validateReadyForSubmit(current, allowUnknownCare);
      throw new BadRequestException('ثبت حیوان خانگی انجام نشد');
    }
    const saved = await this.getOwnedPet(ownerId, petId, true);

    return {
      message: 'ثبت حیوان خانگی با موفقیت انجام شد',
      pet: this.formatPetResponse(saved),
    };
  }

  /**
   * Deletes a draft or a registered pet with its documents, photo and health
   * records. A pet with an upcoming appointment must have it cancelled first;
   * past reservations stay in the clinic's history without the pet link.
   */
  async deletePet(ownerId: string, petId: string) {
    const pet = await this.getOwnedPet(ownerId, petId, true);
    if (pet.status === PetStatus.ACTIVE) {
      const upcoming = await this.reservationsRepository.count({
        where: {
          petId,
          status: In([ReservationStatus.PENDING, ReservationStatus.CONFIRMED]),
          scheduledAt: MoreThanOrEqual(new Date()),
        },
      });
      if (upcoming > 0) {
        throw new ConflictException(
          'این حیوان خانگی نوبت فعال دارد؛ ابتدا نوبت‌ها را لغو کنید',
        );
      }
    }
    await this.removePet(pet);
    return {
      message:
        pet.status === PetStatus.DRAFT
          ? 'پیش‌نویس حذف شد'
          : 'حیوان خانگی حذف شد',
    };
  }

  /** Sets (or replaces) the pet's photo; the previous file is deleted. */
  async setPhoto(ownerId: string, petId: string, photoUrl: string) {
    const pet = await this.getOwnedPet(ownerId, petId);
    const previous = pet.photoUrl;
    await this.petsRepository.update(petId, { photoUrl });
    await this.removeFilesQuietly(previous ? [previous] : [], petId);
    return this.findOneByOwner(ownerId, petId);
  }

  async removePhoto(ownerId: string, petId: string) {
    const pet = await this.getOwnedPet(ownerId, petId);
    if (pet.photoUrl) {
      await this.petsRepository.update(petId, { photoUrl: null });
      await this.removeFilesQuietly([pet.photoUrl], petId);
    }
    return this.findOneByOwner(ownerId, petId);
  }

  async adminListAll(query: QueryAdminPetsDto) {
    const { qb, total } = await this.buildAdminPetsQuery(query);
    const pets = await qb
      .orderBy('pet.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getMany();
    return paginated(
      pets.map((pet) => this.toAdminListItem(pet)),
      total,
      query,
    );
  }

  async adminListAllForExport(query: QueryAdminPetsDto) {
    const { qb } = await this.buildAdminPetsQuery(query);
    const pets = await qb.orderBy('pet.createdAt', 'DESC').take(10000).getMany();
    return pets.map((pet) => this.toAdminListItem(pet));
  }

  async adminCreateFromList(ownerId: string, dto: UpdatePetDto) {
    const created = await this.adminCreate(ownerId, dto);
    const pet = await this.petsRepository.findOne({
      where: { id: created.id },
      relations: { owner: true },
    });
    if (!pet) {
      throw new NotFoundException('حیوان خانگی یافت نشد');
    }
    return this.toAdminListItem(pet);
  }

  async adminRemoveById(petId: string) {
    const pet = await this.petsRepository.findOne({
      where: { id: petId },
      relations: { documents: true },
    });
    if (!pet) {
      throw new NotFoundException('حیوان خانگی یافت نشد');
    }
    await this.removePet(pet);
  }

  async adminFindAll(userId: string, status?: PetStatus) {
    await this.assertPetOwnerExists(userId);
    const pets = await this.findAllByOwner(userId, status);
    return pets.map((pet) => this.withAdminDocumentUrls(userId, pet));
  }

  async adminFindOne(userId: string, petId: string) {
    await this.assertPetOwnerExists(userId);
    const pet = await this.findOneByOwner(userId, petId);
    return this.withAdminDocumentUrls(userId, pet);
  }

  async adminCreate(userId: string, dto: UpdatePetDto) {
    await this.assertPetOwnerExists(userId);
    const draft = await this.createDraft(userId, dto);
    try {
      const { pet } = await this.submit(userId, draft.id, {
        allowUnknownCare: true,
      });
      return this.withAdminDocumentUrls(userId, pet);
    } catch (error) {
      await this.petsRepository.delete({ id: draft.id, ownerId: userId });
      throw error;
    }
  }

  async adminUpdate(userId: string, petId: string, dto: UpdatePetDto) {
    await this.assertPetOwnerExists(userId);
    const result = await this.update(userId, petId, dto, {
      allowActive: true,
    });
    return {
      message: result.message,
      pet: this.withAdminDocumentUrls(userId, result.pet),
    };
  }

  async adminRemove(userId: string, petId: string) {
    await this.assertPetOwnerExists(userId);
    const pet = await this.getOwnedPet(userId, petId, true);
    await this.removePet(pet);
    return { message: 'حیوان خانگی حذف شد' };
  }

  async adminGetDocument(userId: string, petId: string, documentId: string) {
    await this.assertPetOwnerExists(userId);
    return this.getDocument(userId, petId, documentId);
  }

  private async removePet(pet: Pet) {
    // Read before the delete: the gallery rows cascade away with the pet.
    const images = await this.imagesRepository.find({
      where: { petId: pet.id },
    });
    await this.petsRepository.remove(pet);
    await this.removeFilesQuietly(
      [
        ...(pet.documents?.map((document) => document.fileUrl) ?? []),
        ...(pet.photoUrl ? [pet.photoUrl] : []),
        ...images.map((image) => image.url),
      ],
      pet.id,
    );
  }

  /** A leftover file is not worth failing a request that already succeeded. */
  private async removeFilesQuietly(urls: string[], petId: string) {
    if (urls.length === 0) return;
    try {
      await removeUploadUrls(urls);
    } catch (error) {
      this.logger.warn(
        `Pet ${petId}: one or more files could not be removed`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async assertPetOwnerExists(userId: string) {
    const exists = await this.usersRepository.exists({
      where: { id: userId, role: UserRole.USER },
    });
    if (!exists) {
      throw new NotFoundException('کاربر یافت نشد');
    }
  }

  private async buildAdminPetsQuery(query: QueryAdminPetsDto) {
    const qb = this.petsRepository
      .createQueryBuilder('pet')
      .leftJoinAndSelect('pet.owner', 'owner')
      .where('owner.role = :role', { role: UserRole.USER })
      .andWhere('owner.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere(
        '(pet.name ILIKE :search OR pet.breed ILIKE :search OR owner.fullName ILIKE :search OR owner.phoneNumber ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    if (query.type) {
      qb.andWhere('pet.type = :type', { type: query.type });
    }
    if (query.status) {
      qb.andWhere('pet.status = :status', { status: query.status });
    }
    if (query.ownerId) {
      qb.andWhere('pet.ownerId = :ownerId', { ownerId: query.ownerId });
    }

    const total = await qb.getCount();
    return { qb, total };
  }

  private toAdminListItem(pet: Pet): AdminPetListItemDto {
    return {
      id: pet.id,
      name: pet.name ?? null,
      type: pet.type ?? null,
      typeLabel: pet.type ? PET_TYPE_LABELS[pet.type] : null,
      breed: pet.breed ?? null,
      photoUrl: pet.photoUrl ?? null,
      status: pet.status,
      statusLabel: PET_STATUS_LABELS[pet.status],
      owner: {
        id: pet.owner.id,
        fullName: pet.owner.fullName ?? null,
        phoneNumber: pet.owner.phoneNumber,
        profilePictureUrl: pet.owner.profilePictureUrl ?? null,
      },
      createdAt: pet.createdAt,
    };
  }

  private withAdminDocumentUrls<
    T extends { id: string; documents?: { id: string; fileUrl: string }[] },
  >(userId: string, pet: T): T {
    return {
      ...pet,
      documents: pet.documents?.map((document) => ({
        ...document,
        fileUrl: `/api/v1/admin/users/${userId}/pets/${pet.id}/documents/${document.id}/download`,
      })),
    };
  }

  private async getOwnedPet(
    ownerId: string,
    petId: string,
    withRelations = false,
  ): Promise<Pet> {
    const pet = await this.petsRepository.findOne({
      where: { id: petId, ownerId },
      relations: withRelations
        ? { vaccines: true, documents: true }
        : undefined,
    });

    if (!pet) {
      throw new NotFoundException('حیوان خانگی یافت نشد');
    }
    return pet;
  }

  private async getEditablePet(ownerId: string, petId: string): Promise<Pet> {
    const pet = await this.getOwnedPet(ownerId, petId);
    if (pet.status !== PetStatus.DRAFT) {
      throw new BadRequestException(
        'فقط حیوانات خانگی در وضعیت پیش‌نویس قابل ویرایش هستند',
      );
    }
    return pet;
  }

  private validateReadyForSubmit(pet: Pet, allowUnknownCare: boolean) {
    const missing: string[] = [];

    if (!pet.name) missing.push('name');
    if (!pet.type) missing.push('type');
    if (!pet.gender) missing.push('gender');
    if (!pet.birthDate && !pet.approximateAge) {
      missing.push('birthDate or approximateAge');
    }
    if (pet.weight == null) missing.push('weight');
    if (pet.height == null) missing.push('height');
    if (!allowUnknownCare) {
      if (!pet.healthStatus) missing.push('healthStatus');
      if (!pet.vaccinationStatus) missing.push('vaccinationStatus');
      if (!pet.foodType) missing.push('foodType');
      if (!pet.mealsPerDay) missing.push('mealsPerDay');
    }

    if (missing.length) {
      throw new BadRequestException(
        `فرم کامل نیست. فیلدهای ناقص: ${missing.join(', ')}`,
      );
    }
  }

  formatPetResponse(pet: Pet) {
    return {
      id: pet.id,
      status: pet.status,
      photoUrl: pet.photoUrl,
      microchipNumber: pet.microchipNumber,
      name: pet.name,
      type: pet.type,
      typeLabel: pet.type ? PET_TYPE_LABELS[pet.type] : null,
      breed: pet.breed,
      gender: pet.gender,
      birthDate: pet.birthDate,
      approximateAge: pet.approximateAge,
      ageLabel: this.getAgeLabel(pet),
      color: pet.color,
      appearanceFeatures: pet.appearanceFeatures,
      weight: pet.weight,
      height: pet.height,
      healthStatus: pet.healthStatus,
      underlyingDiseases: pet.underlyingDiseases,
      allergies: pet.allergies,
      medications: pet.medications,
      healthNotes: pet.healthNotes,
      vaccinationStatus: pet.vaccinationStatus,
      lastDewormingDate: pet.lastDewormingDate,
      dewormingType: pet.dewormingType,
      vaccines: pet.vaccines?.filter(isGivenVaccine).map((v) => ({
        id: v.id,
        vaccineName: v.vaccineName,
        vaccineDate: v.vaccineDate,
      })),
      foodType: pet.foodType,
      foodBrand: pet.foodBrand,
      mealsPerDay: pet.mealsPerDay,
      foodSensitivities: pet.foodSensitivities,
      surgeries: pet.surgeries,
      previousDiseases: pet.previousDiseases,
      hospitalizations: pet.hospitalizations,
      additionalNotes: pet.additionalNotes,
      documents: pet.documents?.map((d) => ({
        id: d.id,
        originalName: decodeMultipartFilename(d.originalName),
        fileUrl: this.getDocumentDownloadUrl(d),
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
      })),
      createdAt: pet.createdAt,
      updatedAt: pet.updatedAt,
    };
  }

  private getAgeLabel(pet: Pet): string | null {
    if (pet.birthDate) {
      const birth = new Date(pet.birthDate);
      const now = new Date();
      const months =
        (now.getFullYear() - birth.getFullYear()) * 12 +
        (now.getMonth() - birth.getMonth());
      if (months < 12) return `${Math.max(0, months)} ماه`;
      const years = Math.floor(months / 12);
      return `${years} سال`;
    }
    if (pet.approximateAge) {
      return APPROXIMATE_AGE_LABELS[pet.approximateAge];
    }
    return null;
  }

  private isFutureDate(value: string): boolean {
    const date = new Date(`${value}T00:00:00.000Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    return date > today;
  }

  private getDocumentDownloadUrl(document: PetDocument): string {
    return `/api/v1/pets/${document.petId}/documents/${document.id}/download`;
  }
}
