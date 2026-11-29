const db = {
  importedStudent: { findMany: jest.fn() },
  driveApplication: { findMany: jest.fn(), count: jest.fn() },
  placementDrive: { count: jest.fn(), groupBy: jest.fn() },
  offerLetter: { findMany: jest.fn() },
};
jest.mock('../src/utils/prisma', () => ({ __esModule: true, default: db }));
import { parseAnalyticsFilters } from '../src/schemas/analytics.schema';
import {
  register,
  applications,
  progress,
  rate,
} from '../src/services/analytics/workspace.service';
import { getOverview } from '../src/services/analytics/overview.service';
import { getDepartments } from '../src/services/analytics/department.service';

const all = parseAnalyticsFilters({
  academicYear: 'All Years',
  department: 'CS',
  placementStatus: 'Placed',
});
beforeEach(() => {
  db.importedStudent.findMany.mockImplementation(async () => [
    {
      studentId: 'a',
      academicYear: '2025/2026',
      department: 'CS',
      placementStatus: 'Placed',
      fixedSalaryLpa: null,
    },
    { studentId: 'b', academicYear: '2025/2026', department: 'CS', placementStatus: null },
    { studentId: 'z', academicYear: '2025/2026', department: 'EE', placementStatus: 'Placed' },
    { studentId: 'a', academicYear: '2024/2025', department: 'EE', placementStatus: 'Not Placed' },
  ]);
  db.driveApplication.count.mockResolvedValue(0);
  db.placementDrive.count.mockResolvedValue(0);
  db.placementDrive.groupBy.mockResolvedValue([]);
});
test('register drill-down partitions the same cohort as both summary services', async () => {
  const rows = await register(all);
  expect(db.importedStudent.findMany.mock.calls[0][0].where).toEqual({});
  expect(rows).toHaveLength(2);
  const overview = (await getOverview(all)).current;
  expect(overview).toMatchObject({
    totalStudents: 2,
    placedStudents: 1,
    placementRate: 50,
    totalOffers: 0,
    medianPackage: null,
  });
  const departments = await getDepartments(all);
  expect(departments.departments[0]).toMatchObject({
    totalStudents: 2,
    placedStudents: 1,
    placementRate: 50,
  });
  expect(rows.filter((r) => r.status === 'Unknown')).toHaveLength(1);
  expect(rate(0, 0)).toBeNull();
});
test('a later rejection retains the recorded round and department follows the student', async () => {
  const round = { id: 'r', title: 'Interview', roundNumber: 1 };
  db.driveApplication.findMany.mockResolvedValue([
    {
      id: 'app',
      studentId: 'a',
      status: 'REJECTED',
      student: {},
      drive: { id: 'd', company: { id: 'c', name: 'C' } },
      offerLetter: null,
      roundResults: [{ round }],
    },
  ]);
  const [app] = await applications(all);
  expect(app).toMatchObject({ offered: false, status: 'REJECTED', rounds: [round] });
  expect(db.driveApplication.findMany.mock.calls[0][0].where).toEqual({
    student: { branch: 'CS' },
  });
});
test('multiple live offers count one student on their first event and never add imported rows', async () => {
  db.offerLetter.findMany.mockResolvedValue(
    ['2025-07-02', '2025-07-03'].map((date) => ({
      application: { studentId: 'a' },
      acceptedAt: new Date(date),
      confirmedAt: null,
    }))
  );
  expect(await progress(all)).toEqual([{ day: '2025-07-02', total: 1 }]);
});

test('empty cohorts have no rows, salary sample or department totals', async () => {
  db.importedStudent.findMany.mockResolvedValue([]);
  expect(await register(all)).toEqual([]);
  expect((await getOverview(all)).current).toMatchObject({
    totalStudents: 0,
    totalOffers: 0,
    medianPackage: null,
    averagePackage: null,
  });
  expect((await getDepartments(all)).departments).toEqual([]);
});
test('each offered application retains its company and student identity for recruiter deduplication', async () => {
  db.driveApplication.findMany.mockResolvedValue(
    ['one', 'two'].map((id) => ({
      id,
      studentId: 'student',
      status: 'ACCEPTED',
      drive: { id, company: { id: 'company', name: 'Company' } },
      student: {},
      offerLetter: null,
      roundResults: [],
    }))
  );
  const rows = await applications(all);
  expect(rows.filter((r) => r.offered)).toHaveLength(2);
  expect(new Set(rows.map((r) => r.studentId)).size).toBe(1);
  expect(new Set(rows.map((r) => r.companyId)).size).toBe(1);
});
