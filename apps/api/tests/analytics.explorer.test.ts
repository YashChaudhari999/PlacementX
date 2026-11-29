const db = { importedStudent: { findMany: jest.fn() }, driveApplication: { findMany: jest.fn() } };
jest.mock('../src/utils/prisma', () => ({ __esModule: true, default: db }));

import { querySchema, scopeSchema } from '../src/services/analytics/explorer.schema';
import {
  aggregate,
  compatible,
  measure,
  queryExplorer,
} from '../src/services/analytics/explorer.service';
import { correlation, distribution } from '../src/services/analytics/explorer.statistics';

const query = querySchema.parse({
  dataset: 'register',
  x: 'department',
  metric: 'placementRate',
  aggregation: 'percent',
  scope: { year: '2026/2027', departments: [] },
});
beforeEach(() => jest.clearAllMocks());
test('rejects arbitrary input, invalid dates, and incompatible metric dimensions', () => {
  expect(querySchema.safeParse({ ...query, sql: 'SELECT 1' }).success).toBe(false);
  expect(scopeSchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
  expect(scopeSchema.safeParse({ minCgpa: 8, maxCgpa: 4 }).success).toBe(false);
  expect(compatible({ ...query, x: 'outcome' })).toBe(false);
  expect(compatible({ ...query, metric: 'offers', aggregation: 'count' })).toBe(false);
});
test('rates use the full scoped cohort and retain counts for exports', () => {
  const result = aggregate(
    [
      { outcome: 'Placed', department: 'CS' },
      { outcome: 'Unknown', department: 'CS' },
      { outcome: 'Seeking', department: 'EE' },
    ],
    query
  );
  expect(result.summary).toMatchObject({ numerator: 1, denominator: 3 });
  expect(result.points[0]).toMatchObject({
    label: 'CS',
    value: 50,
    numerator: 1,
    denominator: 2,
    sample: 2,
  });
});
test('placement outcome selections leave the rate denominator intact', async () => {
  db.importedStudent.findMany.mockResolvedValue([
    {
      academicYear: '2026/2027',
      studentId: 'a',
      department: 'CS',
      placementStatus: 'Placed',
      cgpa: 8,
      fixedSalaryLpa: 10,
    },
    {
      academicYear: '2026/2027',
      studentId: 'b',
      department: 'CS',
      placementStatus: null,
      cgpa: null,
      fixedSalaryLpa: null,
    },
  ]);
  const result = await queryExplorer({ ...query, scope: { ...query.scope, outcome: 'Placed' } });
  expect(result.ignored).toContain('outcome');
  expect(result.summary.value).toBe(50);
  expect(result.points[0]).not.toHaveProperty('student');
});
test('unique students and recorded offers remain independent', () => {
  const rows = [
    { student: 'one', offered: true, accepted: true },
    { student: 'one', offered: true },
  ];
  expect(measure(rows, 'students', 'distinct').value).toBe(1);
  expect(measure(rows, 'offers', 'count').value).toBe(2);
  expect(measure(rows, 'acceptanceRate', 'percent').value).toBe(50);
  expect(measure([{}], 'acceptanceRate', 'percent').value).toBeNull();
  expect(measure([{}], 'offers', 'count').value).toBe(0);
  expect(measure([{ pay: 0 }, {}], 'pay', 'median')).toMatchObject({ value: 0, sample: 1 });
});
test('date limits use institution timezone and include the whole final day', async () => {
  db.driveApplication.findMany.mockResolvedValue([]);
  await queryExplorer({
    ...query,
    dataset: 'applications',
    metric: 'records',
    aggregation: 'count',
    x: 'day',
    scope: { year: '2026/2027', departments: [], from: '2026-10-01', to: '2026-10-01' },
  });
  expect(db.driveApplication.findMany.mock.calls[0][0].where.appliedAt).toEqual({
    gte: new Date('2026-09-30T18:30Z'),
    lt: new Date('2026-10-01T18:30Z'),
  });
});
test('histograms reconcile and correlations guard limited and constant samples', () => {
  expect(distribution([1, 2, 3, 4, 5], 4).reduce((n, b) => n + b.count, 0)).toBe(5);
  expect(correlation([1, 2], [1, 2], false)).toBeNull();
  expect(correlation([1, 1, 1, 1, 1], [1, 2, 3, 4, 5], true)).toBeNull();
  expect(correlation([1, 1, 2, 3, 3], [3, 3, 2, 1, 1], true)).toBeCloseTo(-1);
});
