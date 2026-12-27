/**
 * Demo medical records with attachments, for the clinic's and the demo vet's
 * patients. The files are drawn here (clearly fake), so the seed carries no
 * medical image.
 * Only Node built-ins: the module also runs without a build.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 512;

/** 5x7 glyphs of the letters the watermark needs. */
const GLYPHS: Record<string, string[]> = {
  D: ['1110', '1001', '1001', '1001', '1001', '1001', '1110'],
  E: ['1111', '1000', '1000', '1110', '1000', '1000', '1111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  O: ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
};

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

/** A grey square PNG whose pixels come from `shade(x, y)`, stamped "DEMO". */
function png(shade: (x: number, y: number) => number): Buffer {
  const raw = Buffer.alloc((SIZE + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) raw[y * (SIZE + 1) + 1 + x] = shade(x, y);
  }
  let left = 20;
  for (const letter of 'DEMO') {
    GLYPHS[letter].forEach((row, gy) => {
      [...row].forEach((bit, gx) => {
        if (bit !== '1') return;
        for (let dy = 0; dy < 6; dy++) {
          const start = (20 + gy * 6 + dy) * (SIZE + 1) + 1 + left + gx * 6;
          raw.fill(255, start, start + 6);
        }
      });
    });
    left += (GLYPHS[letter][0].length + 1) * 6;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header[8] = 8; // bit depth; colour type 0 is greyscale
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Whether (x, y) lies in the ellipse centred at (cx, cy) with radii rx, ry. */
const inside = (
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

/** A cartoon of an axial CT slice; `slice` moves the "organs". */
const ctSlice = (slice: number) =>
  png((x, y) => {
    if (inside(x, y, 256, 390, 34, 34)) return 225;
    if (inside(x, y, 190 - slice * 8, 230, 70 - slice * 6, 60)) return 140;
    if (inside(x, y, 335, 250 + slice * 10, 45, 55 - slice * 5)) return 55;
    if (inside(x, y, 256, 265, 185, 165)) return 100;
    if (inside(x, y, 256, 265, 205, 185)) return 180;
    return 8;
  });

/** A cartoon of a lateral chest radiograph: spine, ribs and a heart. */
const xray = () =>
  png((x, y) => {
    if (inside(x, y, 270, 330, 70, 60)) return 165;
    if (Math.abs(y - 120 - (x - 256) ** 2 / 2000) < 14) {
      return x % 34 < 26 ? 220 : 130;
    }
    if (inside(x, y, 256, 290, 190, 170)) {
      return (x + y / 2) % 46 < 9 ? 150 : 60;
    }
    return 12;
  });

/** A minimal one-page PDF with a few lines of Latin text. */
function pdf(lines: string[]): Buffer {
  const text = lines
    .map((line, i) => `BT /F1 18 Tf 60 ${760 - i * 32} Td (${line}) Tj ET`)
    .join('\n');
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${text.length}>>stream\n${text}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  out += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const report = (title: string) =>
  pdf([
    'DEMO DOCUMENT - NOT A REAL MEDICAL REPORT',
    title,
    'Petzi sample data. All values are made up.',
  ]);

export function demoRecordFiles(): Record<string, Buffer> {
  return {
    'seed-demo-ct-1.png': ctSlice(0),
    'seed-demo-ct-2.png': ctSlice(1),
    'seed-demo-ct-3.png': ctSlice(2),
    'seed-demo-xray.png': xray(),
    'seed-demo-ct-report.pdf': report('Abdominal CT scan'),
    'seed-demo-xray-report.pdf': report('Chest radiograph'),
    'seed-demo-blood-report.pdf': report('Blood test'),
  };
}

export function writeDemoRecordFiles(uploads: string): void {
  const directory = join(uploads, 'clinic-media');
  mkdirSync(directory, { recursive: true });
  for (const [name, data] of Object.entries(demoRecordFiles())) {
    writeFileSync(join(directory, name), data);
  }
}

export interface DemoRecord {
  /** Offset inside the `patient_records` id group. */
  n: number;
  /** Index into the clinic's demo patients. */
  patient: 0 | 1 | 2 | 3;
  type: string;
  title: string;
  daysAgo: number;
  result: string;
  aiSummary: string | null;
  images: string[];
  prescriptions: { name: string; dosage: string; instructions: string }[];
}

const media = (...names: string[]) =>
  names.map((name) => `/uploads/clinic-media/seed-demo-${name}`);

/** Patients in the clinic seed's order: 0 Rex, 3 Mishu. */
export const DEMO_RECORDS: DemoRecord[] = [
  {
    n: 11,
    patient: 3,
    type: 'ct_scan',
    title: 'سی‌تی اسکن شکم',
    daysAgo: 6,
    result: 'نرمال',
    aiSummary:
      '(داده نمایشی) وضعیت عمومی مطلوب است و در تصاویر شکم توده یا مایع آزاد دیده نمی‌شود. پیشنهاد: بررسی مجدد وزن در ویزیت بعدی.',
    images: media('ct-1.png', 'ct-2.png', 'ct-3.png', 'ct-report.pdf'),
    prescriptions: [
      {
        name: 'آموکسی‌سیلین',
        dosage: '۲۵۰ میلی‌گرم',
        instructions: 'روزی ۲ بار - ۷ روز',
      },
    ],
  },
  {
    n: 12,
    patient: 3,
    type: 'xray',
    title: 'رادیوگرافی قفسه سینه',
    daysAgo: 24,
    result: 'نیاز به بررسی بیشتر',
    aiSummary:
      '(داده نمایشی) سایه قلب در محدوده طبیعی است. تراکم خفیف در ریه دیده می‌شود و تکرار تصویربرداری پس از دو هفته پیشنهاد می‌شود.',
    images: media('xray.png', 'xray-report.pdf'),
    prescriptions: [],
  },
  {
    n: 13,
    patient: 0,
    type: 'xray',
    title: 'رادیوگرافی لگن',
    daysAgo: 10,
    result: 'نرمال',
    aiSummary:
      '(داده نمایشی) مفاصل لگن متقارن هستند و نشانه‌ای از شکستگی دیده نمی‌شود.',
    images: media('xray.png', 'xray-report.pdf'),
    prescriptions: [],
  },
  {
    n: 14,
    patient: 0,
    type: 'lab',
    title: 'آزمایش خون دوره‌ای',
    daysAgo: 18,
    result: 'همه فاکتورها طبیعی',
    aiSummary: null,
    images: media('blood-report.pdf'),
    prescriptions: [],
  },
];
