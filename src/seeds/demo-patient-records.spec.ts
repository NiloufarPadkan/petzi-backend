import { hasExpectedFileSignature } from '../common/utils/file-signature.js';
import { DEMO_RECORDS, demoRecordFiles } from './demo-patient-records.js';

describe('demo patient records', () => {
  const files = demoRecordFiles();

  it('draws files whose content matches their extension', () => {
    for (const [name, data] of Object.entries(files)) {
      const mime = name.endsWith('.pdf') ? 'application/pdf' : 'image/png';
      expect(hasExpectedFileSignature(data, mime), name).toBe(true);
    }
  });

  it('only refers to files it writes, on at least two patients', () => {
    for (const url of DEMO_RECORDS.flatMap((record) => record.images)) {
      expect(files).toHaveProperty([url.split('/').at(-1)!]);
    }
    expect(new Set(DEMO_RECORDS.map((r) => r.patient)).size).toBeGreaterThan(1);
  });
});
