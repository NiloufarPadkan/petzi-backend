import { vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { VetPracticeMode } from './vet-panel.constants.js';
import type { RegisterVetDto } from './dto/vet-registration.dto.js';
import { VetRegistrationService } from './vet-registration.service.js';

const dto: RegisterVetDto = {
  firstName: 'سارا',
  lastName: 'احمدی',
  phoneNumber: '09123456789',
  registrationToken: 'token',
  medicalCouncilNumber: '12345',
  primarySpecialty: 'جراحی',
  yearsOfExperience: 5,
  university: 'دانشگاه تهران',
  practiceMode: VetPracticeMode.INDEPENDENT,
  password: 'SecurePass1!',
  acceptTerms: true,
};

function setup(opts: { phoneTaken?: boolean; councilTaken?: boolean } = {}) {
  const auth = {
    consumeRegistrationToken: vi.fn().mockResolvedValue(undefined),
    buildAuthResponse: vi.fn().mockResolvedValue({ accessToken: 'jwt' }),
  };
  const users = {
    findByPhone: vi.fn().mockResolvedValue(opts.phoneTaken ? {} : null),
    findByEmail: vi.fn().mockResolvedValue(null),
  };
  const profiles = {
    exists: vi.fn().mockResolvedValue(opts.councilTaken ?? false),
  };
  const manager = {
    create: vi.fn((_entity: unknown, value: object) => value),
    save: vi.fn((value: object) =>
      Promise.resolve({ id: 'vet-1', ...value }),
    ),
    insert: vi.fn().mockResolvedValue(undefined),
  };
  const dataSource = {
    transaction: vi.fn((fn: (m: typeof manager) => unknown) => fn(manager)),
  };
  const service = new VetRegistrationService(
    dataSource as never,
    auth as never,
    users as never,
    profiles as never,
  );
  return { service, auth, manager };
}

describe('VetRegistrationService', () => {
  it('creates a vet user and a pending profile, then signs in', async () => {
    const { service, auth, manager } = setup();
    await expect(service.register(dto)).resolves.toEqual({
      accessToken: 'jwt',
    });
    expect(auth.consumeRegistrationToken).toHaveBeenCalledWith(
      'token',
      expect.any(String),
    );
    const saved = manager.save.mock.calls.map(
      (c) => c[0] as Record<string, unknown>,
    );
    expect(saved[0]).toMatchObject({
      role: 'vet',
      fullName: 'سارا احمدی',
      isPhoneVerified: true,
    });
    expect(saved[0].password).not.toBe(dto.password);
    expect(saved[1]).toMatchObject({
      medicalCouncilNumber: '12345',
      yearsOfExperience: 5,
      practiceMode: 'independent',
      city: 'تهران',
    });
  });

  it('rejects a phone number that is already registered', async () => {
    const { service, auth } = setup({ phoneTaken: true });
    await expect(service.register(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(auth.consumeRegistrationToken).not.toHaveBeenCalled();
  });

  it('rejects a medical council number that is already registered', async () => {
    const { service } = setup({ councilTaken: true });
    await expect(service.register(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
