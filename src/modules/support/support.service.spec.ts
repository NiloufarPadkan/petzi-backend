import { vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateFaqDto, UpdateTicketDto } from './dto/support.dto.js';
import { SupportService } from './support.service.js';

function setup(userExists: boolean) {
  const tickets = {
    create: vi.fn((value: object) => value),
    save: vi.fn(async (value: object) => ({ id: 't-1', ...value })),
    findOne: vi.fn().mockResolvedValue({ id: 't-1', number: 7 }),
  };
  const users = { exists: vi.fn().mockResolvedValue(userExists) };
  const service = new SupportService(
    tickets as never,
    {} as never,
    users as never,
  );
  return { service, tickets };
}

const ticket = { userId: 'u-1', subject: 'موضوع', description: 'شرح' };

describe('SupportService.createTicketFor', () => {
  it('files the ticket under the chosen user', async () => {
    const { service, tickets } = setup(true);
    await service.createTicketFor(ticket);
    expect(tickets.save).toHaveBeenCalledWith(
      expect.objectContaining({ creatorId: 'u-1', category: 'general' }),
    );
    expect(tickets.create.mock.calls[0]![0]).not.toHaveProperty('userId');
  });

  it('refuses a missing user', async () => {
    const { service, tickets } = setup(false);
    await expect(service.createTicketFor(ticket)).rejects.toThrow(
      NotFoundException,
    );
    expect(tickets.save).not.toHaveBeenCalled();
  });
});

describe('support DTOs', () => {
  const errors = async <T extends object>(type: new () => T, body: object) =>
    (await validate(plainToInstance(type, body))).map((e) => e.property);

  it('lets an edit omit the subject but not blank it', async () => {
    expect(await errors(UpdateTicketDto, {})).toEqual([]);
    expect(
      await errors(UpdateTicketDto, { subject: ' ', description: null }),
    ).toEqual(['subject', 'description']);
  });

  it('takes only the known FAQ categories', async () => {
    const faq = { question: 'س', answer: 'ج' };
    expect(await errors(CreateFaqDto, faq)).toEqual([]);
    expect(await errors(CreateFaqDto, { ...faq, category: 'pets' })).toEqual(
      [],
    );
    expect(await errors(CreateFaqDto, { ...faq, category: 'x' })).toEqual([
      'category',
    ]);
  });
});
