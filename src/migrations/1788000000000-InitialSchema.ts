import { MigrationInterface, QueryRunner } from 'typeorm';

const ADMIN_USERNAME = 'petziappadmin';
const ADMIN_PASSWORD_HASH =
  '$2b$12$e8lB5Q7KnYMva47udNgZT.A/ZJMNyYx2.pmiAioPa9bXlD8TR8h9m';

/**
 * The whole schema in one step, generated from the entities. It replaces the 21
 * migrations written before the first release. A database made by those cannot
 * be upgraded; start again with `npm run demo:reset`.
 */
export class InitialSchema1788000000000 implements MigrationInterface {
  name = 'InitialSchema1788000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const [{ exists }] = (await queryRunner.query(
      `SELECT to_regclass('public.users') IS NOT NULL AS "exists"`,
    )) as { exists: boolean }[];
    if (exists) {
      throw new Error(
        'This database was made by older migrations or DB_SYNCHRONIZE. Reset it with "npm run demo:reset" (deletes all data).',
      );
    }

    await queryRunner.query(`
            CREATE TYPE "public"."users_role_enum" AS ENUM(
                'user',
                'admin',
                'vet',
                'clinic',
                'petshop',
                'shelter',
                'clinic_staff'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "username" character varying,
                "phoneNumber" character varying NOT NULL,
                "fullName" character varying,
                "email" character varying,
                "dateOfBirth" date,
                "password" character varying,
                "profilePictureUrl" character varying,
                "googleId" character varying,
                "isPhoneVerified" boolean NOT NULL DEFAULT false,
                "isEmailVerified" boolean NOT NULL DEFAULT false,
                "role" "public"."users_role_enum" NOT NULL DEFAULT 'user',
                "notificationPreferences" jsonb NOT NULL DEFAULT '{"newsletter":false,"reservationAlerts":true,"messageAlerts":true}',
                "statusChangeReason" text,
                "isSuspended" boolean NOT NULL DEFAULT false,
                "lastLoginAt" TIMESTAMP WITH TIME ZONE,
                "tokenVersion" integer NOT NULL DEFAULT '0',
                "twoFactorEnabled" boolean NOT NULL DEFAULT false,
                "twoFactorRecoveryCodes" jsonb,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                "deletedAt" TIMESTAMP,
                CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"),
                CONSTRAINT "UQ_1e3d0240b49c40521aaeb953293" UNIQUE ("phoneNumber"),
                CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"),
                CONSTRAINT "UQ_f382af58ab36057334fb262efd5" UNIQUE ("googleId"),
                CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."otps_purpose_enum" AS ENUM(
                'register',
                'login',
                'delete_account',
                'change_phone',
                'admin_password_reset'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "otps" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "phoneNumber" character varying NOT NULL,
                "codeHash" character varying(64) NOT NULL,
                "purpose" "public"."otps_purpose_enum" NOT NULL,
                "expiresAt" TIMESTAMP NOT NULL,
                "isUsed" boolean NOT NULL DEFAULT false,
                "failedAttempts" smallint NOT NULL DEFAULT '0',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_91fef5ed60605b854a2115d2410" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_58625116ebfab4361d826462bf" ON "otps" ("phoneNumber", "purpose", "isUsed")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_vaccines" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "vaccineName" character varying NOT NULL,
                "vaccineDate" date NOT NULL,
                "nextDueDate" date,
                "notes" text,
                "type" character varying(20),
                "batchNumber" character varying(60),
                "vetId" uuid,
                "place" character varying(150),
                "status" character varying(20) NOT NULL DEFAULT 'done',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_0b0c7bf68e97568e805e4540775" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_04ee66091280b52fdd50923cf2" ON "pet_vaccines" ("nextDueDate")
            WHERE "nextDueDate" IS NOT NULL
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f112995db54b089f263c766df7" ON "pet_vaccines" ("petId")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_documents" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "originalName" character varying NOT NULL,
                "fileUrl" character varying NOT NULL,
                "mimeType" character varying NOT NULL,
                "sizeBytes" integer NOT NULL,
                "type" character varying(30),
                "title" character varying(200),
                "documentDate" date,
                "vetId" uuid,
                "notes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_88ef857c05603b65c9f3a555225" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_9bfd807a874e0b2362386a4469" ON "pet_documents" ("petId")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_status_enum" AS ENUM('draft', 'active')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_type_enum" AS ENUM(
                'cat',
                'dog',
                'rabbit',
                'bird',
                'hamster',
                'snake',
                'other'
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_gender_enum" AS ENUM('male', 'female', 'unknown')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_approximateage_enum" AS ENUM(
                'less_than_6_months',
                '6_months_to_1_year',
                '2_to_4_years',
                '4_to_6_years',
                'above_7_years'
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_healthstatus_enum" AS ENUM('excellent', 'good', 'average', 'needs_checkup')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_vaccinationstatus_enum" AS ENUM('none', 'in_progress', 'complete')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_foodtype_enum" AS ENUM('dry', 'wet', 'homemade', 'mixed')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pets_mealsperday_enum" AS ENUM('1', '2', '3', '4', 'more')
        `);
    await queryRunner.query(`
            CREATE TABLE "pets" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "ownerId" uuid NOT NULL,
                "status" "public"."pets_status_enum" NOT NULL DEFAULT 'draft',
                "name" character varying,
                "type" "public"."pets_type_enum",
                "breed" character varying,
                "gender" "public"."pets_gender_enum",
                "birthDate" date,
                "approximateAge" "public"."pets_approximateage_enum",
                "color" character varying,
                "appearanceFeatures" text,
                "weight" double precision,
                "height" double precision,
                "healthStatus" "public"."pets_healthstatus_enum",
                "underlyingDiseases" text DEFAULT 'None',
                "allergies" text DEFAULT 'None',
                "medications" text DEFAULT 'None',
                "healthNotes" text,
                "vaccinationStatus" "public"."pets_vaccinationstatus_enum",
                "lastDewormingDate" date,
                "dewormingType" character varying,
                "foodType" "public"."pets_foodtype_enum",
                "foodBrand" character varying,
                "mealsPerDay" "public"."pets_mealsperday_enum",
                "foodSensitivities" text DEFAULT 'None',
                "surgeries" text DEFAULT 'None',
                "previousDiseases" text DEFAULT 'None',
                "hospitalizations" text DEFAULT 'None',
                "additionalNotes" text,
                "microchipNumber" character varying(30),
                "photoUrl" character varying,
                "isNeutered" boolean,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_d01e9e7b4ada753c826720bee8b" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_bc9d71203a3ff2ca18176857e7" ON "pets" ("ownerId", "status")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_images" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "url" character varying NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_775f799e0181f91eefaa6ccd1de" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_pet_images_petId" ON "pet_images" ("petId")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_transfers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid,
                "fromOwnerId" uuid,
                "toOwnerId" uuid,
                "adminId" uuid,
                "reason" character varying(20) NOT NULL,
                "notes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_5c8cc1047f0f2719244ae0ffb83" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_pet_transfers_petId" ON "pet_transfers" ("petId")
        `);
    await queryRunner.query(`
            CREATE TABLE "addresses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "title" character varying(100) NOT NULL,
                "city" character varying(100) NOT NULL,
                "full_address" character varying(500) NOT NULL,
                "latitude" numeric(10, 7) NOT NULL,
                "longitude" numeric(10, 7) NOT NULL,
                "isDefault" boolean NOT NULL DEFAULT false,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_745d8f43d3af10ab8247465e450" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_52be2d5092d78524afe4efa164" ON "addresses" ("userId", "isDefault")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_95c93a584de49f0b0e13f75363" ON "addresses" ("userId")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."subscriptions_plan_enum" AS ENUM('free', 'monthly', 'yearly')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."subscriptions_status_enum" AS ENUM('active', 'inactive', 'pending_approval')
        `);
    await queryRunner.query(`
            CREATE TABLE "subscriptions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "plan" "public"."subscriptions_plan_enum" NOT NULL DEFAULT 'free',
                "status" "public"."subscriptions_status_enum" NOT NULL DEFAULT 'active',
                "planId" uuid,
                "startedAt" TIMESTAMP WITH TIME ZONE,
                "expiresAt" TIMESTAMP WITH TIME ZONE,
                "cancelledAt" TIMESTAMP WITH TIME ZONE,
                "cancelReason" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_7536cba909dd7584a4640cad7d" ON "subscriptions" ("planId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_fbdba4e2ac694cf8c9cecf4dc8" ON "subscriptions" ("userId")
        `);
    await queryRunner.query(`
            CREATE TABLE "user_notes" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "authorId" uuid,
                "content" text NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_e6cd579b582af97475256da96fb" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_5ab682486873d99b0e25bd5a50" ON "user_notes" ("userId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinics_type_enum" AS ENUM('clinic', 'hospital', 'specialty_clinic')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinics_verificationstatus_enum" AS ENUM('pending', 'approved', 'rejected', 'needs_edit')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinics_activitystatus_enum" AS ENUM('active', 'inactive', 'suspended')
        `);
    await queryRunner.query(`
            CREATE TABLE "clinics" (
                "userId" uuid NOT NULL,
                "name" character varying(150) NOT NULL,
                "type" "public"."clinics_type_enum" NOT NULL,
                "about" text,
                "licenseNumber" character varying(50),
                "registrationNumber" character varying(50),
                "foundedAt" date,
                "brandColor" character varying(7),
                "staffCount" integer NOT NULL DEFAULT '0',
                "phone" character varying(20) NOT NULL,
                "secondaryPhone" character varying(20),
                "website" character varying(200),
                "instagram" character varying(200),
                "province" character varying(100) NOT NULL,
                "city" character varying(100) NOT NULL,
                "postalCode" character varying(10),
                "address" text NOT NULL,
                "latitude" numeric(10, 7),
                "longitude" numeric(10, 7),
                "logoUrl" character varying,
                "coverImageUrl" character varying,
                "acceptsOnlineBooking" boolean NOT NULL DEFAULT true,
                "isListedInSearch" boolean NOT NULL DEFAULT true,
                "bookingCutoffHours" integer NOT NULL DEFAULT '2',
                "verificationStatus" "public"."clinics_verificationstatus_enum" NOT NULL DEFAULT 'pending',
                "activityStatus" "public"."clinics_activitystatus_enum" NOT NULL DEFAULT 'active',
                "panelNotifications" jsonb NOT NULL DEFAULT '{}',
                "inviteCode" character varying(20),
                "adminNotes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_d74a923455e6304648549ff1625" UNIQUE ("inviteCode"),
                CONSTRAINT "PK_9eff70f9557eeb21cb42be56051" PRIMARY KEY ("userId")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a2d0518524fc6a19d8e328f683" ON "clinics" ("city")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f5781392c314847d59e045ebfb" ON "clinics" ("verificationStatus")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_profiles_gender_enum" AS ENUM('male', 'female')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_profiles_verificationstatus_enum" AS ENUM('pending', 'approved', 'rejected')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_profiles_collaborationstatus_enum" AS ENUM('active', 'inactive', 'suspended')
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_profiles" (
                "userId" uuid NOT NULL,
                "medicalCouncilNumber" character varying NOT NULL,
                "nationalCode" character varying(10),
                "gender" "public"."vet_profiles_gender_enum",
                "bio" text,
                "city" character varying(100) NOT NULL,
                "primarySpecialty" character varying(100) NOT NULL,
                "subSpecialties" text array NOT NULL DEFAULT '{}',
                "highestDegree" character varying(100),
                "university" character varying(150),
                "yearsOfExperience" integer,
                "practiceMode" character varying(20),
                "graduationYear" integer,
                "languages" text array NOT NULL DEFAULT '{}',
                "clinicId" uuid,
                "clinicName" character varying(150),
                "clinicPhone" character varying(20),
                "clinicAddress" text,
                "instagram" character varying(100),
                "telegram" character varying(100),
                "linkedin" character varying(200),
                "verificationStatus" "public"."vet_profiles_verificationstatus_enum" NOT NULL DEFAULT 'pending',
                "collaborationStatus" "public"."vet_profiles_collaborationstatus_enum" NOT NULL DEFAULT 'active',
                "adminNotes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_57d9cf2f9f8411f08fd54a9660c" UNIQUE ("medicalCouncilNumber"),
                CONSTRAINT "PK_15c35c8300a39126527fe6099e5" PRIMARY KEY ("userId")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_592c96dac64093ce616c6b0186" ON "vet_profiles" ("clinicId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_778cf31be57b7602888182b1fb" ON "vet_profiles" ("city")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3295e3dfc3489852138a45d41d" ON "vet_profiles" ("verificationStatus")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_documents_status_enum" AS ENUM('pending', 'approved', 'rejected')
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_documents" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "title" character varying(150) NOT NULL,
                "originalName" character varying NOT NULL,
                "fileUrl" character varying NOT NULL,
                "mimeType" character varying NOT NULL,
                "sizeBytes" integer NOT NULL,
                "status" "public"."vet_documents_status_enum" NOT NULL DEFAULT 'pending',
                "rejectionReason" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_81dd4da37694070d1b09cb87fb2" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_6f973d27d913d82eafbd9d14c4" ON "vet_documents" ("vetId")
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_services" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "name" character varying(150) NOT NULL,
                "category" character varying(100) NOT NULL,
                "basePrice" integer NOT NULL,
                "durationMinutes" integer NOT NULL,
                "icon" character varying(50),
                "isActive" boolean NOT NULL DEFAULT true,
                "description" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_19cf5ba6c6a2a2ea697802b3e76" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_6a34e2809d4657f35662f6d300" ON "vet_services" ("vetId")
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_working_hours" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "dayOfWeek" smallint NOT NULL,
                "isActive" boolean NOT NULL DEFAULT false,
                "morningEnabled" boolean NOT NULL DEFAULT false,
                "morningStart" character varying(5),
                "morningEnd" character varying(5),
                "morningMaxAppointments" integer,
                "eveningEnabled" boolean NOT NULL DEFAULT false,
                "eveningStart" character varying(5),
                "eveningEnd" character varying(5),
                "eveningMaxAppointments" integer,
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_d6400325235d9dd3c0315f4de8e" UNIQUE ("vetId", "dayOfWeek"),
                CONSTRAINT "PK_c89e88d97c5944119b72016def8" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_reviews_status_enum" AS ENUM('pending', 'approved', 'rejected')
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_reviews" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "authorId" uuid,
                "reservationId" uuid,
                "rating" smallint NOT NULL,
                "comment" text NOT NULL,
                "reply" text,
                "repliedAt" TIMESTAMP WITH TIME ZONE,
                "status" "public"."vet_reviews_status_enum" NOT NULL DEFAULT 'pending',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_0452914896bcd114c047d20d3e8" UNIQUE ("reservationId"),
                CONSTRAINT "PK_29cee7808d481db6eeddccfb503" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_8f0bcbe6988ebf0697f0671b74" ON "vet_reviews" ("vetId", "status")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."vet_status_logs_type_enum" AS ENUM(
                'account_created',
                'verification_status',
                'collaboration_status'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_status_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "type" "public"."vet_status_logs_type_enum" NOT NULL,
                "status" character varying(50),
                "reason" text,
                "actorId" uuid,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_e0647d33a171b21e8e055851f07" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b92c9274afd547a17ce49aeb53" ON "vet_status_logs" ("vetId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_services" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "name" character varying(150) NOT NULL,
                "category" character varying(100) NOT NULL,
                "basePrice" integer NOT NULL,
                "durationMinutes" integer NOT NULL,
                "isActive" boolean NOT NULL DEFAULT true,
                "description" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_f351cd55bc942f6a5ac36abf3fe" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3cbeba6965a4de0bb3a25b5419" ON "clinic_services" ("clinicId")
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_working_hours" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "dayOfWeek" smallint NOT NULL,
                "isActive" boolean NOT NULL DEFAULT false,
                "morningEnabled" boolean NOT NULL DEFAULT false,
                "morningStart" character varying(5),
                "morningEnd" character varying(5),
                "morningMaxAppointments" integer,
                "eveningEnabled" boolean NOT NULL DEFAULT false,
                "eveningStart" character varying(5),
                "eveningEnd" character varying(5),
                "eveningMaxAppointments" integer,
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_0bccf85f51b14f429c7c37fe85e" UNIQUE ("clinicId", "dayOfWeek"),
                CONSTRAINT "PK_088fcd99dbf1c99df21e8b984de" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_images_category_enum" AS ENUM('exterior', 'interior', 'equipment', 'staff')
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_images" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "title" character varying(150) NOT NULL,
                "category" "public"."clinic_images_category_enum" NOT NULL,
                "fileUrl" character varying NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_b2c32a92f9312734dce880f4099" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_9d7b4cad367b0fdbf868d50012" ON "clinic_images" ("clinicId", "category")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_reviews_status_enum" AS ENUM('pending', 'approved', 'rejected')
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_reviews" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "authorId" uuid,
                "reservationId" uuid,
                "rating" smallint NOT NULL,
                "comment" text NOT NULL,
                "reply" text,
                "repliedAt" TIMESTAMP WITH TIME ZONE,
                "status" "public"."clinic_reviews_status_enum" NOT NULL DEFAULT 'pending',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_09c920a1e56114459f36d437df7" UNIQUE ("reservationId"),
                CONSTRAINT "PK_adff2f83c139d5a6a6e0f3cf0a7" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a28f60b22ce670d8e3dba92d23" ON "clinic_reviews" ("clinicId", "status")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_logs_type_enum" AS ENUM(
                'account_created',
                'verification_status',
                'activity_status',
                'schedule_changed'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "type" "public"."clinic_logs_type_enum" NOT NULL,
                "status" character varying(50),
                "reason" text,
                "actorId" uuid,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_7e8b58127bf6ebf172dd19745d6" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_26ca15c696e2a3412ea12a1ee1" ON "clinic_logs" ("clinicId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."one_time_tokens_purpose_enum" AS ENUM(
                'register',
                'google_exchange',
                'two_factor',
                'admin_password_reset'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "one_time_tokens" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "jti" character varying(64) NOT NULL,
                "purpose" "public"."one_time_tokens_purpose_enum" NOT NULL,
                "phoneNumber" character varying,
                "userId" uuid,
                "expiresAt" TIMESTAMP NOT NULL,
                "isUsed" boolean NOT NULL DEFAULT false,
                "failedAttempts" smallint NOT NULL DEFAULT '0',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_8e470cc9ffc1b2afa054304db17" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_70b83380b0cb728c7e1e69953f" ON "one_time_tokens" ("jti")
        `);
    await queryRunner.query(`
            CREATE TABLE "premium_plans" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "name" character varying(100) NOT NULL,
                "description" text,
                "isActive" boolean NOT NULL DEFAULT true,
                "color" character varying(7),
                "icon" character varying(50),
                "badge" character varying(50),
                "basePrice" integer NOT NULL,
                "periods" jsonb NOT NULL DEFAULT '[]',
                "features" jsonb NOT NULL DEFAULT '[]',
                "sortOrder" integer NOT NULL DEFAULT '0',
                "adminNotes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_d6f9002d160a64b766fa3698ed3" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "system_settings" (
                "group" character varying(50) NOT NULL,
                "values" jsonb NOT NULL DEFAULT '{}',
                "updatedById" uuid,
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_371cf2f19a911aabc296ff90709" PRIMARY KEY ("group")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."support_tickets_priority_enum" AS ENUM('low', 'normal', 'high')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."support_tickets_status_enum" AS ENUM('open', 'in_progress', 'resolved', 'closed')
        `);
    await queryRunner.query(`
            CREATE TABLE "support_tickets" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "number" SERIAL NOT NULL,
                "creatorId" uuid,
                "subject" character varying(200) NOT NULL,
                "category" character varying(100) NOT NULL DEFAULT 'general',
                "description" text NOT NULL,
                "relatedSection" character varying(100),
                "occurredAt" TIMESTAMP WITH TIME ZONE,
                "priority" "public"."support_tickets_priority_enum" NOT NULL DEFAULT 'normal',
                "status" "public"."support_tickets_status_enum" NOT NULL DEFAULT 'open',
                "attachments" jsonb NOT NULL DEFAULT '[]',
                "adminResponse" text,
                "resolvedAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_942e8d8f5df86100471d2324643" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_9596efc669175a39982290163e" ON "support_tickets" ("creatorId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ba7b1a2ed4051fb3b39ff95444" ON "support_tickets" ("status")
        `);
    await queryRunner.query(`
            CREATE TABLE "faq_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "question" character varying(300) NOT NULL,
                "answer" text NOT NULL,
                "category" character varying(30),
                "keywords" character varying(300),
                "sortOrder" integer NOT NULL DEFAULT '0',
                "isPublished" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_72fbce3e53149fa821abbf674ea" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "conversations" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "lastMessageAt" TIMESTAMP WITH TIME ZONE,
                "lastMessagePreview" character varying(200),
                "unreadByAdmin" integer NOT NULL DEFAULT '0',
                "unreadByUser" integer NOT NULL DEFAULT '0',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_a9b3b5d51da1c75242055338b59" UNIQUE ("userId"),
                CONSTRAINT "REL_a9b3b5d51da1c75242055338b5" UNIQUE ("userId"),
                CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b853c3320df7cf06b7bfa413c8" ON "conversations" ("lastMessageAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."chat_messages_senderrole_enum" AS ENUM('admin', 'user')
        `);
    await queryRunner.query(`
            CREATE TABLE "chat_messages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "conversationId" uuid NOT NULL,
                "senderRole" "public"."chat_messages_senderrole_enum" NOT NULL,
                "senderId" uuid,
                "body" text NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_40c55ee0e571e268b0d3cd37d10" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_2236ea1bb6d953060da89af916" ON "chat_messages" ("conversationId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."reservations_status_enum" AS ENUM(
                'pending',
                'confirmed',
                'completed',
                'cancelled',
                'no_show'
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."reservations_priority_enum" AS ENUM('normal', 'urgent', 'emergency')
        `);
    await queryRunner.query(`
            CREATE TABLE "reservations" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "number" SERIAL NOT NULL,
                "ownerId" uuid NOT NULL,
                "petId" uuid,
                "vetId" uuid,
                "clinicId" uuid,
                "serviceName" character varying(150) NOT NULL,
                "serviceDescription" text,
                "scheduledAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "durationMinutes" integer NOT NULL DEFAULT '30',
                "status" "public"."reservations_status_enum" NOT NULL DEFAULT 'pending',
                "priority" "public"."reservations_priority_enum" NOT NULL DEFAULT 'normal',
                "price" integer NOT NULL DEFAULT '0',
                "clinicNote" text,
                "cancelReason" text,
                "cancelledAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f03085c4f7637877dde14c4286" ON "reservations" ("status", "scheduledAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c7b5b03bc3f23a3f89dc97620f" ON "reservations" ("clinicId", "scheduledAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c5053124bb101c8850f2e4ffdc" ON "reservations" ("vetId", "scheduledAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_160bacf5781c42472b06cf9bc9" ON "reservations" ("ownerId")
        `);
    await queryRunner.query(`
            CREATE TABLE "reservation_notes" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "reservationId" uuid NOT NULL,
                "authorId" uuid,
                "title" character varying(120),
                "category" character varying(50),
                "text" text NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_0c67bf66f34b7c5fb23fbc48ca9" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_31c21defb59ff45f0b54c41249" ON "reservation_notes" ("reservationId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "reservation_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "reservationId" uuid NOT NULL,
                "type" character varying(50) NOT NULL,
                "message" text NOT NULL,
                "reason" character varying(200),
                "notes" text,
                "actorId" uuid,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_ff0f3306349ccf9e52f5e2a5987" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_1431c0ae3dadd8193c7d6ff7e2" ON "reservation_events" ("reservationId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payments_purpose_enum" AS ENUM('reservation', 'subscription')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payments_method_enum" AS ENUM('online', 'cash', 'wallet')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."payments_status_enum" AS ENUM('pending', 'success', 'failed', 'refunded')
        `);
    await queryRunner.query(`
            CREATE TABLE "payments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "number" SERIAL NOT NULL,
                "userId" uuid,
                "reservationId" uuid,
                "planId" uuid,
                "planMonths" integer,
                "purpose" "public"."payments_purpose_enum" NOT NULL DEFAULT 'reservation',
                "amount" integer NOT NULL,
                "discount" integer NOT NULL DEFAULT '0',
                "gatewayFee" integer NOT NULL DEFAULT '0',
                "finalAmount" integer NOT NULL,
                "method" "public"."payments_method_enum" NOT NULL DEFAULT 'online',
                "gateway" character varying(50),
                "status" "public"."payments_status_enum" NOT NULL DEFAULT 'pending',
                "gatewayReference" character varying(100),
                "rrn" character varying(100),
                "isSettled" boolean NOT NULL DEFAULT false,
                "paidAt" TIMESTAMP WITH TIME ZONE,
                "refundedAmount" integer NOT NULL DEFAULT '0',
                "refundedAt" TIMESTAMP WITH TIME ZONE,
                "refundReason" text,
                "timeline" jsonb NOT NULL DEFAULT '[]',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3cc6f3e2f26955eaa64fd7f9ea" ON "payments" ("status", "createdAt")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_a5fabcc0fe0fb93d88cbfbf52f" ON "payments" ("planId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_1221b304716c539fde3fb3cb8d" ON "payments" ("reservationId")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_d35cb3c13a18e1ea1705b2817b" ON "payments" ("userId")
        `);
    await queryRunner.query(`
            CREATE TABLE "admin_reports" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "title" character varying(200) NOT NULL,
                "type" character varying(30) NOT NULL,
                "status" character varying(20) NOT NULL,
                "dateFrom" date NOT NULL,
                "dateTo" date NOT NULL,
                "recordCount" integer,
                "fileSize" integer,
                "file" bytea,
                "createdById" uuid,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_8a995451e5cc2b0befa3ff76db8" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ed644e7d1f98c2a972111e863b" ON "admin_reports" ("createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."organizations_kind_enum" AS ENUM('petshop', 'shelter')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."organizations_verificationstatus_enum" AS ENUM('pending', 'approved', 'rejected', 'needs_edit')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."organizations_activitystatus_enum" AS ENUM('active', 'inactive', 'suspended')
        `);
    await queryRunner.query(`
            CREATE TABLE "organizations" (
                "userId" uuid NOT NULL,
                "kind" "public"."organizations_kind_enum" NOT NULL,
                "name" character varying(150) NOT NULL,
                "about" text,
                "licenseNumber" character varying(50),
                "phone" character varying(20) NOT NULL,
                "secondaryPhone" character varying(20),
                "website" character varying(200),
                "instagram" character varying(200),
                "province" character varying(100) NOT NULL,
                "city" character varying(100) NOT NULL,
                "address" text NOT NULL,
                "latitude" numeric(10, 7),
                "longitude" numeric(10, 7),
                "logoUrl" character varying,
                "photos" jsonb NOT NULL DEFAULT '[]',
                "shifts" jsonb NOT NULL DEFAULT '[]',
                "categories" jsonb NOT NULL DEFAULT '[]',
                "services" jsonb NOT NULL DEFAULT '[]',
                "animals" jsonb NOT NULL DEFAULT '[]',
                "capacity" integer,
                "verificationStatus" "public"."organizations_verificationstatus_enum" NOT NULL DEFAULT 'pending',
                "activityStatus" "public"."organizations_activitystatus_enum" NOT NULL DEFAULT 'active',
                "adminNotes" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_d2656076ffa800cd40418456b71" PRIMARY KEY ("userId")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_15d7434b22ca172a253c16bf82" ON "organizations" ("kind", "city")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_0f085c4c988c41b351a52a3a14" ON "organizations" ("kind", "verificationStatus")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."organization_reviews_status_enum" AS ENUM('pending', 'approved', 'rejected')
        `);
    await queryRunner.query(`
            CREATE TABLE "organization_reviews" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "organizationId" uuid NOT NULL,
                "authorId" uuid,
                "rating" smallint NOT NULL,
                "comment" text NOT NULL,
                "reply" text,
                "repliedAt" TIMESTAMP WITH TIME ZONE,
                "status" "public"."organization_reviews_status_enum" NOT NULL DEFAULT 'pending',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_97f838b418db8c0be4269dc77e2" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_1cea12fee1e54298e5b1814b07" ON "organization_reviews" ("organizationId", "status")
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_roles" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "name" character varying(100) NOT NULL,
                "color" character varying(7),
                "permissions" jsonb NOT NULL DEFAULT '[]',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_682b04e622107c4aa8bfb547c99" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_57ff130b9b1247a6b4e79f64eb" ON "clinic_roles" ("clinicId", "name")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_members_membertype_enum" AS ENUM(
                'vet',
                'secretary',
                'technician',
                'assistant',
                'other'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_members" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "userId" uuid NOT NULL,
                "roleId" uuid,
                "memberType" "public"."clinic_members_membertype_enum" NOT NULL,
                "jobTitle" character varying(100),
                "isActive" boolean NOT NULL DEFAULT true,
                "workingHours" jsonb NOT NULL DEFAULT '[]',
                "serviceIds" jsonb NOT NULL DEFAULT '[]',
                "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_eaa3242ed909848b0c0095d1fca" UNIQUE ("userId"),
                CONSTRAINT "REL_eaa3242ed909848b0c0095d1fc" UNIQUE ("userId"),
                CONSTRAINT "PK_2781a59bf5be5824a40c925edc1" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_d82b978f8ef199ba860ab0173d" ON "clinic_members" ("clinicId")
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_patients" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "petId" uuid NOT NULL,
                "vetId" uuid,
                "firstVisitAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "medicalNotes" text,
                "archivedAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_e4b871c6733d596d35fe3e27628" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_d6c52980860bce5d367b21c0a5" ON "clinic_patients" ("clinicId", "petId")
        `);
    await queryRunner.query(`
            CREATE TABLE "patient_records" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "petId" uuid NOT NULL,
                "vetId" uuid,
                "type" character varying(50) NOT NULL DEFAULT 'visit',
                "title" character varying(200) NOT NULL,
                "recordedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "result" text,
                "aiSummary" text,
                "images" jsonb NOT NULL DEFAULT '[]',
                "prescriptions" jsonb NOT NULL DEFAULT '[]',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_146301514bbccff6c5138b36db4" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_5b78fe11bd889ce9eb9761015f" ON "patient_records" ("clinicId", "petId", "recordedAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."favorite_providers_providertype_enum" AS ENUM('vet', 'clinic')
        `);
    await queryRunner.query(`
            CREATE TABLE "favorite_providers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "providerType" "public"."favorite_providers_providertype_enum" NOT NULL,
                "providerId" uuid NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_d6ca5c9344d13adf56b1d245d58" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_e89c022aadd60e41ed2e512750" ON "favorite_providers" ("userId", "providerType", "providerId")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_join_requests_origin_enum" AS ENUM('vet', 'clinic')
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."clinic_join_requests_status_enum" AS ENUM('pending', 'approved', 'declined', 'cancelled')
        `);
    await queryRunner.query(`
            CREATE TABLE "clinic_join_requests" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "clinicId" uuid NOT NULL,
                "vetId" uuid NOT NULL,
                "origin" "public"."clinic_join_requests_origin_enum" NOT NULL,
                "status" "public"."clinic_join_requests_status_enum" NOT NULL DEFAULT 'pending',
                "message" character varying(500),
                "decidedAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a1159a336db72d745b4a88585bb" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c436ae920b5b5652d1643768d4" ON "clinic_join_requests" ("vetId", "status")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_1e5a78579c0a240a1b292f0f15" ON "clinic_join_requests" ("clinicId", "status")
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_patients" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "petId" uuid NOT NULL,
                "firstVisitAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "medicalNotes" text,
                "archivedAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_dcbde70ee2a6208b975e4289e01" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_c37ae5fb8127430baf568dbde7" ON "vet_patients" ("vetId", "petId")
        `);
    await queryRunner.query(`
            CREATE TABLE "vet_patient_records" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vetId" uuid NOT NULL,
                "petId" uuid NOT NULL,
                "type" character varying(50) NOT NULL DEFAULT 'visit',
                "title" character varying(200) NOT NULL,
                "recordedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "result" text,
                "aiSummary" text,
                "images" jsonb NOT NULL DEFAULT '[]',
                "prescriptions" jsonb NOT NULL DEFAULT '[]',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_89e889c4db7f8d99134950e3991" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c17991b13e542bc77f73ad56b2" ON "vet_patient_records" ("vetId", "petId", "recordedAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_weights" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "weightKg" double precision NOT NULL,
                "measuredAt" date NOT NULL,
                "note" text,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_4274030288da24a5c0c27d11212" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_c3c90dfe24b41d0055013e68a6" ON "pet_weights" ("petId", "measuredAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pet_events_type_enum" AS ENUM(
                'vaccination',
                'deworming',
                'grooming',
                'vet_visit',
                'illness',
                'injury',
                'medication',
                'training',
                'birthday',
                'other'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "type" "public"."pet_events_type_enum" NOT NULL,
                "title" character varying(150) NOT NULL,
                "note" text,
                "eventAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_ab30073479db285ae98ddfd15ed" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4b2d216a68749c7d5caddaf336" ON "pet_events" ("petId", "eventAt")
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_medications" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "name" character varying(150) NOT NULL,
                "dosage" character varying(100),
                "frequency" character varying(100),
                "startDate" date NOT NULL,
                "endDate" date,
                "notes" text,
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_6da2b1764db3a812dc52233ec92" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_ecb3a9deae0a1d8e19f8c1eaf6" ON "pet_medications" ("petId", "isActive")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."pet_surgeries_status_enum" AS ENUM('scheduled', 'done', 'cancelled')
        `);
    await queryRunner.query(`
            CREATE TABLE "pet_surgeries" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "petId" uuid NOT NULL,
                "name" character varying(150) NOT NULL,
                "surgeryDate" date NOT NULL,
                "vetName" character varying(150),
                "clinicName" character varying(150),
                "notes" text,
                "status" "public"."pet_surgeries_status_enum" NOT NULL DEFAULT 'done',
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_3e4cbc356748e0a6c8edec835d7" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b2b51d40f5fb8ea312ae5c0f1e" ON "pet_surgeries" ("petId", "surgeryDate")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."notifications_type_enum" AS ENUM(
                'reservation',
                'vaccine_reminder',
                'medication_reminder',
                'checkup_reminder',
                'payment',
                'discount',
                'system',
                'general'
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "notifications" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "type" "public"."notifications_type_enum" NOT NULL,
                "title" character varying(200) NOT NULL,
                "body" text NOT NULL,
                "data" jsonb NOT NULL DEFAULT '{}',
                "dedupeKey" character varying(200),
                "readAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_c62de5d9997d20f505ce779812" ON "notifications" ("userId", "dedupeKey")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_21e65af2f4f242d4c85a92aff4" ON "notifications" ("userId", "createdAt")
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."device_tokens_platform_enum" AS ENUM('android', 'ios', 'web')
        `);
    await queryRunner.query(`
            CREATE TABLE "device_tokens" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "userId" uuid NOT NULL,
                "token" character varying NOT NULL,
                "platform" "public"."device_tokens_platform_enum" NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_977e24c520c49436d08e5eeea8a" UNIQUE ("token"),
                CONSTRAINT "PK_84700be257607cfb1f9dc2e52c3" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_511957e3e8443429dc3fb00120" ON "device_tokens" ("userId")
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_vaccines"
            ADD CONSTRAINT "FK_f112995db54b089f263c766df70" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_vaccines"
            ADD CONSTRAINT "FK_pet_vaccines_vetId" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_documents"
            ADD CONSTRAINT "FK_9bfd807a874e0b2362386a4469b" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_documents"
            ADD CONSTRAINT "FK_pet_documents_vetId" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pets"
            ADD CONSTRAINT "FK_275e1bb3fdeea68f8356d8e1ebb" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_images"
            ADD CONSTRAINT "FK_pet_images_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers"
            ADD CONSTRAINT "FK_pet_transfers_petId" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers"
            ADD CONSTRAINT "FK_pet_transfers_fromOwnerId" FOREIGN KEY ("fromOwnerId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers"
            ADD CONSTRAINT "FK_pet_transfers_toOwnerId" FOREIGN KEY ("toOwnerId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers"
            ADD CONSTRAINT "FK_pet_transfers_adminId" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "addresses"
            ADD CONSTRAINT "FK_95c93a584de49f0b0e13f753630" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions"
            ADD CONSTRAINT "FK_fbdba4e2ac694cf8c9cecf4dc84" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "user_notes"
            ADD CONSTRAINT "FK_cd13557cfab6f0727b1976c0a0f" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "user_notes"
            ADD CONSTRAINT "FK_ec1f0a52930aad8918410142bc1" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinics"
            ADD CONSTRAINT "FK_9eff70f9557eeb21cb42be56051" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_profiles"
            ADD CONSTRAINT "FK_15c35c8300a39126527fe6099e5" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_profiles"
            ADD CONSTRAINT "FK_592c96dac64093ce616c6b0186f" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_documents"
            ADD CONSTRAINT "FK_6f973d27d913d82eafbd9d14c4a" FOREIGN KEY ("vetId") REFERENCES "vet_profiles"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_services"
            ADD CONSTRAINT "FK_6a34e2809d4657f35662f6d3008" FOREIGN KEY ("vetId") REFERENCES "vet_profiles"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_working_hours"
            ADD CONSTRAINT "FK_c1bb6aee65d3b0791f88d077805" FOREIGN KEY ("vetId") REFERENCES "vet_profiles"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews"
            ADD CONSTRAINT "FK_e12958a222f585b10f1e9126b50" FOREIGN KEY ("vetId") REFERENCES "vet_profiles"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews"
            ADD CONSTRAINT "FK_7a54140b58ebbe3abcdbb17be7a" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_status_logs"
            ADD CONSTRAINT "FK_c86b1225572a816a053638c255a" FOREIGN KEY ("vetId") REFERENCES "vet_profiles"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_status_logs"
            ADD CONSTRAINT "FK_b426a9f205da92ee7144fb4b13d" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_services"
            ADD CONSTRAINT "FK_3cbeba6965a4de0bb3a25b54195" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_working_hours"
            ADD CONSTRAINT "FK_f43afd7497d314772c23e9ee144" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_images"
            ADD CONSTRAINT "FK_26f4349491874e6c171a10eb314" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews"
            ADD CONSTRAINT "FK_a24c446fce8b011e699278c5b08" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews"
            ADD CONSTRAINT "FK_ecef83fdbd25e2a048713f53e4e" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_logs"
            ADD CONSTRAINT "FK_e75b58e8d1dbe7975afbd673593" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_logs"
            ADD CONSTRAINT "FK_099580b3fa3677da135b136bbeb" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "support_tickets"
            ADD CONSTRAINT "FK_9596efc669175a39982290163ee" FOREIGN KEY ("creatorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "conversations"
            ADD CONSTRAINT "FK_a9b3b5d51da1c75242055338b59" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "chat_messages"
            ADD CONSTRAINT "FK_45745953065384cc9c4264c2a3d" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_160bacf5781c42472b06cf9bc92" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_476606fc10fedf0e6c358f70b3d" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_6607528594baaf9a995e2d7e2d6" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_dcb42695d2f8a0fe14b66d60374" FOREIGN KEY ("clinicId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_notes"
            ADD CONSTRAINT "FK_226040b9928bba995743354a69f" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_notes"
            ADD CONSTRAINT "FK_e506f314cf256127e42da7671a1" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_events"
            ADD CONSTRAINT "FK_754868997ca88b81b72240b726c" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "FK_d35cb3c13a18e1ea1705b2817b1" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "FK_1221b304716c539fde3fb3cb8db" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "admin_reports"
            ADD CONSTRAINT "FK_e0f6fd0517b6a7e55161fda753f" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "organizations"
            ADD CONSTRAINT "FK_d2656076ffa800cd40418456b71" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "organization_reviews"
            ADD CONSTRAINT "FK_e2ddfe2a3726fbe76b5b1c0484a" FOREIGN KEY ("organizationId") REFERENCES "organizations"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "organization_reviews"
            ADD CONSTRAINT "FK_7ac2ba9e6d7ee1712d95f146946" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_roles"
            ADD CONSTRAINT "FK_c97fe487e214bd2ef2526cd50d5" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members"
            ADD CONSTRAINT "FK_d82b978f8ef199ba860ab0173d7" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members"
            ADD CONSTRAINT "FK_eaa3242ed909848b0c0095d1fca" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members"
            ADD CONSTRAINT "FK_614db7d4f285b1503e295a05402" FOREIGN KEY ("roleId") REFERENCES "clinic_roles"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients"
            ADD CONSTRAINT "FK_afa8a55d8f9eb4797569946f562" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients"
            ADD CONSTRAINT "FK_eb807e24d97deaaa69bd848a573" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients"
            ADD CONSTRAINT "FK_e4e4a45479dbbd7a8235e1de816" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records"
            ADD CONSTRAINT "FK_c4e09996e9f740b5d1d3e18f58b" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records"
            ADD CONSTRAINT "FK_6720566c1701434b4e59e0c8048" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records"
            ADD CONSTRAINT "FK_cb4937c6c26defa9cbae6443efd" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "favorite_providers"
            ADD CONSTRAINT "FK_3e3a9634f44c6a487818acde2c2" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_join_requests"
            ADD CONSTRAINT "FK_7541b93f6b788bf427257ff5cda" FOREIGN KEY ("clinicId") REFERENCES "clinics"("userId") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_join_requests"
            ADD CONSTRAINT "FK_919dd5f41c8a6dfc10c0a3bbb9a" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patients"
            ADD CONSTRAINT "FK_8b07e7740b8b11e1c8ccec1f461" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patients"
            ADD CONSTRAINT "FK_0c5cb61b6948e976d62e54e6fb9" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patient_records"
            ADD CONSTRAINT "FK_545395437acf700016af2cd5768" FOREIGN KEY ("vetId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patient_records"
            ADD CONSTRAINT "FK_883a3a26a911f1b00cacd80507f" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_weights"
            ADD CONSTRAINT "FK_2404db6b2cebae6e835ce852adf" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_events"
            ADD CONSTRAINT "FK_920373921023322e8d4879e2ddf" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_medications"
            ADD CONSTRAINT "FK_f4fd0f01fdd33413d30832087e8" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_surgeries"
            ADD CONSTRAINT "FK_cbe414988ca9d266a47e38ec733" FOREIGN KEY ("petId") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "notifications"
            ADD CONSTRAINT "FK_692a909ee0fa9383e7859f9b406" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "device_tokens"
            ADD CONSTRAINT "FK_511957e3e8443429dc3fb00120c" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "CHK_payments_refund" CHECK ("refundedAmount" >= 0 AND "refundedAmount" <= "finalAmount")
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions"
            ADD CONSTRAINT "FK_7536cba909dd7584a4640cad7d5" FOREIGN KEY ("planId") REFERENCES "premium_plans"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews"
            ADD CONSTRAINT "FK_0452914896bcd114c047d20d3e8" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews"
            ADD CONSTRAINT "FK_09c920a1e56114459f36d437df7" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "FK_a5fabcc0fe0fb93d88cbfbf52fc" FOREIGN KEY ("planId") REFERENCES "premium_plans"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        `);

    // Numbers people see start high enough to look like numbers.
    await queryRunner.query(
      `ALTER SEQUENCE "reservations_number_seq" RESTART WITH 10001`,
    );
    await queryRunner.query(
      `ALTER SEQUENCE "payments_number_seq" RESTART WITH 100001`,
    );

    // The first Admin account.
    await queryRunner.query(
      `INSERT INTO "users" ("username", "phoneNumber", "password", "role", "isPhoneVerified", "isEmailVerified") VALUES ($1, $2, $3, 'admin', true, false)`,
      [ADMIN_USERNAME, `admin_${ADMIN_USERNAME}`, ADMIN_PASSWORD_HASH],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "FK_a5fabcc0fe0fb93d88cbfbf52fc"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews" DROP CONSTRAINT "FK_09c920a1e56114459f36d437df7"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews" DROP CONSTRAINT "FK_0452914896bcd114c047d20d3e8"
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_7536cba909dd7584a4640cad7d5"
        `);
    await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "CHK_payments_refund"
        `);
    await queryRunner.query(`
            ALTER TABLE "device_tokens" DROP CONSTRAINT "FK_511957e3e8443429dc3fb00120c"
        `);
    await queryRunner.query(`
            ALTER TABLE "notifications" DROP CONSTRAINT "FK_692a909ee0fa9383e7859f9b406"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_surgeries" DROP CONSTRAINT "FK_cbe414988ca9d266a47e38ec733"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_medications" DROP CONSTRAINT "FK_f4fd0f01fdd33413d30832087e8"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_events" DROP CONSTRAINT "FK_920373921023322e8d4879e2ddf"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_weights" DROP CONSTRAINT "FK_2404db6b2cebae6e835ce852adf"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patient_records" DROP CONSTRAINT "FK_883a3a26a911f1b00cacd80507f"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patient_records" DROP CONSTRAINT "FK_545395437acf700016af2cd5768"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patients" DROP CONSTRAINT "FK_0c5cb61b6948e976d62e54e6fb9"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_patients" DROP CONSTRAINT "FK_8b07e7740b8b11e1c8ccec1f461"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_join_requests" DROP CONSTRAINT "FK_919dd5f41c8a6dfc10c0a3bbb9a"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_join_requests" DROP CONSTRAINT "FK_7541b93f6b788bf427257ff5cda"
        `);
    await queryRunner.query(`
            ALTER TABLE "favorite_providers" DROP CONSTRAINT "FK_3e3a9634f44c6a487818acde2c2"
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records" DROP CONSTRAINT "FK_cb4937c6c26defa9cbae6443efd"
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records" DROP CONSTRAINT "FK_6720566c1701434b4e59e0c8048"
        `);
    await queryRunner.query(`
            ALTER TABLE "patient_records" DROP CONSTRAINT "FK_c4e09996e9f740b5d1d3e18f58b"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients" DROP CONSTRAINT "FK_e4e4a45479dbbd7a8235e1de816"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients" DROP CONSTRAINT "FK_eb807e24d97deaaa69bd848a573"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_patients" DROP CONSTRAINT "FK_afa8a55d8f9eb4797569946f562"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members" DROP CONSTRAINT "FK_614db7d4f285b1503e295a05402"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members" DROP CONSTRAINT "FK_eaa3242ed909848b0c0095d1fca"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_members" DROP CONSTRAINT "FK_d82b978f8ef199ba860ab0173d7"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_roles" DROP CONSTRAINT "FK_c97fe487e214bd2ef2526cd50d5"
        `);
    await queryRunner.query(`
            ALTER TABLE "organization_reviews" DROP CONSTRAINT "FK_7ac2ba9e6d7ee1712d95f146946"
        `);
    await queryRunner.query(`
            ALTER TABLE "organization_reviews" DROP CONSTRAINT "FK_e2ddfe2a3726fbe76b5b1c0484a"
        `);
    await queryRunner.query(`
            ALTER TABLE "organizations" DROP CONSTRAINT "FK_d2656076ffa800cd40418456b71"
        `);
    await queryRunner.query(`
            ALTER TABLE "admin_reports" DROP CONSTRAINT "FK_e0f6fd0517b6a7e55161fda753f"
        `);
    await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "FK_1221b304716c539fde3fb3cb8db"
        `);
    await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "FK_d35cb3c13a18e1ea1705b2817b1"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_events" DROP CONSTRAINT "FK_754868997ca88b81b72240b726c"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_notes" DROP CONSTRAINT "FK_e506f314cf256127e42da7671a1"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservation_notes" DROP CONSTRAINT "FK_226040b9928bba995743354a69f"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_dcb42695d2f8a0fe14b66d60374"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_6607528594baaf9a995e2d7e2d6"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_476606fc10fedf0e6c358f70b3d"
        `);
    await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_160bacf5781c42472b06cf9bc92"
        `);
    await queryRunner.query(`
            ALTER TABLE "chat_messages" DROP CONSTRAINT "FK_45745953065384cc9c4264c2a3d"
        `);
    await queryRunner.query(`
            ALTER TABLE "conversations" DROP CONSTRAINT "FK_a9b3b5d51da1c75242055338b59"
        `);
    await queryRunner.query(`
            ALTER TABLE "support_tickets" DROP CONSTRAINT "FK_9596efc669175a39982290163ee"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_logs" DROP CONSTRAINT "FK_099580b3fa3677da135b136bbeb"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_logs" DROP CONSTRAINT "FK_e75b58e8d1dbe7975afbd673593"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews" DROP CONSTRAINT "FK_ecef83fdbd25e2a048713f53e4e"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_reviews" DROP CONSTRAINT "FK_a24c446fce8b011e699278c5b08"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_images" DROP CONSTRAINT "FK_26f4349491874e6c171a10eb314"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_working_hours" DROP CONSTRAINT "FK_f43afd7497d314772c23e9ee144"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinic_services" DROP CONSTRAINT "FK_3cbeba6965a4de0bb3a25b54195"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_status_logs" DROP CONSTRAINT "FK_b426a9f205da92ee7144fb4b13d"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_status_logs" DROP CONSTRAINT "FK_c86b1225572a816a053638c255a"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews" DROP CONSTRAINT "FK_7a54140b58ebbe3abcdbb17be7a"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_reviews" DROP CONSTRAINT "FK_e12958a222f585b10f1e9126b50"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_working_hours" DROP CONSTRAINT "FK_c1bb6aee65d3b0791f88d077805"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_services" DROP CONSTRAINT "FK_6a34e2809d4657f35662f6d3008"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_documents" DROP CONSTRAINT "FK_6f973d27d913d82eafbd9d14c4a"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_profiles" DROP CONSTRAINT "FK_592c96dac64093ce616c6b0186f"
        `);
    await queryRunner.query(`
            ALTER TABLE "vet_profiles" DROP CONSTRAINT "FK_15c35c8300a39126527fe6099e5"
        `);
    await queryRunner.query(`
            ALTER TABLE "clinics" DROP CONSTRAINT "FK_9eff70f9557eeb21cb42be56051"
        `);
    await queryRunner.query(`
            ALTER TABLE "user_notes" DROP CONSTRAINT "FK_ec1f0a52930aad8918410142bc1"
        `);
    await queryRunner.query(`
            ALTER TABLE "user_notes" DROP CONSTRAINT "FK_cd13557cfab6f0727b1976c0a0f"
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_fbdba4e2ac694cf8c9cecf4dc84"
        `);
    await queryRunner.query(`
            ALTER TABLE "addresses" DROP CONSTRAINT "FK_95c93a584de49f0b0e13f753630"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers" DROP CONSTRAINT "FK_pet_transfers_adminId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers" DROP CONSTRAINT "FK_pet_transfers_toOwnerId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers" DROP CONSTRAINT "FK_pet_transfers_fromOwnerId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_transfers" DROP CONSTRAINT "FK_pet_transfers_petId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_images" DROP CONSTRAINT "FK_pet_images_petId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pets" DROP CONSTRAINT "FK_275e1bb3fdeea68f8356d8e1ebb"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_documents" DROP CONSTRAINT "FK_pet_documents_vetId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_documents" DROP CONSTRAINT "FK_9bfd807a874e0b2362386a4469b"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_vaccines" DROP CONSTRAINT "FK_pet_vaccines_vetId"
        `);
    await queryRunner.query(`
            ALTER TABLE "pet_vaccines" DROP CONSTRAINT "FK_f112995db54b089f263c766df70"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_511957e3e8443429dc3fb00120"
        `);
    await queryRunner.query(`
            DROP TABLE "device_tokens"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."device_tokens_platform_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_21e65af2f4f242d4c85a92aff4"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c62de5d9997d20f505ce779812"
        `);
    await queryRunner.query(`
            DROP TABLE "notifications"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."notifications_type_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_b2b51d40f5fb8ea312ae5c0f1e"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_surgeries"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pet_surgeries_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_ecb3a9deae0a1d8e19f8c1eaf6"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_medications"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_4b2d216a68749c7d5caddaf336"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_events"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pet_events_type_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c3c90dfe24b41d0055013e68a6"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_weights"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c17991b13e542bc77f73ad56b2"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_patient_records"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c37ae5fb8127430baf568dbde7"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_patients"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_1e5a78579c0a240a1b292f0f15"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c436ae920b5b5652d1643768d4"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_join_requests"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_join_requests_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_join_requests_origin_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_e89c022aadd60e41ed2e512750"
        `);
    await queryRunner.query(`
            DROP TABLE "favorite_providers"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."favorite_providers_providertype_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_5b78fe11bd889ce9eb9761015f"
        `);
    await queryRunner.query(`
            DROP TABLE "patient_records"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_d6c52980860bce5d367b21c0a5"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_patients"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_d82b978f8ef199ba860ab0173d"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_members"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_members_membertype_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_57ff130b9b1247a6b4e79f64eb"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_roles"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_1cea12fee1e54298e5b1814b07"
        `);
    await queryRunner.query(`
            DROP TABLE "organization_reviews"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."organization_reviews_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_0f085c4c988c41b351a52a3a14"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_15d7434b22ca172a253c16bf82"
        `);
    await queryRunner.query(`
            DROP TABLE "organizations"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."organizations_activitystatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."organizations_verificationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."organizations_kind_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_ed644e7d1f98c2a972111e863b"
        `);
    await queryRunner.query(`
            DROP TABLE "admin_reports"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_d35cb3c13a18e1ea1705b2817b"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_1221b304716c539fde3fb3cb8d"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_a5fabcc0fe0fb93d88cbfbf52f"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_3cc6f3e2f26955eaa64fd7f9ea"
        `);
    await queryRunner.query(`
            DROP TABLE "payments"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_method_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."payments_purpose_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_1431c0ae3dadd8193c7d6ff7e2"
        `);
    await queryRunner.query(`
            DROP TABLE "reservation_events"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_31c21defb59ff45f0b54c41249"
        `);
    await queryRunner.query(`
            DROP TABLE "reservation_notes"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_160bacf5781c42472b06cf9bc9"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c5053124bb101c8850f2e4ffdc"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_c7b5b03bc3f23a3f89dc97620f"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_f03085c4f7637877dde14c4286"
        `);
    await queryRunner.query(`
            DROP TABLE "reservations"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."reservations_priority_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."reservations_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_2236ea1bb6d953060da89af916"
        `);
    await queryRunner.query(`
            DROP TABLE "chat_messages"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."chat_messages_senderrole_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_b853c3320df7cf06b7bfa413c8"
        `);
    await queryRunner.query(`
            DROP TABLE "conversations"
        `);
    await queryRunner.query(`
            DROP TABLE "faq_items"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_ba7b1a2ed4051fb3b39ff95444"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_9596efc669175a39982290163e"
        `);
    await queryRunner.query(`
            DROP TABLE "support_tickets"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."support_tickets_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."support_tickets_priority_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "system_settings"
        `);
    await queryRunner.query(`
            DROP TABLE "premium_plans"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_70b83380b0cb728c7e1e69953f"
        `);
    await queryRunner.query(`
            DROP TABLE "one_time_tokens"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."one_time_tokens_purpose_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_26ca15c696e2a3412ea12a1ee1"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_logs"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_logs_type_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_a28f60b22ce670d8e3dba92d23"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_reviews"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_reviews_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_9d7b4cad367b0fdbf868d50012"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_images"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinic_images_category_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_working_hours"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_3cbeba6965a4de0bb3a25b5419"
        `);
    await queryRunner.query(`
            DROP TABLE "clinic_services"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_b92c9274afd547a17ce49aeb53"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_status_logs"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_status_logs_type_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_8f0bcbe6988ebf0697f0671b74"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_reviews"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_reviews_status_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_working_hours"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_6a34e2809d4657f35662f6d300"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_services"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_6f973d27d913d82eafbd9d14c4"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_documents"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_documents_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_3295e3dfc3489852138a45d41d"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_778cf31be57b7602888182b1fb"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_592c96dac64093ce616c6b0186"
        `);
    await queryRunner.query(`
            DROP TABLE "vet_profiles"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_profiles_collaborationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_profiles_verificationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."vet_profiles_gender_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_f5781392c314847d59e045ebfb"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_a2d0518524fc6a19d8e328f683"
        `);
    await queryRunner.query(`
            DROP TABLE "clinics"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinics_activitystatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinics_verificationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."clinics_type_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_5ab682486873d99b0e25bd5a50"
        `);
    await queryRunner.query(`
            DROP TABLE "user_notes"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_fbdba4e2ac694cf8c9cecf4dc8"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_7536cba909dd7584a4640cad7d"
        `);
    await queryRunner.query(`
            DROP TABLE "subscriptions"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."subscriptions_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."subscriptions_plan_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_95c93a584de49f0b0e13f75363"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_52be2d5092d78524afe4efa164"
        `);
    await queryRunner.query(`
            DROP TABLE "addresses"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_pet_transfers_petId"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_transfers"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_pet_images_petId"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_images"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_bc9d71203a3ff2ca18176857e7"
        `);
    await queryRunner.query(`
            DROP TABLE "pets"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_mealsperday_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_foodtype_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_vaccinationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_healthstatus_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_approximateage_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_gender_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_type_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."pets_status_enum"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_9bfd807a874e0b2362386a4469"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_documents"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_f112995db54b089f263c766df7"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_04ee66091280b52fdd50923cf2"
        `);
    await queryRunner.query(`
            DROP TABLE "pet_vaccines"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_58625116ebfab4361d826462bf"
        `);
    await queryRunner.query(`
            DROP TABLE "otps"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."otps_purpose_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "users"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."users_role_enum"
        `);
  }
}
