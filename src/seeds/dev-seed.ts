/**
 * Development seed: clinics, vets, services, hours, gallery images, approved
 * reviews, demo/reviewer pets with weight/vaccine/med/event history,
 * reservations, support conversations for Admin Messages, support tickets
 * and FAQ for Admin Help, so every owner-app / admin screen (including charts)
 * has real API data.
 * Idempotent (fixed ids, ON CONFLICT DO NOTHING).
 *
 *   npm run seed:dev                      # from source (needs DB access)
 *   docker exec petzi-backend-api-1 node dist/seeds/dev-seed.js
 *   npm run seed:fill-pets                # enrich ALL active pets in the DB
 *
 * Demo owner login: 09120000000 (OTP is logged by the mock SMS provider).
 * With NODE_ENV=production it needs DEMO_DATA=true.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { QueryRunner } from 'typeorm';
import { AppDataSource } from '../config/data-source.js';
import { assertDemoDataAllowed } from './seed-guard.js';
import { DEMO_RECORDS, writeDemoRecordFiles } from './demo-patient-records.js';
import { DEFAULT_ROLES } from '../modules/clinic-panel/clinic-panel.constants.js';
import { buildReport } from '../modules/reports/report-builders.js';
import {
  REPORT_TYPES,
  ReportType,
} from '../modules/reports/report.constants.js';

assertDemoDataAllowed('dev-seed');

const id = (group: number, n: number) =>
  `5eed0000-0000-4000-8${group.toString().padStart(3, '0')}-${n.toString().padStart(12, '0')}`;

const ASSETS = join(import.meta.dirname, 'assets');
const UPLOADS = join(process.cwd(), 'uploads');

/** Copies a seed image into an uploads folder and returns its public URL. */
function upload(
  file: string,
  folder:
    | 'clinic-media'
    | 'profile-pictures'
    | 'pet-photos'
    | 'pet-gallery'
    | 'pet-documents',
) {
  const source = join(ASSETS, file);
  if (!existsSync(source)) return null;
  const dir = join(UPLOADS, folder);
  mkdirSync(dir, { recursive: true });
  const name = `seed-${file}`;
  copyFileSync(source, join(dir, name));
  return `/uploads/${folder}/${name}`;
}

async function insert(
  runner: QueryRunner,
  table: string,
  rows: Record<string, unknown>[],
  conflict = '"id"',
) {
  for (const row of rows) {
    const columns = Object.keys(row);
    await runner.query(
      `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
       ON CONFLICT (${conflict}) DO NOTHING`,
      Object.values(row),
    );
  }
}

const days = (n: number, hour = 10) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  d.setUTCHours(hour - 3, 30, 0, 0); // Tehran ≈ UTC+3:30
  return d.toISOString();
};

async function main() {
  await AppDataSource.initialize();
  const runner = AppDataSource.createQueryRunner();
  await runner.startTransaction();
  try {
    const now = new Date().toISOString();

    // ---- people ----
    const owner = id(1, 1);
    const reviewers = [id(1, 2), id(1, 3), id(1, 4)];
    const clinicUsers = [id(2, 1), id(2, 2)];
    const vets = [id(3, 1), id(3, 2), id(3, 3), id(3, 4)];
    const vetPhoto = upload('vet-hero.png', 'profile-pictures');
    const reviewerPhoto = upload('reviewer.png', 'profile-pictures');

    const user = (
      uid: string,
      phone: string,
      fullName: string,
      role: string,
      profilePictureUrl: string | null = null,
    ) => ({
      id: uid,
      phoneNumber: phone,
      fullName,
      role,
      profilePictureUrl,
      isPhoneVerified: true,
      isEmailVerified: false,
      notificationPreferences: '{}',
      twoFactorEnabled: false,
      tokenVersion: 0,
      isSuspended: false,
      createdAt: now,
      updatedAt: now,
    });
    await insert(runner, 'users', [
      user(owner, '09120000000', 'کاربر نمونه', 'user'),
      user(reviewers[0], '09120000002', 'نگار حسینی', 'user', reviewerPhoto),
      user(reviewers[1], '09120000003', 'امیر جعفری', 'user'),
      user(reviewers[2], '09120000004', 'الهام صادقی', 'user'),
      user(clinicUsers[0], '09120000010', 'کلینیک دامپزشکی آوا', 'clinic'),
      user(clinicUsers[1], '09120000011', 'بیمارستان دامپزشکی مهر', 'clinic'),
      user(vets[0], '09120000020', 'دکتر سارا احمدی', 'vet', vetPhoto),
      user(vets[1], '09120000021', 'دکتر علی رضایی', 'vet'),
      user(vets[2], '09120000022', 'دکتر مریم کریمی', 'vet'),
      user(vets[3], '09120000023', 'دکتر نیما موسوی', 'vet'),
    ]);

    // Default addresses for pet owners — province-of-origin for Admin «توزیع کاربران».
    await insert(runner, 'addresses', [
      {
        id: id(1, 101),
        userId: owner,
        title: 'خانه',
        city: 'تهران',
        full_address: 'تهران، خیابان ولیعصر',
        latitude: 35.7575,
        longitude: 51.41,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(1, 102),
        userId: reviewers[0],
        title: 'منزل',
        city: 'رشت',
        full_address: 'رشت، میدان شهرداری',
        latitude: 37.2808,
        longitude: 49.5832,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(1, 103),
        userId: reviewers[1],
        title: 'خانه',
        city: 'ساری',
        full_address: 'ساری، خیابان انقلاب',
        latitude: 36.5633,
        longitude: 53.0601,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(1, 104),
        userId: reviewers[2],
        title: 'منزل',
        city: 'مشهد',
        full_address: 'مشهد، بلوار وکیل‌آباد',
        latitude: 36.2972,
        longitude: 59.6067,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // ---- clinics ----
    const cover = upload('hero.png', 'clinic-media');
    await insert(
      runner,
      'clinics',
      [
        {
          userId: clinicUsers[0],
          name: 'کلینیک دامپزشکی آوا',
          type: 'clinic',
          about:
            'کلینیک آوا با تیمی از دامپزشکان باتجربه، خدمات معاینه، واکسیناسیون، جراحی‌های سرپایی و مراقبت‌های دوره‌ای را برای سگ، گربه، پرندگان و جوندگان ارائه می‌دهد.',
          phone: '01333334444',
          province: 'گیلان',
          city: 'رشت',
          address: 'رشت، بلوار دیلمان، نبش کوچه ۱۲',
          latitude: 37.2808,
          longitude: 49.5832,
          coverImageUrl: cover,
          acceptsOnlineBooking: true,
          isListedInSearch: true,
          verificationStatus: 'approved',
          activityStatus: 'active',
          createdAt: now,
          updatedAt: now,
        },
        {
          userId: clinicUsers[1],
          name: 'بیمارستان دامپزشکی مهر',
          type: 'hospital',
          about:
            'بیمارستان شبانه‌روزی مهر با بخش اورژانس، تصویربرداری و آزمایشگاه، آماده پذیرش موارد حاد و جراحی‌های تخصصی است.',
          phone: '02188889999',
          province: 'تهران',
          city: 'تهران',
          address: 'تهران، خیابان شریعتی، بالاتر از پل صدر',
          latitude: 35.7741,
          longitude: 51.4387,
          acceptsOnlineBooking: true,
          isListedInSearch: true,
          verificationStatus: 'approved',
          activityStatus: 'active',
          createdAt: now,
          updatedAt: now,
        },
      ],
      '"userId"',
    );
    const gallery = [
      ['hero.png', 'نمای ورودی کلینیک', 'exterior'],
      ['gallery-1.png', 'سالن انتظار', 'interior'],
      ['gallery-3.png', 'اتاق معاینه', 'equipment'],
      ['gallery-4.png', 'تیم دامپزشکی', 'staff'],
    ] as const;
    await insert(
      runner,
      'clinic_images',
      gallery.flatMap(([file, title, category], i) => {
        const fileUrl = upload(file, 'clinic-media');
        return fileUrl
          ? [
              {
                id: id(4, i + 1),
                clinicId: clinicUsers[0],
                title,
                category,
                fileUrl,
              },
            ]
          : [];
      }),
    );
    const clinicServices: [string, string, string, number, number][] = [
      [clinicUsers[0], 'معاینه عمومی', 'checkup', 250_000, 30],
      [clinicUsers[0], 'واکسیناسیون', 'vaccine', 180_000, 20],
      [clinicUsers[0], 'آزمایش خون', 'lab', 420_000, 20],
      [clinicUsers[0], 'چکاپ کامل', 'checkup', 650_000, 45],
      [clinicUsers[1], 'ویزیت اورژانس', 'emergency', 500_000, 30],
      [clinicUsers[1], 'سونوگرافی', 'imaging', 900_000, 30],
      [clinicUsers[1], 'جراحی عقیم‌سازی', 'surgery', 3_500_000, 90],
    ];
    await insert(
      runner,
      'clinic_services',
      clinicServices.map(
        ([clinicId, name, category, basePrice, durationMinutes], i) => ({
          id: id(5, i + 1),
          clinicId,
          name,
          category,
          basePrice,
          durationMinutes,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        }),
      ),
    );
    // Saturday (0) … Thursday (5) open; Friday (6) closed.
    await insert(
      runner,
      'clinic_working_hours',
      clinicUsers.flatMap((clinicId, c) =>
        [0, 1, 2, 3, 4, 5].map((day) => ({
          id: id(6, c * 10 + day + 1),
          clinicId,
          dayOfWeek: day,
          isActive: true,
          morningEnabled: true,
          morningStart: '09:00',
          morningEnd: '13:00',
          eveningEnabled: true,
          eveningStart: '16:00',
          eveningEnd: '20:00',
        })),
      ),
    );

    // ---- vets ----
    const profile = (
      userId: string,
      council: string,
      city: string,
      specialty: string,
      graduationYear: number,
      bio: string,
      clinicId: string | null,
    ) => ({
      userId,
      medicalCouncilNumber: council,
      city,
      primarySpecialty: specialty,
      subSpecialties: '{}',
      languages: '{فارسی}',
      highestDegree: 'دکترای عمومی دامپزشکی',
      university: 'دانشگاه تهران',
      graduationYear,
      bio,
      clinicId,
      verificationStatus: 'approved',
      collaborationStatus: 'active',
      createdAt: now,
      updatedAt: now,
    });
    await insert(
      runner,
      'vet_profiles',
      [
        profile(
          vets[0],
          '124456',
          'رشت',
          'داخلی دام کوچک',
          2012,
          'متخصص بیماری‌های داخلی سگ و گربه با تمرکز بر مراقبت‌های پیشگیرانه و تغذیه.',
          clinicUsers[0],
        ),
        profile(
          vets[1],
          '138902',
          'رشت',
          'جراحی',
          2015,
          'جراح دام کوچک؛ جراحی‌های بافت نرم و ارتوپدی.',
          clinicUsers[0],
        ),
        profile(
          vets[2],
          '145571',
          'تهران',
          'پوست',
          2010,
          'درمان بیماری‌های پوستی و آلرژی در حیوانات خانگی.',
          clinicUsers[1],
        ),
        profile(
          vets[3],
          '150238',
          'تهران',
          'دندانپزشکی',
          2018,
          'جرم‌گیری، کشیدن دندان و مراقبت دهان و دندان.',
          null,
        ),
      ],
      '"userId"',
    );
    // Vets 1–3 use their clinic's services; vet 4 (independent) has its own.
    await insert(
      runner,
      'vet_services',
      [
        ['ویزیت و معاینه دندان', 'checkup', 300_000, 30],
        ['جرم‌گیری', 'dental', 1_200_000, 60],
      ].map(([name, category, basePrice, durationMinutes], i) => ({
        id: id(7, i + 1),
        vetId: vets[3],
        name,
        category,
        basePrice,
        durationMinutes,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })),
    );
    await insert(
      runner,
      'vet_working_hours',
      vets.flatMap((vetId, v) =>
        [0, 1, 2, 3, 4].map((day) => ({
          id: id(8, v * 10 + day + 1),
          vetId,
          dayOfWeek: day,
          isActive: true,
          morningEnabled: true,
          morningStart: '09:00',
          morningEnd: '13:00',
          eveningEnabled: v % 2 === 0,
          eveningStart: v % 2 === 0 ? '16:00' : null,
          eveningEnd: v % 2 === 0 ? '19:00' : null,
        })),
      ),
    );

    // ---- demo owner + reviewer pets ----
    const pets = [
      id(9, 1),
      id(9, 2),
      id(9, 3),
      id(9, 4),
      id(9, 5),
      id(9, 6),
      id(9, 7),
      id(9, 8),
    ];
    const ymd = (daysAgo: number) => {
      const d = new Date();
      d.setUTCHours(12, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() - daysAgo);
      return d.toISOString().slice(0, 10);
    };
    const petRow = (
      n: number,
      ownerId: string,
      name: string,
      type: string,
      breed: string,
      gender: string,
      birthDate: string,
      weight: number,
      height: number,
      healthStatus: string,
      vaccinationStatus: string,
      allergies: string,
      underlyingDiseases: string,
      foodType: string,
      foodBrand: string,
      mealsPerDay: string,
    ) => ({
      id: pets[n],
      ownerId,
      status: 'active',
      name,
      type,
      breed,
      gender,
      birthDate,
      weight,
      height,
      healthStatus,
      vaccinationStatus,
      allergies,
      underlyingDiseases,
      medications: 'None',
      healthNotes: null,
      foodType,
      foodBrand,
      mealsPerDay,
      foodSensitivities: 'None',
      lastDewormingDate: ymd(45 + n * 7),
      dewormingType: 'خوراکی',
      createdAt: now,
      updatedAt: now,
    });
    await insert(runner, 'pets', [
      petRow(0, owner, 'پیشی', 'cat', 'پرشین', 'female', '2022-03-10', 4.2, 24, 'excellent', 'complete', 'ندارد', 'ندارد', 'dry', 'رویال کنین', '2'),
      petRow(1, owner, 'رکس', 'dog', 'ژرمن شپرد', 'male', '2020-07-01', 31, 62, 'good', 'in_progress', 'حساسیت به گرده', 'درماتیت خفیف', 'mixed', 'هیلز', '2'),
      petRow(2, reviewers[0], 'میشو', 'cat', 'دشمیر', 'female', '2021-11-02', 4.5, 23, 'good', 'complete', 'پنی‌سیلین', 'عفونت گوش مزمن', 'wet', 'ویسکاس', '3'),
      petRow(3, reviewers[1], 'لونا', 'dog', 'پودل', 'female', '2019-05-18', 7.5, 35, 'excellent', 'complete', 'ندارد', 'ندارد', 'dry', 'اکنون', '2'),
      petRow(4, reviewers[2], 'تدی', 'dog', 'گلدن رتریور', 'male', '2018-09-09', 29, 56, 'average', 'in_progress', 'غذای حاوی سویا', 'دیسپلازی خفیف لگن', 'homemade', 'غذای خانگی', '2'),
      petRow(5, owner, 'کوکی', 'rabbit', 'لوپ', 'female', '2023-01-15', 1.8, 18, 'good', 'complete', 'ندارد', 'ندارد', 'mixed', 'ورسل‌لاگا', '3'),
      petRow(6, reviewers[0], 'زرد', 'bird', 'کاکادو', 'male', '2021-04-22', 0.42, 35, 'good', 'complete', 'ندارد', 'ندارد', 'mixed', 'ورسل‌لاگا', 'more'),
      petRow(7, reviewers[1], 'سیمبا', 'cat', 'اسکاتیش', 'male', '2022-08-08', 5.1, 26, 'needs_checkup', 'none', 'گرده گل', 'آسم گربه‌ای مشکوک', 'dry', 'پروی‌پلن', '2'),
    ]);

    // Weight histories (charts) — varied curves across ~11 months.
    const weightCurve = (pet: number, base: number, kind: 'rise' | 'fall' | 'stable' | 'dip' | 'peak') => {
      const count = 10;
      const rows = [];
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const daysAgo = Math.round(330 * (1 - t));
        let factor = 1;
        if (kind === 'rise') factor = 0.9 + 0.18 * t;
        else if (kind === 'fall') factor = 1.12 - 0.16 * t;
        else if (kind === 'stable') factor = 1 + Math.sin(t * Math.PI * 4) * 0.03;
        else if (kind === 'dip') factor = 1 - 0.12 * Math.sin(t * Math.PI);
        else factor = 0.95 + 0.18 * Math.sin(t * Math.PI);
        rows.push({
          id: id(14, pet * 20 + i + 1),
          petId: pets[pet],
          weightKg: Math.max(0.05, Math.round(base * factor * 100) / 100),
          measuredAt: ymd(daysAgo),
          note: i === count - 1 ? 'آخرین اندازه‌گیری' : null,
          createdAt: now,
        });
      }
      return rows;
    };
    await insert(runner, 'pet_weights', [
      ...weightCurve(0, 4.2, 'stable'),
      ...weightCurve(1, 31, 'fall'),
      ...weightCurve(2, 4.5, 'rise'),
      ...weightCurve(3, 7.5, 'dip'),
      ...weightCurve(4, 29, 'peak'),
      ...weightCurve(5, 1.8, 'stable'),
      ...weightCurve(6, 0.42, 'rise'),
      ...weightCurve(7, 5.1, 'dip'),
    ]);

    await insert(runner, 'pet_vaccines', [
      { id: id(15, 1), petId: pets[0], vaccineName: 'سه‌گانه گربه', vaccineDate: ymd(200), nextDueDate: ymd(-165), notes: 'نوبت سالانه', createdAt: now },
      { id: id(15, 2), petId: pets[0], vaccineName: 'هاری', vaccineDate: ymd(200), nextDueDate: ymd(-165), notes: null, createdAt: now },
      { id: id(15, 3), petId: pets[1], vaccineName: 'DHPP', vaccineDate: ymd(90), nextDueDate: ymd(-5), notes: 'بوستر به‌زودی', createdAt: now },
      { id: id(15, 4), petId: pets[1], vaccineName: 'هاری', vaccineDate: ymd(400), nextDueDate: ymd(20), notes: 'عقب‌افتاده', createdAt: now },
      { id: id(15, 5), petId: pets[2], vaccineName: 'سه‌گانه گربه', vaccineDate: ymd(120), nextDueDate: ymd(-245), notes: null, createdAt: now },
      { id: id(15, 6), petId: pets[3], vaccineName: 'DHPP', vaccineDate: ymd(180), nextDueDate: ymd(-185), notes: null, createdAt: now },
      { id: id(15, 7), petId: pets[4], vaccineName: 'هاری', vaccineDate: ymd(400), nextDueDate: ymd(10), notes: 'نیاز به تمدید', createdAt: now },
      { id: id(15, 8), petId: pets[5], vaccineName: 'Myxo-RHD', vaccineDate: ymd(150), nextDueDate: ymd(-215), notes: null, createdAt: now },
      { id: id(15, 9), petId: pets[7], vaccineName: 'سه‌گانه گربه', vaccineDate: ymd(10), nextDueDate: ymd(-20), notes: 'شروع دوره', createdAt: now },
    ]);

    await insert(runner, 'pet_medications', [
      { id: id(16, 1), petId: pets[1], name: 'آتوپیکا', dosage: '۵۰ میلی‌گرم', frequency: 'روزانه یک عدد', startDate: ymd(45), endDate: null, notes: null, isActive: true, createdAt: now, updatedAt: now },
      { id: id(16, 2), petId: pets[2], name: 'اوتوماکس', dosage: '۲ قطره', frequency: 'دو بار در روز', startDate: ymd(14), endDate: ymd(-1), notes: null, isActive: true, createdAt: now, updatedAt: now },
      { id: id(16, 3), petId: pets[4], name: 'گلوکوزامین', dosage: '۵۰۰ میلی‌گرم', frequency: 'روزانه', startDate: ymd(120), endDate: null, notes: null, isActive: true, createdAt: now, updatedAt: now },
      { id: id(16, 4), petId: pets[7], name: 'فلوتیکازون', dosage: '۱ پاف', frequency: 'دو بار در روز', startDate: ymd(21), endDate: null, notes: null, isActive: true, createdAt: now, updatedAt: now },
    ]);

    await insert(runner, 'pet_events', [
      { id: id(17, 1), petId: pets[0], type: 'grooming', title: 'آرایش و کوتاهی ناخن', note: null, eventAt: days(-20), createdAt: now, updatedAt: now },
      { id: id(17, 2), petId: pets[1], type: 'vet_visit', title: 'معاینه پوست', note: 'بهبود نسبی', eventAt: days(-30), createdAt: now, updatedAt: now },
      { id: id(17, 3), petId: pets[2], type: 'illness', title: 'عفونت گوش', note: 'شروع درمان', eventAt: days(-14), createdAt: now, updatedAt: now },
      { id: id(17, 4), petId: pets[3], type: 'training', title: 'کلاس اطاعت‌پذیری', note: null, eventAt: days(-12), createdAt: now, updatedAt: now },
      { id: id(17, 5), petId: pets[4], type: 'injury', title: 'کشیدگی خفیف پا', note: 'استراحت یک هفته', eventAt: days(-45), createdAt: now, updatedAt: now },
      { id: id(17, 6), petId: pets[5], type: 'grooming', title: 'کوتاهی ناخن', note: null, eventAt: days(-18), createdAt: now, updatedAt: now },
      { id: id(17, 7), petId: pets[6], type: 'vet_visit', title: 'معاینه پر و پوست', note: null, eventAt: days(-80), createdAt: now, updatedAt: now },
      { id: id(17, 8), petId: pets[7], type: 'illness', title: 'سرفه شبانه', note: null, eventAt: days(-25), createdAt: now, updatedAt: now },
    ]);

    await insert(runner, 'pet_surgeries', [
      { id: id(18, 1), petId: pets[3], name: 'عقیم‌سازی', surgeryDate: ymd(900), vetName: 'دکتر سارا احمدی', clinicName: 'کلینیک دامپزشکی آوا', notes: null, status: 'done', createdAt: now, updatedAt: now },
      { id: id(18, 2), petId: pets[4], name: 'جراحی دندان', surgeryDate: ymd(200), vetName: 'دکتر نیما موسوی', clinicName: 'مطب خصوصی', notes: null, status: 'done', createdAt: now, updatedAt: now },
    ]);
    const reservation = (
      n: number,
      vet: number,
      pet: number,
      serviceName: string,
      price: number,
      at: string,
      status: string,
      clinic: string | null,
      extras: Record<string, unknown> = {},
    ) => ({
      id: id(10, n),
      ownerId: owner,
      petId: pets[pet],
      vetId: vets[vet],
      clinicId: clinic,
      serviceName,
      scheduledAt: at,
      durationMinutes: 30,
      status,
      price,
      createdAt: now,
      updatedAt: now,
      ...extras,
    });
    const reservations = [
      // Two completed visits with vet 1: the older one is reviewed, the newer one isn't (review flow).
      reservation(1, 0, 0, 'معاینه عمومی', 250_000, days(-60), 'completed', clinicUsers[0], {
        serviceDescription: 'بررسی سلامت عمومی و واکسیناسیون',
        clinicNote: 'وضعیت عمومی خوب است.\nواکسن سالانه هاری تزریق شد.',
      }),
      reservation(2, 0, 0, 'واکسیناسیون', 180_000, days(-14), 'completed', clinicUsers[0]),
      reservation(3, 2, 1, 'ویزیت اورژانس', 500_000, days(-30), 'completed', clinicUsers[1]),
      reservation(4, 3, 1, 'جرم‌گیری', 1_200_000, days(-90), 'cancelled', null, {
        cancelReason: 'لغو توسط صاحب پت',
      }),
      // Upcoming, unpaid (payment flow).
      reservation(5, 1, 1, 'معاینه عمومی', 250_000, days(3), 'confirmed', clinicUsers[0], {
        serviceDescription: 'معاینه دوره‌ای',
      }),
      // Pending — admin «نیازمند اقدام» + today slot for Reservation Management stats.
      reservation(6, 0, 0, 'ویزیت عمومی', 450_000, days(0), 'pending', clinicUsers[0], {
        serviceDescription: 'بررسی سلامت عمومی و واکسیناسیون',
      }),
      reservation(7, 1, 1, 'واکسیناسیون', 180_000, days(5), 'pending', clinicUsers[0]),
    ];
    await insert(runner, 'reservations', reservations);
    await insert(
      runner,
      'reservation_events',
      reservations.map((r, i) => ({
        id: id(11, i + 1),
        reservationId: r.id,
        type: 'created',
        message: 'رزرو توسط صاحب پت ثبت شد',
        actorId: owner,
      })),
    );

    // Admin Payment Management: sample payments across statuses for list/stats/tabs.
    const paymentRow = (
      n: number,
      reservationId: string,
      amount: number,
      status: string,
      paidAt: string | null,
      extras: Record<string, unknown> = {},
    ) => ({
      id: id(19, n),
      userId: owner,
      reservationId,
      purpose: 'reservation',
      amount,
      discount: 0,
      gatewayFee: 0,
      finalAmount: amount,
      method: 'online',
      gateway: 'zarinpal',
      status,
      gatewayReference:
        status === 'success' || status === 'refunded' ? `ZP-${300000 + n}` : null,
      rrn: status === 'success' || status === 'refunded' ? `RRN-${400000 + n}` : null,
      isSettled: status === 'success',
      paidAt,
      refundedAmount: 0,
      // pg jsonb params need JSON text when inserted via raw SQL.
      timeline: JSON.stringify(
        status === 'success'
          ? [{ at: paidAt, message: 'پرداخت موفق' }]
          : status === 'pending'
            ? [{ at: now, message: 'در انتظار پرداخت' }]
            : status === 'failed'
              ? [{ at: now, message: 'پرداخت ناموفق' }]
              : status === 'refunded'
                ? [
                    { at: paidAt, message: 'پرداخت موفق' },
                    { at: now, message: 'بازگشت وجه' },
                  ]
                : [],
      ),
      createdAt: now,
      updatedAt: now,
      ...extras,
    });
    await insert(runner, 'payments', [
      paymentRow(1, id(10, 1), 250_000, 'success', days(-60)),
      paymentRow(2, id(10, 2), 180_000, 'success', days(-14)),
      paymentRow(3, id(10, 3), 500_000, 'success', days(-30)),
      paymentRow(4, id(10, 5), 250_000, 'pending', null),
      paymentRow(5, id(10, 6), 450_000, 'pending', null),
      // Failed + refunded for Payment Management tabs/stats (Figma «ناموفق» / «نیازمند بررسی»).
      paymentRow(6, id(10, 4), 1_200_000, 'failed', null),
      paymentRow(7, id(10, 1), 250_000, 'refunded', days(-55), {
        refundedAmount: 250_000,
        refundedAt: days(-50),
        refundReason: 'لغو توسط کلینیک',
        isSettled: false,
      }),
    ]);

    // ---- premium plans (Admin Premium Plans page) ----
    const planBase = id(20, 1);
    const planStandard = id(20, 2);
    const planPro = id(20, 3);
    const featureCatalog = {
      reservations5: '۵ رزرو در ماه',
      reservations20: '۲۰ رزرو در ماه',
      reservationsUnlimited: 'رزرو نامحدود ماهانه',
      vetProfile: 'دسترسی به پروفایل دامپزشک',
      supportNormal: 'پشتیبانی عادی (تیکت)',
      supportPriority: 'پشتیبانی اولویت‌دار',
      support247: 'پشتیبانی اختصاصی ۲۴/۷',
      history: 'مشاهده سابقه پزشکی پت',
      discount10: '۱۰٪ تخفیف خدمات کلینیک',
      discount20: '۲۰٪ تخفیف خدمات کلینیک',
      reports: 'گزارش‌های پیشرفته',
      notifications: 'اعلان‌های هوشمند و پیامکی',
      consult: 'مشاوره آنلاین مستقیم',
    };
    await insert(runner, 'premium_plans', [
      {
        id: planBase,
        name: 'پلن پایه',
        description: 'شروع ساده برای صاحبان یک پت با دسترسی‌های ضروری',
        isActive: true,
        color: '#3B82F6',
        icon: 'shield-check',
        badge: null,
        basePrice: 199_000,
        periods: JSON.stringify([
          { months: 1, discountPercent: 0 },
          { months: 3, discountPercent: 5 },
          { months: 12, discountPercent: 10 },
        ]),
        features: JSON.stringify([
          featureCatalog.reservations5,
          featureCatalog.vetProfile,
          featureCatalog.supportNormal,
        ]),
        sortOrder: 0,
        adminNotes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: planStandard,
        name: 'پلن استاندارد',
        description:
          'مناسب برای کلینیک‌های پررفت‌وآمد و صاحبان چند حیوان خانگی با دسترسی‌های متوسط',
        isActive: true,
        color: '#8E59D9',
        icon: 'star',
        badge: 'محبوب‌ترین',
        basePrice: 499_000,
        periods: JSON.stringify([
          { months: 1, discountPercent: 0 },
          { months: 3, discountPercent: 7 },
          { months: 12, discountPercent: 16 },
        ]),
        features: JSON.stringify([
          featureCatalog.reservations20,
          featureCatalog.vetProfile,
          featureCatalog.supportPriority,
          featureCatalog.history,
          featureCatalog.discount10,
          featureCatalog.notifications,
        ]),
        sortOrder: 1,
        adminNotes:
          'نیاز به بازنگری قیمت سه‌ماهه در کمپین زمستانه سال آینده وجود دارد.',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: planPro,
        name: 'پلن حرفه‌ای',
        description: 'دسترسی کامل برای تیم‌ها و صاحبان چند پت با پشتیبانی اختصاصی',
        isActive: true,
        color: '#F79009',
        icon: 'crown',
        badge: null,
        basePrice: 1_249_000,
        periods: JSON.stringify([
          { months: 1, discountPercent: 0 },
          { months: 3, discountPercent: 10 },
          { months: 12, discountPercent: 20 },
        ]),
        features: JSON.stringify([
          featureCatalog.reservationsUnlimited,
          featureCatalog.vetProfile,
          featureCatalog.support247,
          featureCatalog.history,
          featureCatalog.discount20,
          featureCatalog.reports,
          featureCatalog.notifications,
          featureCatalog.consult,
        ]),
        sortOrder: 2,
        adminNotes: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Active + ended subscriptions so overview KPIs and plan stats are non-zero.
    await insert(runner, 'subscriptions', [
      {
        id: id(21, 1),
        userId: owner,
        plan: 'monthly',
        status: 'active',
        planId: planStandard,
        startedAt: days(-120),
        expiresAt: days(60),
        cancelledAt: null,
        cancelReason: null,
        createdAt: days(-120),
        updatedAt: now,
      },
      {
        id: id(21, 2),
        userId: reviewers[0],
        plan: 'monthly',
        status: 'active',
        planId: planStandard,
        startedAt: days(-45),
        expiresAt: days(15),
        cancelledAt: null,
        cancelReason: null,
        createdAt: days(-45),
        updatedAt: now,
      },
      {
        id: id(21, 3),
        userId: reviewers[1],
        plan: 'yearly',
        status: 'active',
        planId: planPro,
        startedAt: days(-200),
        expiresAt: days(165),
        cancelledAt: null,
        cancelReason: null,
        createdAt: days(-200),
        updatedAt: now,
      },
      {
        id: id(21, 4),
        userId: reviewers[2],
        plan: 'monthly',
        status: 'active',
        planId: planBase,
        startedAt: days(-20),
        expiresAt: days(10),
        cancelledAt: null,
        cancelReason: null,
        createdAt: days(-20),
        updatedAt: now,
      },
      // Ended then renewed (owner had a prior standard sub) — feeds renewal rate.
      {
        id: id(21, 5),
        userId: owner,
        plan: 'monthly',
        status: 'inactive',
        planId: planStandard,
        startedAt: days(-200),
        expiresAt: days(-110),
        cancelledAt: days(-115),
        cancelReason: 'تمدید با دوره جدید',
        createdAt: days(-200),
        updatedAt: days(-110),
      },
      {
        id: id(21, 6),
        userId: reviewers[1],
        plan: 'monthly',
        status: 'inactive',
        planId: planBase,
        startedAt: days(-90),
        expiresAt: days(-25),
        cancelledAt: days(-28),
        cancelReason: 'عدم تمدید',
        createdAt: days(-90),
        updatedAt: days(-25),
      },
    ]);

    await insert(runner, 'payments', [
      {
        id: id(19, 8),
        userId: owner,
        reservationId: null,
        planId: planStandard,
        planMonths: 1,
        purpose: 'subscription',
        amount: 499_000,
        discount: 0,
        gatewayFee: 0,
        finalAmount: 499_000,
        method: 'online',
        gateway: 'zarinpal',
        status: 'success',
        gatewayReference: 'ZP-SUB-8',
        rrn: 'RRN-SUB-8',
        isSettled: true,
        paidAt: days(-20),
        refundedAmount: 0,
        timeline: JSON.stringify([{ at: days(-20), message: 'خرید اشتراک' }]),
        createdAt: days(-20),
        updatedAt: now,
      },
      {
        id: id(19, 9),
        userId: reviewers[0],
        reservationId: null,
        planId: planStandard,
        planMonths: 3,
        purpose: 'subscription',
        amount: 1_399_000,
        discount: 98_000,
        gatewayFee: 0,
        finalAmount: 1_301_000,
        method: 'online',
        gateway: 'zarinpal',
        status: 'success',
        gatewayReference: 'ZP-SUB-9',
        rrn: 'RRN-SUB-9',
        isSettled: true,
        paidAt: days(-40),
        refundedAmount: 0,
        timeline: JSON.stringify([{ at: days(-40), message: 'خرید اشتراک' }]),
        createdAt: days(-40),
        updatedAt: now,
      },
      {
        id: id(19, 10),
        userId: reviewers[1],
        reservationId: null,
        planId: planPro,
        planMonths: 12,
        purpose: 'subscription',
        amount: 12_000_000,
        discount: 2_400_000,
        gatewayFee: 0,
        finalAmount: 9_600_000,
        method: 'online',
        gateway: 'zarinpal',
        status: 'success',
        gatewayReference: 'ZP-SUB-10',
        rrn: 'RRN-SUB-10',
        isSettled: true,
        paidAt: days(-10),
        refundedAmount: 0,
        timeline: JSON.stringify([{ at: days(-10), message: 'خرید اشتراک' }]),
        createdAt: days(-10),
        updatedAt: now,
      },
    ]);

    // ---- support conversations (Admin Messages inbox) ----
    const adminSender = '5eed0000-0000-4000-8001-000000000097';
    type SeedChat = {
      id: string;
      userId: string;
      unreadByAdmin: number;
      messages: Array<{ role: 'admin' | 'user'; body: string; minutesAgo: number }>;
    };
    const conversations: SeedChat[] = [
      {
        id: id(20, 1),
        userId: owner,
        unreadByAdmin: 1,
        messages: [
          {
            role: 'user',
            body: 'سلام وقت بخیر. من برای گربه‌ام می‌خواستم نوبت واکسن سالانه بگیرم. لطفاً راهنمایی کنید چه زمانی امکان پذیر است؟',
            minutesAgo: 90,
          },
          {
            role: 'admin',
            body: 'سلام وقت شما بخیر. بله حتماً، برای نوبت واکسن می‌توانید از بین تاریخ‌های موجود در اپ انتخاب کنید.',
            minutesAgo: 60,
          },
          {
            role: 'user',
            body: 'دوشنبه ساعت ۱۴:۰۰ عالیه. ممنون.',
            minutesAgo: 30,
          },
          {
            role: 'admin',
            body: 'نوبت شما ثبت شد. قبل از مراجعه لطفاً ۲ ساعت ناشتا باشند.',
            minutesAgo: 15,
          },
          {
            role: 'user',
            body: 'سلام. برای نوبت واکسن می‌خواستم...',
            minutesAgo: 5,
          },
        ],
      },
      {
        id: id(20, 2),
        userId: reviewers[1],
        unreadByAdmin: 1,
        messages: [
          {
            role: 'user',
            body: 'لطفاً درباره هزینه‌ها راهنمایی کنید.',
            minutesAgo: 120,
          },
        ],
      },
      {
        id: id(20, 3),
        userId: clinicUsers[0],
        unreadByAdmin: 0,
        messages: [
          {
            role: 'user',
            body: 'درخواست همکاری در بخش خدمات',
            minutesAgo: 1_440,
          },
          {
            role: 'admin',
            body: 'سلام، درخواست شما دریافت شد. همکاران ما به‌زودی تماس می‌گیرند.',
            minutesAgo: 1_400,
          },
        ],
      },
      {
        id: id(20, 4),
        userId: vets[0],
        unreadByAdmin: 0,
        messages: [
          {
            role: 'user',
            body: 'در مورد بیمار جدید سوال دارم.',
            minutesAgo: 2_880,
          },
          {
            role: 'admin',
            body: 'سلام دکتر، جزئیات بیمار را از پنل دامپزشک بفرستید تا بررسی کنیم.',
            minutesAgo: 2_800,
          },
        ],
      },
      {
        id: id(20, 5),
        userId: reviewers[0],
        unreadByAdmin: 0,
        messages: [
          {
            role: 'user',
            body: 'مشکل در پرداخت رزرو',
            minutesAgo: 4_320,
          },
        ],
      },
    ];

    let messageSeq = 0;
    for (const conversation of conversations) {
      const last = conversation.messages[conversation.messages.length - 1]!;
      const lastDate = new Date(Date.now() - last.minutesAgo * 60_000);
      await insert(runner, 'conversations', [
        {
          id: conversation.id,
          userId: conversation.userId,
          lastMessageAt: lastDate.toISOString(),
          lastMessagePreview: last.body.slice(0, 120),
          unreadByAdmin: conversation.unreadByAdmin,
          unreadByUser: 0,
          createdAt: now,
        },
      ]);
      await insert(
        runner,
        'chat_messages',
        conversation.messages.map((message) => {
          messageSeq += 1;
          return {
            id: id(21, messageSeq),
            conversationId: conversation.id,
            senderRole: message.role,
            senderId:
              message.role === 'admin' ? adminSender : conversation.userId,
            body: message.body,
            createdAt: new Date(
              Date.now() - message.minutesAgo * 60_000,
            ).toISOString(),
          };
        }),
      );
    }

    // ---- support tickets + FAQ (Admin Help / Support) ----
    await insert(runner, 'support_tickets', [
      {
        id: id(22, 1),
        creatorId: owner,
        subject: 'مشکل در پرداخت آنلاین',
        category: 'payment',
        description:
          'سلام، هنگام پرداخت آنلاین برای رزرو نوبت، خطای عدم اتصال به درگاه پرداخت دریافت می‌کنم. لطفاً بررسی کنید.',
        relatedSection: 'payments',
        priority: 'high',
        status: 'in_progress',
        adminResponse:
          'سلام، مشکل شما ثبت شد. در حال بررسی وضعیت درگاه پرداخت هستیم.',
        attachments: [],
        occurredAt: days(-4),
        resolvedAt: null,
        createdAt: days(-4, 14),
        updatedAt: days(-1, 11),
      },
      {
        id: id(22, 2),
        creatorId: vets[0],
        subject: 'عدم نمایش نوبت‌های کلینیک',
        category: 'reservations',
        description:
          'نوبت‌های امروز در پنل دامپزشک لود نمی‌شوند و صفحه سفید می‌ماند.',
        relatedSection: 'reservations',
        priority: 'normal',
        status: 'open',
        adminResponse: null,
        attachments: [],
        occurredAt: days(-2),
        resolvedAt: null,
        createdAt: days(-2, 9),
        updatedAt: days(-2, 9),
      },
      {
        id: id(22, 3),
        creatorId: reviewers[1],
        subject: 'درخواست حذف حساب کاربری',
        category: 'account',
        description: 'لطفاً حساب من را برای همیشه حذف کنید.',
        relatedSection: 'profile',
        priority: 'low',
        status: 'resolved',
        adminResponse: 'درخواست حذف حساب انجام شد.',
        attachments: [],
        occurredAt: days(-10),
        resolvedAt: days(-8),
        createdAt: days(-10, 16),
        updatedAt: days(-8, 12),
      },
      {
        id: id(22, 4),
        creatorId: clinicUsers[0],
        subject: 'خطا در بارگذاری مدارک',
        category: 'documents',
        description: 'آپلود تصویر پروانه کسب با خطای حجم فایل مواجه می‌شود.',
        relatedSection: 'documents',
        priority: 'high',
        status: 'open',
        adminResponse: null,
        attachments: [],
        occurredAt: days(-1),
        resolvedAt: null,
        createdAt: days(-1, 18),
        updatedAt: days(-1, 18),
      },
      {
        id: id(22, 5),
        creatorId: vets[0],
        subject: 'سوال درباره ساعات کاری',
        category: 'general',
        description: 'چگونه می‌توانم یک روز خاص را تعطیل اعلام کنم؟',
        relatedSection: 'hours',
        priority: 'normal',
        status: 'closed',
        adminResponse: 'از تب ساعات کاری می‌توانید روز را غیرفعال کنید.',
        attachments: [],
        occurredAt: days(-20),
        resolvedAt: null,
        createdAt: days(-20, 10),
        updatedAt: days(-18, 15),
      },
    ]);

    await insert(runner, 'faq_items', [
      {
        id: id(23, 1),
        question: 'چگونه نوبت دامپزشکی رزرو کنم؟',
        answer:
          'از صفحه اصلی اپلیکیشن روی «رزرو نوبت» بزنید، کلینیک یا دامپزشک مورد نظر را انتخاب کنید و زمان مناسب را تأیید کنید.',
        sortOrder: 0,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(23, 2),
        question: 'چگونه پرداخت آنلاین انجام دهم؟',
        answer:
          'پس از تأیید رزرو به درگاه امن هدایت می‌شوید. در صورت خطا، چند دقیقه بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.',
        sortOrder: 1,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(23, 3),
        question: 'چگونه پت جدید اضافه کنم؟',
        answer:
          'از بخش پروفایل وارد «پت‌های من» شوید و روی افزودن پت بزنید. اطلاعات پایه و مدارک پزشکی را تکمیل کنید.',
        sortOrder: 2,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(23, 4),
        question: 'چگونه پروفایل دامپزشک را ویرایش کنم؟',
        answer:
          'دامپزشکان از پنل خود می‌توانند اطلاعات عمومی، خدمات و ساعات کاری را به‌روز کنند. تغییرات پس از ذخیره اعمال می‌شود.',
        sortOrder: 3,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(23, 5),
        question: 'چگونه تیکت پشتیبانی ثبت کنم؟',
        answer:
          'از بخش پشتیبانی در اپ، موضوع و شرح مشکل را بنویسید. در صورت نیاز تصویر پیوست کنید تا سریع‌تر بررسی شود.',
        sortOrder: 4,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: id(23, 6),
        question: 'ساعات پاسخگویی پشتیبانی چیست؟',
        answer:
          'پشتیبانی در روزهای کاری از ۹ تا ۱۸ پاسخگو است. خارج از این ساعات تیکت‌ها در صف بررسی روز بعد قرار می‌گیرند.',
        sortOrder: 5,
        isPublished: false,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Seed Admin Settings groups (Help policies + Settings section demo data).
    const settingsSeeds: Array<[string, Record<string, unknown>]> = [
      [
        'general',
        {
          systemName: 'پتزی',
          slogan: 'همه چیز برای پت شما',
          supportPhone: '۰۲۱-۴۴۴۴۵۶۷۸',
          supportEmail: 'support@petzi.app',
          supportHours: 'شنبه تا چهارشنبه ۹ تا ۱۸',
          timezone: 'Asia/Tehran',
          language: 'fa',
          displayMode: 'light',
          primaryColor: '#7C3AED',
          secondaryColor: '#10B981',
          twoFactorLogin: true,
          auditLog: true,
          maintenanceMode: false,
          termsText:
            'با استفاده از پتزی، کاربر قوانین رزرو، لغو و پرداخت را می‌پذیرد.',
          privacyText:
            'اطلاعات شخصی کاربران فقط برای ارائه خدمات پتزی پردازش می‌شود.',
          aboutText:
            'پتزی سامانه مدیریت خدمات دامپزشکی و مراقبت از حیوانات خانگی است.',
        },
      ],
      [
        'security',
        {
          lockAfterFailedAttempts: true,
          maxFailedAttempts: 5,
          lockMinutes: 15,
          forceTwoFactor: false,
          forcePasswordRotation: true,
          passwordRotationDays: 90,
          maxConcurrentSessions: 3,
          autoLogoutOnIdle: true,
          idleTimeoutMinutes: 30,
          minPasswordLength: 8,
          requireSpecialChars: false,
          requireNumbers: true,
          requireMixedCase: false,
        },
      ],
      [
        'email_sms',
        {
          emailEnabled: false,
          smtpHost: 'smtp.mailgun.org',
          smtpPort: 587,
          smtpSecure: true,
          smtpUser: 'postmaster@petzi.app',
          smtpPassword: 'seed-smtp-secret',
          emailFrom: 'noreply@petzi.app',
          smsEnabled: true,
          smsProvider: 'https://api.kavenegar.com/v1',
          smsApiKey: 'seed-sms-api-key',
          smsSender: '+981000223344',
        },
      ],
      [
        'payment_gateways',
        {
          gateways: [
            {
              code: 'zarinpal',
              name: 'زرین‌پال',
              enabled: true,
              description: 'درگاه مستقیم و پرداخت یار الکترونیک',
              merchantId: 'zp.123456789',
              apiKey: 'seed-zarinpal-key',
              callbackUrl: 'https://petzi.app/api/payment/callback',
            },
            {
              code: 'idpay',
              name: 'آی‌دی‌پی',
              enabled: true,
              description: 'سیستم کارتخوان مجازی و پرداخت آنلاین',
              merchantId: 'id.987654321',
              apiKey: 'seed-idpay-key',
            },
            {
              code: 'nextpay',
              name: 'نکست‌پی',
              enabled: false,
              description: 'ارائه‌دهنده سرویس‌های پرداخت هوشمند سفارشی',
            },
          ],
          sandboxMode: true,
          currency: 'IRT',
          minTransactionAmount: 10000,
          maxTransactionAmount: 50000000,
          autoSendReceipt: true,
        },
      ],
      [
        'backup',
        {
          autoBackupEnabled: true,
          frequency: 'daily',
          backupTime: '02:00',
          retentionCount: 30,
          storageLocation: 'local',
        },
      ],
      [
        'other',
        {
          smsAlerts: true,
          emailAlerts: true,
          inAppAlerts: true,
          alertPriority: 'critical',
          dataRetentionDays: 90,
          patientHistoryMonths: 60,
          autoCleanup: true,
          publicApiKey: 'mp_pub_live_seed9f88d712e5c84a32',
          webhookEnabled: true,
          webhookUrl: 'https://petzi.app/api/v1/webhooks/appointments',
          webhookSecret: 'seed-webhook-secret',
        },
      ],
      [
        'notifications',
        {
          notifyReservationCancelled: true,
          notifyNewUser: true,
          notifyNewReservation: true,
          notifyErrorReport: true,
          notifyPaymentSuccess: true,
          emailReminder: true,
          emailWelcome: true,
          emailReservationConfirm: true,
          emailReminderHours: 24,
          smsCancel: true,
          smsReminder: true,
          smsConfirm: true,
          smsConfirmTemplate: 'نوبت شما با موفقیت ثبت شد.',
          pushEnabled: true,
          maxPushPerDay: 50,
          pushPriority: 'critical',
        },
      ],
    ];
    for (const [group, values] of settingsSeeds) {
      await runner.query(
        `INSERT INTO "system_settings" ("group", "values", "updatedAt")
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT ("group") DO UPDATE
         SET "values" = "system_settings"."values" || EXCLUDED."values",
             "updatedAt" = EXCLUDED."updatedAt"`,
        [group, JSON.stringify(values), now],
      );
    }

    await seedOrganizations(runner, owner, reviewers, now);

    // ---- approved reviews ----
    const vetReviews: [
      number,
      string,
      string | null,
      number,
      string,
      string | null,
    ][] = [
      [
        0,
        owner,
        id(10, 1),
        5,
        'خیلی با حوصله معاینه کردند و همه‌چیز را توضیح دادند.',
        'ممنون از اعتماد شما؛ سلامت پیشی آرزوی ماست.',
      ],
      [0, reviewers[0], null, 5, 'برخورد عالی و نوبت‌دهی منظم.', null],
      [
        0,
        reviewers[1],
        null,
        4,
        'دقیق و حرفه‌ای، فقط کمی انتظار داشتیم.',
        null,
      ],
      [1, reviewers[2], null, 5, 'جراحی سگ ما بدون مشکل انجام شد.', null],
      [2, owner, id(10, 3), 4, 'درمان پوست رکس نتیجه داد.', null],
      [2, reviewers[0], null, 3, 'خوب بود ولی هزینه بالا بود.', null],
      [3, reviewers[1], null, 5, 'جرم‌گیری با دقت و بدون استرس.', null],
    ];
    await insert(
      runner,
      'vet_reviews',
      vetReviews.map(
        ([vet, authorId, reservationId, rating, comment, reply], i) => ({
          id: id(12, i + 1),
          vetId: vets[vet],
          authorId,
          reservationId,
          rating,
          comment,
          reply,
          repliedAt: reply ? now : null,
          status: 'approved',
          createdAt: now,
          updatedAt: now,
        }),
      ),
    );
    await insert(
      runner,
      'clinic_reviews',
      [
        [0, reviewers[0], 5, 'محیط تمیز و پرسنل مهربان.'],
        [0, reviewers[2], 4, 'پارکینگ کم است ولی خدمات خوب بود.'],
        [1, reviewers[1], 5, 'نیمه‌شب پذیرش شدیم و خیلی سریع رسیدگی کردند.'],
      ].map(([clinic, authorId, rating, comment], i) => ({
        id: id(13, i + 1),
        clinicId: clinicUsers[clinic as number],
        authorId,
        rating,
        comment,
        status: 'approved',
        createdAt: now,
        updatedAt: now,
      })),
    );

    await seedPanels(runner, {
      now,
      owner,
      reviewers,
      clinicUsers,
      vets,
      pets,
      user,
    });

    await seedPetFile(runner, {
      now,
      petId: pets[0],
      vetId: vets[0],
      ymd,
    });

    await seedReportsAndExtras(runner, { now, ymd });

    await runner.commitTransaction();
    console.log('dev-seed: done. Demo owner phone: 09120000000');
  } catch (error) {
    await runner.rollbackTransaction();
    throw error;
  } finally {
    await runner.release();
    await AppDataSource.destroy();
  }
}

/** A one-page PDF with no text, so the seed needs no binary asset for it. */
const BLANK_PDF =
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n' +
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\n' +
  'trailer<</Root 1 0 R>>\n%%EOF\n';

/**
 * Fills one demo pet for the Admin Dashboard's pet file: every basic field, a
 * gallery, vaccines in all three states and three documents. Only empty fields
 * are written, so it is safe on a database that was seeded before.
 */
async function seedPetFile(
  runner: QueryRunner,
  input: {
    now: string;
    petId: string;
    vetId: string;
    ymd: (daysAgo: number) => string;
  },
) {
  const { now, petId, vetId, ymd } = input;

  await runner.query(
    `UPDATE "pets" SET
       "color" = COALESCE("color", 'خاکستری و سفید'),
       "microchipNumber" = COALESCE("microchipNumber", '985123456789001'),
       "isNeutered" = COALESCE("isNeutered", true),
       "additionalNotes" = COALESCE("additionalNotes", 'گربه‌ای آرام و اجتماعی است و به محیط‌های آرام علاقه دارد. پرونده برای پیگیری قطره چشمی فعال است.'),
       "allergies" = CASE WHEN "allergies" IN ('ندارد', 'None') THEN 'حساسیت به غلات خشک' ELSE "allergies" END,
       "underlyingDiseases" = CASE WHEN "underlyingDiseases" IN ('ندارد', 'None') THEN 'نیاز به قطره چشمی روزانه' ELSE "underlyingDiseases" END,
       "photoUrl" = COALESCE("photoUrl", $2)
     WHERE "id" = $1`,
    [petId, upload('gallery-1.png', 'pet-photos')],
  );

  const gallery = [
    'gallery-1.png',
    'gallery-3.png',
    'gallery-4.png',
    'hero.png',
    'reviewer.png',
    'vet-hero.png',
  ];
  for (const [i, file] of gallery.entries()) {
    const url = upload(file, 'pet-gallery');
    if (!url) continue;
    await insert(runner, 'pet_images', [
      { id: id(40, i + 1), petId, url, createdAt: now },
    ]);
  }

  for (const [n, batchNumber] of [
    [1, 'BN-2025-4567'],
    [2, 'BN-2025-4568'],
  ] as const) {
    await runner.query(
      `UPDATE "pet_vaccines" SET "type" = 'mandatory', "vetId" = $2, "batchNumber" = $3, "place" = 'کلینیک دامپزشکی آوا'
       WHERE "id" = $1 AND "type" IS NULL`,
      [id(15, n), vetId, batchNumber],
    );
  }
  await insert(runner, 'pet_vaccines', [
    {
      id: id(15, 20),
      petId,
      vaccineName: 'کزاز و عفونی سالانه',
      type: 'booster',
      vaccineDate: ymd(-14),
      vetId,
      status: 'pending',
      createdAt: now,
    },
    {
      id: id(15, 21),
      petId,
      vaccineName: 'لوکمی گربه',
      type: 'optional',
      vaccineDate: ymd(30),
      vetId,
      status: 'cancelled',
      notes: 'به تشخیص دامپزشک انجام نشد.',
      createdAt: now,
    },
  ]);

  const documentsDir = join(UPLOADS, 'pet-documents');
  mkdirSync(documentsDir, { recursive: true });
  writeFileSync(join(documentsDir, 'seed-prescription.pdf'), BLANK_PDF);
  const documents = [
    {
      fileUrl: upload('gallery-3.png', 'pet-documents'),
      originalName: 'نتیجه آزمایش خون.png',
      mimeType: 'image/png',
      type: 'lab_result',
      title: 'آزمایش خون سالانه',
      documentDate: ymd(40),
    },
    {
      fileUrl: upload('gallery-4.png', 'pet-documents'),
      originalName: 'تصویر رادیولوژی.png',
      mimeType: 'image/png',
      type: 'imaging',
      title: 'رادیوگرافی قفسه سینه',
      documentDate: ymd(100),
    },
    {
      fileUrl: '/uploads/pet-documents/seed-prescription.pdf',
      originalName: 'نسخه دارویی.pdf',
      mimeType: 'application/pdf',
      type: 'prescription',
      title: 'نسخه قطره چشمی',
      documentDate: ymd(130),
    },
  ];
  for (const [i, document] of documents.entries()) {
    if (!document.fileUrl) continue;
    await insert(runner, 'pet_documents', [
      {
        id: id(41, i + 1),
        petId,
        ...document,
        sizeBytes: statSync(join(process.cwd(), document.fileUrl)).size,
        vetId,
        createdAt: now,
      },
    ]);
  }
}

/**
 * Admin Dashboard reports (real files built from the rows above) and the
 * optional FAQ, note, priority and reschedule fields. Only empty values are
 * written and existing reports are kept, so it is safe to run again.
 */
async function seedReportsAndExtras(
  runner: QueryRunner,
  input: {
    now: string;
    ymd: (daysAgo: number) => string;
  },
) {
  const { now, ymd } = input;
  // Admin accounts come from the admin-auth seed, which may not have run yet.
  const [admin] = (await runner.query(
    `SELECT "id" FROM "users" WHERE "role" = 'admin' AND "deletedAt" IS NULL ORDER BY "id" LIMIT 1`,
  )) as { id: string }[];
  const adminId = admin?.id ?? null;

  await insert(runner, 'faq_items', [
    {
      id: id(23, 7),
      question: 'چگونه کلینیک نزدیک خود را پیدا کنم؟',
      answer:
        'از بخش «کلینیک‌ها» شهر خود را انتخاب کنید تا مراکز همان شهر همراه با امتیاز و ساعات کاری نمایش داده شوند.',
      sortOrder: 6,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
  ]);
  const categories = [
    'reservation',
    'payment',
    'pets',
    'account',
    'account',
    'account',
    'clinics',
  ];
  for (const [i, category] of categories.entries()) {
    await runner.query(
      `UPDATE "faq_items" SET "category" = $2 WHERE "id" = $1 AND "category" IS NULL`,
      [id(23, i + 1), category],
    );
  }

  for (const [n, priority] of [
    [6, 'urgent'],
    [7, 'emergency'],
  ] as const) {
    await runner.query(
      `UPDATE "reservations" SET "priority" = $2 WHERE "id" = $1 AND "priority" = 'normal'`,
      [id(10, n), priority],
    );
  }
  await insert(runner, 'reservation_notes', [
    {
      id: id(50, 1),
      reservationId: id(10, 6),
      authorId: adminId,
      title: 'پیگیری واکسن',
      category: 'medical',
      text: 'پیش از نوبت، دفترچه واکسن بررسی شود.',
      createdAt: now,
    },
  ]);
  await insert(runner, 'reservation_events', [
    {
      id: id(50, 2),
      reservationId: id(10, 5),
      type: 'rescheduled',
      message: 'زمان رزرو تغییر کرد',
      reason: 'درخواست صاحب پت',
      notes: 'تماس تلفنی گرفته شد.',
      actorId: adminId,
      createdAt: now,
    },
  ]);

  const reports: [ReportType, number, number][] = [
    [ReportType.RESERVATIONS, 90, -30],
    [ReportType.REVENUE, 90, 0],
    [ReportType.VET_PERFORMANCE, 90, -30],
    [ReportType.OWNER_SATISFACTION, 365, 0],
    [ReportType.VACCINATION, 365, -30],
  ];
  for (const [i, [type, fromDaysAgo, toDaysAgo]] of reports.entries()) {
    const reportId = id(51, i + 1);
    const found = (await runner.query(
      `SELECT 1 FROM "admin_reports" WHERE "id" = $1`,
      [reportId],
    )) as unknown[];
    if (found.length > 0) continue;
    const range = { from: ymd(fromDaysAgo), to: ymd(toDaysAgo) };
    const { file, recordCount } = await buildReport(
      runner.manager,
      type,
      range,
    );
    await insert(runner, 'admin_reports', [
      {
        id: reportId,
        title: REPORT_TYPES[type].title,
        type,
        status: 'completed',
        dateFrom: range.from,
        dateTo: range.to,
        recordCount,
        fileSize: file.length,
        file,
        createdById: adminId,
        createdAt: days(-i, 9),
        updatedAt: days(-i, 9),
      },
    ]);
  }
  // One failed build, so the list's «خطا» state has an example.
  await insert(runner, 'admin_reports', [
    {
      id: id(51, 20),
      title: 'گزارش درآمد (ناموفق)',
      type: ReportType.REVENUE,
      status: 'failed',
      dateFrom: ymd(30),
      dateTo: ymd(0),
      createdById: adminId,
      createdAt: days(-6, 9),
      updatedAt: days(-6, 9),
    },
  ]);
}

interface PanelSeedInput {
  now: string;
  owner: string;
  reviewers: string[];
  clinicUsers: string[];
  vets: string[];
  pets: string[];
  user: (
    uid: string,
    phone: string,
    fullName: string,
    role: string,
    profilePictureUrl?: string | null,
  ) => Record<string, unknown>;
}

/** Like `insert`, but ignores any unique violation (ids and natural keys). */
async function insertIgnore(
  runner: QueryRunner,
  table: string,
  rows: Record<string, unknown>[],
) {
  for (const row of rows) {
    const columns = Object.keys(row);
    await runner.query(
      `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
       ON CONFLICT DO NOTHING`,
      Object.values(row),
    );
  }
}

/**
 * Vet panel (vet 09120000020) and clinic panel (clinic 09120000010) demo
 * data: patients, records, services, reservations in every status, payments,
 * reviews, team members/roles and clinic join requests. Idempotent.
 */
async function seedPanels(runner: QueryRunner, input: PanelSeedInput) {
  const { now, owner, reviewers, clinicUsers, vets, pets, user } = input;
  const [clinic, clinic2] = clinicUsers;
  const [vet, vet2, vet3, vet4] = vets;

  // ---- more pets (several owners, varied species) ----
  const pet = (
    n: number,
    ownerId: string,
    name: string,
    type: string,
    breed: string,
    gender: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id: id(9, n),
    ownerId,
    status: 'active',
    name,
    type,
    breed,
    gender,
    birthDate: '2022-05-01',
    color: 'نارنجی و سفید',
    weight: 4.2,
    height: 25,
    healthStatus: 'good',
    underlyingDiseases: 'عفونت گوش',
    allergies: 'پنی‌سیلین',
    vaccinationStatus: 'complete',
    createdAt: now,
    updatedAt: now,
    ...extra,
  });
  const p = Array.from({ length: 9 }, (_, i) => id(9, i + 1));
  await insertIgnore(runner, 'pets', [
    pet(3, reviewers[0], 'میشو', 'cat', 'پرشین', 'female', {
      microchipNumber: '985112003528358',
    }),
    pet(4, reviewers[1], 'لونا', 'dog', 'پودل', 'female', {
      weight: 7.5,
      height: 35,
      color: 'کرم',
      microchipNumber: '985112003528359',
    }),
    pet(5, reviewers[2], 'تدی', 'dog', 'گلدن رتریور', 'male', {
      weight: 29,
      height: 58,
      color: 'طلایی',
      vaccinationStatus: 'in_progress',
    }),
    pet(6, owner, 'کوکی', 'rabbit', 'لوپ', 'male', {
      weight: 1.8,
      height: 20,
      color: 'خاکستری',
      underlyingDiseases: 'None',
      allergies: 'None',
    }),
    pet(7, reviewers[0], 'زرد', 'bird', 'کاکادو', 'female', {
      weight: 0.4,
      height: 30,
      color: 'زرد',
      underlyingDiseases: 'None',
      allergies: 'None',
    }),
    pet(8, reviewers[1], 'سیمبا', 'cat', 'اسکاتیش', 'male', {
      weight: 5.1,
      color: 'قهوه‌ای',
      vaccinationStatus: 'none',
    }),
  ]);
  await insertIgnore(runner, 'pet_medications', [
    {
      id: id(28, 1),
      petId: p[2],
      name: 'آموکسی‌سیلین',
      dosage: '۲۵۰ میلی‌گرم',
      frequency: 'روزی دو بار',
      startDate: days(-3).slice(0, 10),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // ---- vet profile extras + invite codes ----
  await runner.query(
    `UPDATE vet_profiles SET "yearsOfExperience" = 13, "practiceMode" = 'independent'
     WHERE "userId" = $1 AND "yearsOfExperience" IS NULL`,
    [vet],
  );
  await runner.query(
    `UPDATE clinics SET "inviteCode" = 'PETZI-2486' WHERE "userId" = $1 AND "inviteCode" IS NULL`,
    [clinic],
  );
  await runner.query(
    `UPDATE clinics SET "inviteCode" = 'PETZI-3175' WHERE "userId" = $1 AND "inviteCode" IS NULL`,
    [clinic2],
  );

  // ---- vet 09120000020: services ----
  const vetServices: [string, string, string, number, number][] = [
    ['ویزیت و معاینه عمومی', 'checkup', 'stethoscope', 250_000, 30],
    ['واکسیناسیون', 'vaccine', 'syringe', 180_000, 30],
    ['آزمایش خون', 'lab', 'test-tube', 420_000, 20],
    ['عقیم‌سازی', 'surgery', 'scissors', 3_500_000, 90],
    ['مراقبت دندان', 'dental', 'shield', 1_200_000, 60],
  ];
  await insertIgnore(
    runner,
    'vet_services',
    vetServices.map(
      ([name, category, icon, basePrice, durationMinutes], i) => ({
        id: id(7, 10 + i),
        vetId: vet,
        name,
        category,
        icon,
        basePrice,
        durationMinutes,
        isActive: i !== 4,
        description: i === 1 ? 'واکسن‌های دوره‌ای سگ و گربه' : null,
        createdAt: now,
        updatedAt: now,
      }),
    ),
  );

  // ---- vet 09120000020: patients and records ----
  const vetPatientPets = [pets[0], p[2], p[3], p[4], p[5]];
  await insertIgnore(
    runner,
    'vet_patients',
    vetPatientPets.map((petId, i) => ({
      id: id(20, i + 1),
      vetId: vet,
      petId,
      firstVisitAt: days(-200 + i * 20),
      medicalNotes:
        i === 1
          ? 'به درمان گوش به‌خوبی پاسخ داده است. دوز بعدی قطره گوش باید در انتهای هفته تجویز شود.'
          : null,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await insertIgnore(runner, 'vet_patient_records', [
    {
      id: id(21, 1),
      vetId: vet,
      petId: p[2],
      type: 'visit',
      title: 'معاینه عمومی و گوش',
      recordedAt: days(-20),
      result: 'عفونت گوش خفیف؛ قطره گوش تجویز شد.',
      aiSummary: 'عفونت خفیف گوش، پاسخ مناسب به درمان.',
      images: '[]',
      prescriptions: JSON.stringify([
        {
          name: 'قطره گوش',
          dosage: 'روزی دو بار',
          instructions: 'به مدت ۷ روز',
        },
      ]),
      createdAt: now,
      updatedAt: now,
    },
    {
      id: id(21, 2),
      vetId: vet,
      petId: p[2],
      type: 'lab',
      title: 'آزمایش خون',
      recordedAt: days(-45),
      result: 'همه فاکتورها در محدوده طبیعی.',
      images: '[]',
      prescriptions: '[]',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: id(21, 3),
      vetId: vet,
      petId: pets[0],
      type: 'vaccine',
      title: 'واکسن سه‌گانه',
      recordedAt: days(-14),
      result: 'واکسیناسیون کامل شد.',
      images: '[]',
      prescriptions: '[]',
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // ---- reservations ----
  const owners: Record<string, string> = {
    [pets[0]]: owner,
    [pets[1]]: owner,
    [p[2]]: reviewers[0],
    [p[3]]: reviewers[1],
    [p[4]]: reviewers[2],
    [p[5]]: owner,
    [p[6]]: reviewers[0],
    [p[7]]: reviewers[1],
  };
  let rn = 100;
  const rows: Record<string, unknown>[] = [];
  const events: Record<string, unknown>[] = [];
  const payments: Record<string, unknown>[] = [];
  const add = (
    vetId: string,
    clinicId: string | null,
    petId: string,
    serviceName: string,
    price: number,
    at: string,
    status: string,
    extra: Record<string, unknown> = {},
  ) => {
    const rid = id(10, ++rn);
    rows.push({
      id: rid,
      ownerId: owners[petId],
      petId,
      vetId,
      clinicId,
      serviceName,
      scheduledAt: at,
      durationMinutes: 30,
      status,
      price,
      createdAt: now,
      updatedAt: now,
      ...extra,
    });
    events.push({
      id: id(11, rn),
      reservationId: rid,
      type: 'created',
      message: 'رزرو ثبت شد',
      actorId: owners[petId],
    });
    if (status === 'completed') {
      payments.push({
        id: id(29, rn),
        userId: owners[petId],
        reservationId: rid,
        purpose: 'reservation',
        amount: price,
        discount: 0,
        gatewayFee: Math.round(price * 0.01),
        finalAmount: price,
        method: 'online',
        gateway: 'zarinpal',
        status: 'success',
        isSettled: true,
        paidAt: at,
        refundedAmount: 0,
        timeline: '[]',
        createdAt: at,
        updatedAt: at,
      });
    }
  };

  // Vet 09120000020: today, upcoming, pending requests, history.
  add(vet, null, p[2], 'واکسیناسیون', 180_000, days(0, 9), 'completed');
  add(
    vet,
    null,
    p[3],
    'ویزیت و معاینه عمومی',
    250_000,
    days(0, 11),
    'confirmed',
  );
  add(vet, null, p[4], 'آزمایش خون', 420_000, days(0, 14), 'confirmed');
  add(vet, null, p[5], 'ویزیت و معاینه عمومی', 250_000, days(0, 17), 'pending');
  add(vet, null, pets[0], 'واکسیناسیون', 180_000, days(1, 10), 'confirmed');
  add(
    vet,
    null,
    p[2],
    'ویزیت و معاینه عمومی',
    250_000,
    days(2, 11),
    'confirmed',
  );
  add(vet, null, p[3], 'مراقبت دندان', 1_200_000, days(3, 10), 'pending');
  add(vet, null, p[4], 'ویزیت و معاینه عمومی', 250_000, days(4, 12), 'pending');
  const history: [string, number][] = [
    ['ویزیت و معاینه عمومی', 250_000],
    ['واکسیناسیون', 180_000],
    ['آزمایش خون', 420_000],
    ['مراقبت دندان', 1_200_000],
    ['عقیم‌سازی', 3_500_000],
  ];
  vetPatientPets.forEach((petId, i) => {
    [1, 3, 6, 9, 14, 20].forEach((d, j) => {
      const [serviceName, price] = history[(i + j) % history.length];
      add(
        vet,
        null,
        petId,
        serviceName,
        price,
        days(-d - i, 9 + j),
        'completed',
      );
    });
  });
  add(
    vet,
    null,
    p[3],
    'ویزیت و معاینه عمومی',
    250_000,
    days(-5, 15),
    'cancelled',
    {
      cancelReason: 'درخواست صاحب پت',
      cancelledAt: now,
    },
  );
  add(vet, null, p[5], 'واکسیناسیون', 180_000, days(-8, 16), 'no_show');

  // Clinic 09120000010 (its vet): every status, from the past to upcoming.
  const clinicPets = [pets[1], p[6], p[7], p[2]];
  const statuses = [
    'pending',
    'confirmed',
    'confirmed',
    'completed',
    'completed',
    'cancelled',
    'no_show',
    'pending',
  ];
  statuses.forEach((status, i) => {
    const petId = clinicPets[i % clinicPets.length];
    const dayOffset =
      status === 'pending' ? i % 3 : status === 'confirmed' ? i % 2 : -(i + 1);
    add(
      vet2,
      clinic,
      petId,
      ['معاینه عمومی', 'واکسیناسیون', 'آزمایش خون', 'چکاپ کامل'][i % 4],
      [250_000, 180_000, 420_000, 650_000][i % 4],
      days(dayOffset, 9 + i),
      status,
      status === 'cancelled'
        ? { cancelReason: 'تغییر برنامه', cancelledAt: now }
        : {},
    );
  });
  for (let d = 1; d <= 12; d += 2) {
    add(
      vet2,
      clinic,
      clinicPets[d % clinicPets.length],
      'چکاپ کامل',
      650_000,
      days(-d, 10),
      'completed',
    );
  }
  await insertIgnore(runner, 'reservations', rows);
  await insertIgnore(runner, 'reservation_events', events);
  await insertIgnore(runner, 'payments', payments);

  // ---- reviews on vet 09120000020 ----
  const extraReviews: [
    number,
    string,
    number,
    string,
    string | null,
    string,
  ][] = [
    [
      10,
      reviewers[2],
      4,
      'برخورد خوب و توضیح کامل درباره درمان.',
      null,
      'approved',
    ],
    [11, reviewers[0], 5, 'عالی بود، ممنون.', null, 'pending'],
    [12, reviewers[1], 2, 'نوبت با تاخیر شروع شد.', null, 'pending'],
  ];
  await insertIgnore(
    runner,
    'vet_reviews',
    extraReviews.map(([n, authorId, rating, comment, reply, status]) => ({
      id: id(12, n),
      vetId: vet,
      authorId,
      rating,
      comment,
      reply,
      status,
      createdAt: now,
      updatedAt: now,
    })),
  );

  // ---- clinic 09120000010: patients, records, team ----
  await insertIgnore(
    runner,
    'clinic_patients',
    clinicPets.map((petId, i) => ({
      id: id(23, i + 1),
      clinicId: clinic,
      petId,
      vetId: vet2,
      firstVisitAt: days(-150 + i * 10),
      medicalNotes: i === 0 ? 'نیاز به پیگیری واکسن هاری در ماه آینده.' : null,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await insertIgnore(runner, 'patient_records', [
    {
      id: id(24, 1),
      clinicId: clinic,
      petId: pets[1],
      vetId: vet2,
      type: 'visit',
      title: 'معاینه سالانه',
      recordedAt: days(-30),
      result: 'وضعیت عمومی مطلوب.',
      images: '[]',
      prescriptions: '[]',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: id(24, 2),
      clinicId: clinic,
      petId: p[6],
      vetId: vet2,
      type: 'lab',
      title: 'آزمایش مدفوع',
      recordedAt: days(-12),
      result: 'انگل مشاهده نشد.',
      images: '[]',
      prescriptions: JSON.stringify([
        { name: 'ویتامین', dosage: 'روزانه', instructions: null },
      ]),
      createdAt: now,
      updatedAt: now,
    },
  ]);

  writeDemoRecordFiles(UPLOADS);
  await insertIgnore(
    runner,
    'patient_records',
    DEMO_RECORDS.map(({ n, patient, daysAgo, ...record }) => ({
      ...record,
      id: id(24, n),
      clinicId: clinic,
      petId: clinicPets[patient],
      vetId: vet2,
      recordedAt: days(-daysAgo),
      images: JSON.stringify(record.images),
      prescriptions: JSON.stringify(record.prescriptions),
      createdAt: now,
      updatedAt: now,
    })),
  );
  // The same records for vet 09120000020: Mishu, and its other pet in place of Rex.
  await insertIgnore(
    runner,
    'vet_patient_records',
    DEMO_RECORDS.map(({ n, patient, daysAgo, ...record }) => ({
      ...record,
      id: id(21, n),
      vetId: vet,
      petId: patient === 3 ? p[2] : pets[0],
      recordedAt: days(-daysAgo),
      images: JSON.stringify(record.images),
      prescriptions: JSON.stringify(record.prescriptions),
      createdAt: now,
      updatedAt: now,
    })),
  );

  await insertIgnore(runner, 'users', [
    user(id(1, 30), '09120000030', 'مریم منشی‌زاده', 'clinic_staff'),
    user(id(1, 31), '09120000031', 'رضا تکنسینی', 'clinic_staff'),
  ]);
  const rolePresets: [string, string, string[]][] = [
    [
      'دامپزشک',
      '#7C3AED',
      [
        'reservations.view',
        'reservations.manage',
        'patients.view',
        'patients.edit',
      ],
    ],
    [
      'منشی',
      '#0EA5E9',
      [
        'reservations.view',
        'reservations.manage',
        'reservations.cancel',
        'patients.view',
      ],
    ],
    [
      'تکنسین',
      '#10B981',
      ['reservations.view', 'patients.view', 'patients.edit'],
    ],
  ];
  await insertIgnore(
    runner,
    'clinic_roles',
    rolePresets.map(([name, color, permissions], i) => ({
      id: id(25, i + 1),
      clinicId: clinic,
      name,
      color,
      description:
        DEFAULT_ROLES.find((role) => role.name === name)?.description ?? null,
      permissions: JSON.stringify(permissions),
      createdAt: now,
      updatedAt: now,
    })),
  );
  const roleId = async (name: string): Promise<string | null> => {
    const rows = (await runner.query(
      `SELECT id FROM clinic_roles WHERE "clinicId" = $1 AND name = $2`,
      [clinic, name],
    )) as { id: string }[];
    return rows[0]?.id ?? null;
  };
  const staffRows = (await runner.query(
    `SELECT id, "phoneNumber" FROM users WHERE "phoneNumber" IN ('09120000030','09120000031')`,
  )) as { id: string; phoneNumber: string }[];
  const staffId = (phone: string) =>
    staffRows.find((u) => u.phoneNumber === phone)?.id;
  const members = [
    {
      id: id(26, 1),
      userId: vet2,
      role: 'دامپزشک',
      memberType: 'vet',
      jobTitle: 'جراح ارشد',
    },
    {
      id: id(26, 2),
      userId: staffId('09120000030'),
      role: 'منشی',
      memberType: 'secretary',
      jobTitle: 'منشی',
    },
    {
      id: id(26, 3),
      userId: staffId('09120000031'),
      role: 'تکنسین',
      memberType: 'technician',
      jobTitle: 'تکنسین آزمایشگاه',
    },
  ];
  for (const m of members) {
    await insertIgnore(runner, 'clinic_members', [
      {
        id: m.id,
        clinicId: clinic,
        userId: m.userId,
        roleId: await roleId(m.role),
        memberType: m.memberType,
        jobTitle: m.jobTitle,
        isActive: true,
        workingHours: '[]',
        serviceIds: '[]',
      },
    ]);
  }

  // A vet whose profile names a clinic is a member of it.
  const clinicVets: [string, string, string, string | null][] = [
    [id(26, 4), vet, clinic, 'متخصص داخلی'],
    [id(26, 5), vet3, clinic2, 'متخصص پوست'],
  ];
  for (const [memberId, userId, clinicId, jobTitle] of clinicVets) {
    const linked = (await runner.query(
      `SELECT 1 FROM vet_profiles WHERE "userId" = $1 AND "clinicId" = $2`,
      [userId, clinicId],
    )) as unknown[];
    if (!linked.length) continue;
    await insertIgnore(runner, 'clinic_members', [
      {
        id: memberId,
        clinicId,
        userId,
        roleId: clinicId === clinic ? await roleId('دامپزشک') : null,
        memberType: 'vet',
        jobTitle,
        isActive: true,
        workingHours: '[]',
        serviceIds: '[]',
      },
    ]);
  }

  // ---- join requests ----
  await insertIgnore(
    runner,
    'clinic_join_requests',
    [
      {
        id: id(22, 1),
        clinicId: clinic2,
        vetId: vet,
        origin: 'clinic',
        status: 'pending',
        message: 'دعوت به همکاری با بیمارستان مهر',
      },
      {
        id: id(22, 2),
        clinicId: clinic,
        vetId: vet4,
        origin: 'vet',
        status: 'pending',
        message: 'مایل به همکاری با کلینیک آوا هستم',
      },
      {
        id: id(22, 3),
        clinicId: clinic,
        vetId: vet3,
        origin: 'vet',
        status: 'declined',
        message: null,
      },
    ].map((r) => ({ ...r, createdAt: now, updatedAt: now })),
  );
}

/** Petshops and shelters with reviews (Admin user management). */
async function seedOrganizations(
  runner: QueryRunner,
  owner: string,
  reviewers: string[],
  now: string,
) {
  const shifts = Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    opensAt: '09:00',
    closesAt: '21:00',
    isClosed: dayOfWeek === 6,
  }));
  const service = (n: number, name: string) => ({
    id: id(31, n),
    name,
    description: null,
  });
  const animal = (n: number, name: string, species: string, age: string) => ({
    id: id(32, n),
    name,
    species,
    age,
    gender: null,
    description: null,
    photoUrl: null,
    isAdopted: false,
  });
  const organizations = [
    {
      userId: id(30, 1),
      manager: 'رضا مهرپور',
      managerPhone: '09120000040',
      role: 'petshop',
      name: 'پت‌شاپ مهرپا',
      phone: '02122334455',
      city: 'تهران',
      address: 'تهران، سعادت‌آباد، بلوار دریا',
      categories: ['غذای خشک', 'لوازم بهداشتی', 'اسباب‌بازی'],
      services: [service(1, 'آرایش و شست‌وشو'), service(2, 'ارسال سفارش')],
      animals: [],
      capacity: null,
      verificationStatus: 'approved',
    },
    {
      userId: id(30, 2),
      manager: 'نازنین کاظمی',
      managerPhone: '09120000041',
      role: 'petshop',
      name: 'پت‌شاپ پنجه طلایی',
      phone: '02166778899',
      city: 'تهران',
      address: 'تهران، تهرانپارس، خیابان جشنواره',
      categories: ['غذای تر', 'قفس و باکس حمل'],
      services: [service(3, 'مشاوره تغذیه')],
      animals: [],
      capacity: null,
      verificationStatus: 'pending',
    },
    {
      userId: id(30, 3),
      manager: 'مهسا رستمی',
      managerPhone: '09120000042',
      role: 'shelter',
      name: 'پناهگاه امید',
      phone: '02144556677',
      city: 'تهران',
      address: 'تهران، جاده قدیم کرج',
      categories: [],
      services: [service(4, 'واگذاری سرپرستی'), service(5, 'نگهداری موقت')],
      animals: [
        animal(1, 'برفی', 'سگ', '۲ سال'),
        animal(2, 'ملوس', 'گربه', '۸ ماه'),
      ],
      capacity: 40,
      verificationStatus: 'approved',
    },
  ];
  await insertIgnore(
    runner,
    'users',
    organizations.map((org) => ({
      id: org.userId,
      phoneNumber: org.managerPhone,
      fullName: org.manager,
      role: org.role,
      isPhoneVerified: true,
      isEmailVerified: false,
      notificationPreferences: '{}',
      twoFactorEnabled: false,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await insertIgnore(
    runner,
    'organizations',
    organizations.map((org) => ({
      userId: org.userId,
      kind: org.role,
      name: org.name,
      phone: org.phone,
      province: 'تهران',
      city: org.city,
      address: org.address,
      shifts: JSON.stringify(shifts),
      categories: JSON.stringify(org.categories),
      services: JSON.stringify(org.services),
      animals: JSON.stringify(org.animals),
      capacity: org.capacity,
      verificationStatus: org.verificationStatus,
      activityStatus: 'active',
      createdAt: now,
      updatedAt: now,
    })),
  );
  const reviews: [string, string, number, string, string, string | null][] = [
    [
      id(30, 1),
      reviewers[0],
      5,
      'خدمات عالی و پرسنل مهربان بودند.',
      'approved',
      'سپاس از همراهی شما',
    ],
    [
      id(30, 1),
      reviewers[1],
      4,
      'تنوع محصولات خوب بود ولی ارسال کمی دیر شد.',
      'approved',
      null,
    ],
    [id(30, 1), owner, 4, 'تجربه خوبی داشتم.', 'pending', null],
    [
      id(30, 3),
      reviewers[2],
      5,
      'از حیوانات خیلی خوب نگهداری می‌کنند.',
      'approved',
      null,
    ],
    [
      id(30, 3),
      owner,
      5,
      'برفی را از همین‌جا به سرپرستی گرفتیم.',
      'pending',
      null,
    ],
  ];
  await insertIgnore(
    runner,
    'organization_reviews',
    reviews.map(
      ([organizationId, authorId, rating, comment, status, reply], i) => ({
        id: id(33, i + 1),
        organizationId,
        authorId,
        rating,
        comment,
        status,
        reply,
        repliedAt: reply ? days(-i) : null,
        createdAt: days(-i - 1),
        updatedAt: now,
      }),
    ),
  );
}

main().catch((error) => {
  console.error('dev-seed failed:', error);
  process.exit(1);
});
