import { vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import ExcelJS from 'exceljs';
import { CreateReportDto } from './dto/report.dto.js';
import { buildReport } from './report-builders.js';
import { ReportStatus, ReportType } from './report.constants.js';
import { changePercent, ReportsService } from './reports.service.js';

function setup({ found = null as object | null, build = [] as object[] } = {}) {
  const reports = {
    create: vi.fn((value: object) => value),
    save: vi.fn(async (value: object) => ({ id: 'rep-1', ...value })),
    update: vi.fn(),
    findOne: vi.fn().mockResolvedValue(found),
    delete: vi.fn().mockResolvedValue({ affected: 0 }),
  };
  const dataSource = {
    getRepository: () => ({ find: vi.fn().mockResolvedValue(build) }),
  };
  const service = new ReportsService(reports as never, dataSource as never);
  vi.spyOn(service, 'findOne').mockResolvedValue({} as never);
  return { service, reports };
}

const request = {
  type: ReportType.VACCINATION,
  from: '2026-12-01',
  to: '2026-12-31',
};

const dose = {
  vaccineName: 'هاری',
  vaccineDate: '2026-12-05',
  nextDueDate: null,
  status: 'done',
  type: 'mandatory',
  pet: { name: 'میلو', owner: { fullName: 'سارا', phoneNumber: '0912' } },
};

describe('buildReport', () => {
  it('writes a real Excel file with one row per record', async () => {
    const dataSource = {
      getRepository: () => ({ find: vi.fn().mockResolvedValue([dose]) }),
    };
    const { file, recordCount } = await buildReport(
      dataSource as never,
      ReportType.VACCINATION,
      request,
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file as never);
    const sheet = workbook.getWorksheet('Vaccination')!;
    expect(recordCount).toBe(1);
    expect(sheet.rowCount).toBe(2);
    expect(sheet.getRow(2).getCell(1).value).toBe('میلو');
    // Jalali date of 2026-12-05.
    expect(sheet.getRow(2).getCell(6).value).toBe('1405/09/14');
  });
});

describe('ReportsService.generate', () => {
  it('stores the file and marks the report completed', async () => {
    const { service, reports } = setup({ build: [dose] });
    await service.generate(request, 'admin-1');
    expect(reports.save).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'گزارش واکسیناسیون',
        status: ReportStatus.PROCESSING,
        createdById: 'admin-1',
      }),
    );
    expect(reports.update).toHaveBeenCalledWith(
      'rep-1',
      expect.objectContaining({
        status: ReportStatus.COMPLETED,
        recordCount: 1,
      }),
    );
  });

  it('keeps a report that could not be built as failed', async () => {
    const { service, reports } = setup({ build: [null as never] });
    vi.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
    await service.generate(request, 'admin-1');
    expect(reports.update).toHaveBeenCalledWith('rep-1', {
      status: ReportStatus.FAILED,
    });
  });

  it('refuses a range that ends before it starts', async () => {
    const { service, reports } = setup();
    await expect(
      service.generate({ ...request, to: '2026-11-01' }, 'admin-1'),
    ).rejects.toThrow(BadRequestException);
    expect(reports.save).not.toHaveBeenCalled();
  });
});

describe('ReportsService files', () => {
  it('has no file to give for an unfinished report', async () => {
    const { service } = setup({
      found: { status: ReportStatus.FAILED, file: null },
    });
    await expect(service.download('rep-1')).rejects.toThrow(ConflictException);
  });

  it('reports a missing report', async () => {
    const { service } = setup();
    await expect(service.download('rep-1')).rejects.toThrow(NotFoundException);
    await expect(service.remove('rep-1')).rejects.toThrow(NotFoundException);
  });
});

describe('report numbers and input', () => {
  it('compares only when there is something to compare with', () => {
    expect(changePercent(115, 100)).toBe(15);
    expect(changePercent(5, 0)).toBeNull();
  });

  it('takes calendar dates only', async () => {
    const errors = await validate(
      plainToInstance(CreateReportDto, {
        type: 'revenue',
        from: '2026-02-30',
        to: '2026-03-01T10:00:00Z',
      }),
    );
    expect(errors.map((e) => e.property)).toEqual(['from', 'to']);
  });
});
