import {
  prisma,
  buildImportedStudentWhere,
  buildDriveApplicationWhere,
  computeMedian,
} from './analytics.service';
import { AnalyticsFilterInput } from '../../schemas/analytics.schema';
import { driveWindow } from '../../domain/placement.rules';
import { SALARY_BANDS } from './analytics.constants';

export const cohortDefinition =
  'Placed students divided by all unique students in the imported register. Across years, each student uses their latest register entry. Unknown status stays in the denominator.';
export const rate = (placed: number, total: number) =>
  total ? Number(((100 * placed) / total).toFixed(2)) : null;
export function outcome(status: string | null) {
  switch (status?.trim().toLowerCase()) {
    case 'placed':
      return 'Placed';
    case 'unplaced':
    case 'not placed':
      return 'Seeking';
    default:
      return 'Unknown';
  }
}

export async function options() {
  const [setting, registers, drives, branches] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { key: 'academicYear' }, select: { value: true } }),
    prisma.importedStudent.findMany({
      distinct: ['academicYear', 'department'],
      select: { academicYear: true, department: true },
    }),
    prisma.placementDrive.findMany({ distinct: ['academicYear'], select: { academicYear: true } }),
    prisma.studentProfile.findMany({ distinct: ['branch'], select: { branch: true } }),
  ]);
  const configured = typeof setting?.value === 'string' ? setting.value : '';
  const years = [
    ...new Set(
      [
        configured,
        ...registers.map((r) => r.academicYear),
        ...drives.map((d) => d.academicYear),
      ].filter((v): v is string => !!v)
    ),
  ]
    .sort()
    .reverse();
  const departments = [
    ...new Set(
      [...registers.map((r) => r.department), ...branches.map((r) => r.branch)].filter(
        (v): v is string => !!v
      )
    ),
  ].sort();
  return { years, departments, active: configured || years[0] || 'All Years' };
}

export async function register(filters: AnalyticsFilterInput) {
  const where = buildImportedStudentWhere({
    ...filters,
    department: undefined,
    placementStatus: undefined,
  });
  const rows = await prisma.importedStudent.findMany({
    where,
    orderBy: { academicYear: 'desc' },
    select: {
      studentId: true,
      fullName: true,
      department: true,
      academicYear: true,
      placementStatus: true,
      fixedSalaryLpa: true,
      companyName: true,
      activeBacklogs: true,
      applicationStatus: true,
    },
  });
  const unique = [...new Map(rows.reverse().map((r) => [r.studentId, r])).values()];
  return unique
    .filter(
      (r) =>
        !filters.department ||
        filters.department === 'All Departments' ||
        r.department === filters.department
    )
    .map((r) => ({
      ...r,
      status: outcome(r.placementStatus),
      band:
        r.fixedSalaryLpa === null
          ? null
          : (SALARY_BANDS.find((b) => r.fixedSalaryLpa! >= b.min && r.fixedSalaryLpa! < b.max)
              ?.label ?? null),
    }));
}

export async function operations(filters: AnalyticsFilterInput) {
  const now = new Date();
  const drives = await prisma.placementDrive.findMany({
    where: {
      academicYear: filters.academicYear === 'All Years' ? undefined : filters.academicYear,
    },
    select: {
      id: true,
      company: { select: { name: true } },
      driveTitle: true,
      jobRole: true,
      status: true,
      hrInvitations: {
        where: { submittedAt: { not: null } },
        orderBy: { submittedAt: 'desc' },
        take: 1,
        select: { submittedAt: true },
      },
      applicationDeadline: true,
      registrationEnd: true,
      registrationStart: true,
      maximumApplicants: true,
      _count: { select: { applications: true } },
      selectionRounds: { select: { title: true, date: true, time: true, timezone: true } },
    },
  });
  return drives.map((d) => ({
    id: d.id,
    company: d.company.name,
    title: d.driveTitle || d.jobRole || 'Placement drive',
    status: d.status,
    window: driveWindow(d, d._count.applications, now),
    open: driveWindow(d, d._count.applications, now) === 'Open',
    submittedAt: d.hrInvitations[0]?.submittedAt ?? null,
    deadline: d.applicationDeadline ?? d.registrationEnd,
    rounds: d.selectionRounds,
    applications: d._count.applications,
  }));
}

export async function applications(filters: AnalyticsFilterInput) {
  const rows = await prisma.driveApplication.findMany({
    where: buildDriveApplicationWhere(filters),
    select: {
      id: true,
      studentId: true,
      status: true,
      student: { select: { firstName: true, lastName: true } },
      drive: {
        select: {
          id: true,
          driveTitle: true,
          jobRole: true,
          company: { select: { id: true, name: true } },
        },
      },
      offerLetter: { select: { acceptedAt: true, confirmedAt: true, offerLetterUrl: true } },
      roundResults: {
        where: { result: { not: null } },
        select: { round: { select: { id: true, title: true, roundNumber: true } } },
      },
    },
  });
  return rows.map((a) => ({
    id: a.id,
    studentId: a.studentId,
    name: [a.student.firstName, a.student.lastName].filter(Boolean).join(' ') || a.studentId,
    driveId: a.drive.id,
    title: a.drive.driveTitle || a.drive.jobRole || 'Placement drive',
    company: a.drive.company.name,
    companyId: a.drive.company.id,
    status: a.status,
    offered:
      ['OFFERED', 'ACCEPTED'].includes(a.status) ||
      !!(a.offerLetter?.offerLetterUrl || a.offerLetter?.acceptedAt || a.offerLetter?.confirmedAt),
    date: a.offerLetter?.acceptedAt ?? a.offerLetter?.confirmedAt,
    rounds: a.roundResults.map((r) => r.round),
  }));
}

export { computeMedian, SALARY_BANDS };

export async function progress(filters: AnalyticsFilterInput) {
  const offers = await prisma.offerLetter.findMany({
    where: {
      application: buildDriveApplicationWhere(filters),
      OR: [{ acceptedAt: { not: null } }, { confirmedAt: { not: null } }],
    },
    select: { acceptedAt: true, confirmedAt: true, application: { select: { studentId: true } } },
  });
  const first = new Map<string, number>();
  for (const o of offers) {
    const dates = [o.acceptedAt, o.confirmedAt].filter((d): d is Date => !!d);
    const id = o.application.studentId;
    first.set(id, Math.min(first.get(id) ?? Infinity, ...dates.map((d) => d.getTime())));
  }
  const days = new Map<string, number>();
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  for (const timestamp of [...first.values()].sort((a, b) => a - b)) {
    const day = format.format(timestamp);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  let total = 0;
  return [...days].map(([day, count]) => ({ day, total: (total += count) }));
}

// Profiles have no academic-year relation. A seasonal queue can only include
// profiles whose institutional student ID is present in that year's register.
export async function pendingProfiles(filters: AnalyticsFilterInput) {
  const cohort =
    filters.academicYear === 'All Years'
      ? undefined
      : await prisma.importedStudent.findMany({
          where: { academicYear: filters.academicYear },
          select: { studentId: true },
        });
  return prisma.studentProfile.findMany({
    where: {
      studentId: cohort ? { in: cohort.map((s) => s.studentId) } : undefined,
      branch: filters.department || undefined,
      OR: [
        { profileStatus: 'PENDING_VERIFICATION' },
        { profileStatus: 'PENDING', isProfileComplete: true },
      ],
    },
    select: { id: true, firstName: true, lastName: true, branch: true },
    orderBy: { updatedAt: 'asc' },
  });
}
