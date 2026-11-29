import type { Prisma } from '@prisma/client';
import { prisma, computeMedian, computePercentile } from './analytics.service';
import { SALARY_BANDS } from './analytics.constants';
import { cohortDefinition, options, outcome } from './workspace.service';
import type { Dimension, Metric, Query, Scope } from './explorer.schema';

const count = ['count'] as const;
const summary = ['average', 'median', 'min', 'max', 'sum', 'p90'] as const;
const percentage = ['percent'] as const;
export const metrics = {
  records: { label: 'Records', description: 'Count of selected source records.', functions: count },
  students: {
    label: 'Unique students',
    description: 'Distinct student IDs across the selected records.',
    functions: ['distinct'],
  },
  placed: {
    label: 'Placed students',
    description: 'Unique register students marked placed.',
    functions: count,
  },
  placementRate: {
    label: 'Total-batch placement rate',
    description: cohortDefinition,
    functions: percentage,
  },
  pay: {
    label: 'Annual fixed pay (₹ LPA)',
    description:
      'Valid nonnegative imported fixedSalaryLpa for placed students. Missing pay is excluded.',
    functions: summary,
  },
  cgpa: {
    label: 'CGPA',
    description: 'Recorded CGPA on the 0–10 scale. Missing values are excluded.',
    functions: summary,
  },
  offers: {
    label: 'Recorded offers',
    description:
      'Applications with an issued offer document or explicit offer/acceptance evidence.',
    functions: count,
  },
  accepted: {
    label: 'Accepted offers',
    description: 'Applications with a recorded acceptance timestamp or explicit accepted status.',
    functions: count,
  },
  acceptanceRate: {
    label: 'Offer acceptance (%)',
    description: 'Accepted offers divided by all recorded offers, including pending offers.',
    functions: percentage,
  },
  offerRate: {
    label: 'Application to offer (%)',
    description:
      'Applications with offers divided by all applications in the same filtered cohort.',
    functions: percentage,
  },
  processingDays: {
    label: 'Application to acceptance days',
    description:
      'Elapsed days from appliedAt to acceptedAt when both timestamps are available and ordered.',
    functions: summary,
  },
} satisfies Record<Metric, { label: string; description: string; functions: readonly string[] }>;
export const datasets = {
  register: {
    label: 'Placement register',
    dimensions: ['year', 'department', 'outcome', 'industry', 'cgpaBand', 'payBand'],
    metrics: ['records', 'students', 'placed', 'placementRate', 'pay', 'cgpa'],
    filters: [
      'year',
      'departments',
      'industry',
      'outcome',
      'minCgpa',
      'maxCgpa',
      'minPay',
      'maxPay',
    ],
  },
  applications: {
    label: 'Live applications',
    dimensions: [
      'year',
      'department',
      'company',
      'industry',
      'role',
      'location',
      'workMode',
      'status',
      'batch',
      'day',
      'week',
      'month',
      'cgpaBand',
    ],
    metrics: [
      'records',
      'students',
      'cgpa',
      'offers',
      'accepted',
      'acceptanceRate',
      'offerRate',
      'processingDays',
    ],
    filters: [
      'year',
      'departments',
      'company',
      'industry',
      'role',
      'location',
      'workMode',
      'status',
      'batch',
      'from',
      'to',
      'minCgpa',
      'maxCgpa',
    ],
  },
  drives: {
    label: 'Recruitment drives',
    dimensions: ['year', 'company', 'industry', 'role', 'location', 'workMode', 'status'],
    metrics: ['records'],
    filters: ['year', 'company', 'industry', 'role', 'location', 'workMode', 'status'],
  },
  skills: {
    label: 'Required skills',
    dimensions: ['skill', 'company', 'industry', 'role', 'location', 'workMode', 'status'],
    metrics: ['records'],
    filters: ['year', 'company', 'industry', 'role', 'location', 'workMode', 'status'],
  },
} satisfies Record<
  Query['dataset'],
  { label: string; dimensions: Dimension[]; metrics: Metric[]; filters: (keyof Scope)[] }
>;

type Row = Partial<Record<Dimension, string>> & {
  student?: string;
  cgpa?: number;
  pay?: number;
  offered?: boolean;
  accepted?: boolean;
  processingDays?: number;
};
const numberInRange = (value: number | null, max = Infinity) =>
  value !== null && Number.isFinite(value) && value >= 0 && value <= max ? value : undefined;
const cgpaBand = (cgpa?: number) =>
  cgpa === undefined ? undefined : cgpa < 6 ? 'Below 6' : cgpa < 8 ? '6 to <8' : '8 to 10';
const range = (min?: number, max?: number) =>
  min === undefined && max === undefined ? undefined : { gte: min, lte: max };
const activeYear = (year?: string) => (year === 'All Years' ? undefined : year);

async function registerRows(scope: Scope, perYear = false): Promise<Row[]> {
  // Pick the latest register entry first so department and outcome filters cannot revive older records.
  const records = await prisma.importedStudent.findMany({
    where: { academicYear: activeYear(scope.year) },
    distinct: perYear ? ['studentId', 'academicYear'] : ['studentId'],
    orderBy: [{ academicYear: 'desc' }, { studentId: 'asc' }],
    select: {
      studentId: true,
      academicYear: true,
      department: true,
      placementStatus: true,
      cgpa: true,
      fixedSalaryLpa: true,
      industry: true,
    },
  });
  return records.flatMap((r) => {
    const status = outcome(r.placementStatus);
    const cgpa = numberInRange(r.cgpa, 10),
      pay = status === 'Placed' ? numberInRange(r.fixedSalaryLpa) : undefined;
    if (
      (scope.departments.length && !scope.departments.includes(r.department)) ||
      (scope.industry && r.industry !== scope.industry) ||
      (scope.outcome && status !== scope.outcome) ||
      (scope.minCgpa !== undefined && (cgpa === undefined || cgpa < scope.minCgpa)) ||
      (scope.maxCgpa !== undefined && (cgpa === undefined || cgpa > scope.maxCgpa)) ||
      (scope.minPay !== undefined && (pay === undefined || pay < scope.minPay)) ||
      (scope.maxPay !== undefined && (pay === undefined || pay > scope.maxPay))
    )
      return [];
    return [
      {
        student: r.studentId,
        year: r.academicYear,
        department: r.department,
        outcome: status,
        industry: r.industry ?? undefined,
        cgpa,
        cgpaBand: cgpaBand(cgpa),
        pay,
        payBand:
          pay === undefined
            ? undefined
            : SALARY_BANDS.find((b) => pay >= b.min && pay < b.max)?.label,
      },
    ];
  });
}

const driveSelect = {
  academicYear: true,
  jobRole: true,
  location: true,
  workMode: true,
  status: true,
  company: { select: { id: true, name: true, industry: true } },
} as const;
type Drive = Prisma.PlacementDriveGetPayload<{ select: typeof driveSelect }>;
function driveFields(d: Drive, duplicateNames: Set<string>): Row {
  return {
    year: d.academicYear ?? undefined,
    company: duplicateNames.has(d.company.name)
      ? d.company.name + ' · ' + d.company.id
      : d.company.name,
    industry: d.company.industry ?? undefined,
    role: d.jobRole ?? undefined,
    location: d.location ?? undefined,
    workMode: d.workMode ?? undefined,
    status: d.status,
  };
}
function duplicateCompanyNames(drives: Drive[]) {
  const companies = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const { company } of drives) {
    if (companies.has(company.name) && companies.get(company.name) !== company.id)
      duplicates.add(company.name);
    companies.set(company.name, company.id);
  }
  return duplicates;
}
function driveFilter(scope: Scope): Prisma.PlacementDriveWhereInput {
  return {
    academicYear: activeYear(scope.year),
    companyId: scope.company,
    jobRole: scope.role,
    location: scope.location,
    workMode: scope.workMode,
    company: scope.industry ? { industry: scope.industry } : undefined,
  };
}
const istDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
function period(date: Date) {
  const day = istDay.format(date);
  const monday = new Date(day + 'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return { day, week: monday.toISOString().slice(0, 10), month: day.slice(0, 7) };
}
function dateRange(scope: Scope) {
  const start = scope.from ? new Date(scope.from + 'T00:00:00+05:30') : undefined;
  const end = scope.to
    ? new Date(new Date(scope.to + 'T00:00:00+05:30').getTime() + 86400000)
    : undefined;
  return start || end ? { gte: start, lt: end } : undefined;
}
async function applicationRows(scope: Scope): Promise<Row[]> {
  const records = await prisma.driveApplication.findMany({
    where: {
      drive: driveFilter(scope),
      status: scope.status,
      appliedAt: dateRange(scope),
      student: {
        branch: scope.departments.length ? { in: scope.departments } : undefined,
        passingYear: scope.batch ? Number(scope.batch) : undefined,
        cgpa: range(scope.minCgpa, scope.maxCgpa),
      },
    },
    select: {
      studentId: true,
      status: true,
      appliedAt: true,
      student: { select: { branch: true, passingYear: true, cgpa: true } },
      drive: { select: driveSelect },
      offerLetter: {
        select: { offerLetterUrl: true, confirmedAt: true, acceptedAt: true, offerStatus: true },
      },
    },
  });
  const duplicates = duplicateCompanyNames(records.map((a) => a.drive));
  return records.map((a) => {
    const letter = a.offerLetter;
    const accepted =
      !!letter?.acceptedAt ||
      [a.status, letter?.offerStatus].some((s) => s?.toUpperCase() === 'ACCEPTED');
    const offered =
      accepted ||
      a.status === 'OFFERED' ||
      !!(
        letter?.offerLetterUrl ||
        letter?.confirmedAt ||
        ['ISSUED', 'DECLINED'].includes(letter?.offerStatus.toUpperCase() ?? '')
      );
    const duration =
      letter?.acceptedAt && (letter.acceptedAt.getTime() - a.appliedAt.getTime()) / 86400000;
    const cgpa = numberInRange(a.student.cgpa, 10);
    return {
      ...driveFields(a.drive, duplicates),
      ...period(a.appliedAt),
      student: a.studentId,
      status: a.status,
      department: a.student.branch ?? undefined,
      batch: a.student.passingYear?.toString(),
      cgpa,
      cgpaBand: cgpaBand(cgpa),
      offered,
      accepted,
      processingDays:
        duration !== null && duration !== undefined && duration >= 0 ? duration : undefined,
    };
  });
}
async function driveRows(scope: Scope, skills: boolean): Promise<Row[]> {
  const drives = await prisma.placementDrive.findMany({
    where: { ...driveFilter(scope), status: scope.status },
    select: { ...driveSelect, requiredSkills: true },
  });
  const duplicates = duplicateCompanyNames(drives);
  return drives.flatMap((d) => {
    const row = driveFields(d, duplicates);
    if (!skills) return [row];
    const terms = new Set(
      d.requiredSkills
        ?.split(/[,;\n]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    return [...terms].map((skill) => ({ ...row, skill }));
  });
}
export async function explorerOptions() {
  const [cohort, drives, statuses, batches, industries] = await Promise.all([
    options(),
    prisma.placementDrive.findMany({
      distinct: ['companyId', 'jobRole', 'location', 'workMode', 'status'],
      select: driveSelect,
    }),
    prisma.driveApplication.groupBy({ by: ['status'] }),
    prisma.studentProfile.groupBy({ by: ['passingYear'] }),
    prisma.importedStudent.groupBy({ by: ['industry'] }),
  ]);
  const values = (items: (string | null | undefined)[]) =>
    [...new Set(items.filter((v): v is string => !!v))].sort();
  return {
    ...cohort,
    datasets,
    metrics,
    companies: [
      ...new Map(
        drives.map((d) => [d.company.id, { value: d.company.id, label: d.company.name }])
      ).values(),
    ].sort((a, b) => a.label.localeCompare(b.label)),
    industries: values([
      ...drives.map((d) => d.company.industry),
      ...industries.map((d) => d.industry),
    ]),
    roles: values(drives.map((d) => d.jobRole)),
    locations: values(drives.map((d) => d.location)),
    workModes: values(drives.map((d) => d.workMode)),
    statuses: values([...statuses.map((a) => a.status), ...drives.map((d) => d.status)]),
    batches: values(batches.map((a) => a.passingYear?.toString())),
  };
}

export function compatible(query: Query) {
  const dataset = datasets[query.dataset];
  return (
    (dataset.dimensions as Dimension[]).includes(query.x) &&
    (!query.group ||
      (query.group !== query.x && (dataset.dimensions as Dimension[]).includes(query.group))) &&
    (dataset.metrics as Metric[]).includes(query.metric) &&
    (metrics[query.metric].functions as readonly string[]).includes(query.aggregation) &&
    (query.metric !== 'placementRate' || (query.x !== 'outcome' && query.group !== 'outcome'))
  );
}
export function measure(rows: Row[], metric: Metric, aggregation: Query['aggregation']) {
  const placed = () => rows.filter((r) => r.outcome === 'Placed').length;
  const offers = () => rows.filter((r) => r.offered).length;
  const accepted = () => rows.filter((r) => r.accepted).length;
  const ratio = (n: number, d: number) => ({
    value: d ? (100 * n) / d : null,
    numerator: n,
    denominator: d,
    sample: d,
  });
  switch (metric) {
    case 'placementRate':
      return ratio(placed(), rows.length);
    case 'acceptanceRate':
      return ratio(accepted(), offers());
    case 'offerRate':
      return ratio(offers(), rows.length);
    case 'placed':
      return { value: placed(), sample: rows.length };
    case 'students':
      return {
        value: new Set(rows.map((r) => r.student).filter(Boolean)).size,
        sample: rows.length,
      };
    case 'offers':
      return { value: offers(), sample: rows.length };
    case 'accepted':
      return { value: accepted(), sample: rows.length };
    case 'records':
      return { value: rows.length, sample: rows.length };
  }
  const numbers = rows
    .flatMap((r) => (r[metric] === undefined ? [] : [r[metric]!]))
    .sort((a, b) => a - b);
  if (!numbers.length) return { value: null, sample: 0 };
  const sum = numbers.reduce((a, b) => a + b, 0);
  const value =
    aggregation === 'sum'
      ? sum
      : aggregation === 'median'
        ? computeMedian(numbers)
        : aggregation === 'p90'
          ? computePercentile(numbers, 90)
          : aggregation === 'min'
            ? numbers[0]!
            : aggregation === 'max'
              ? numbers[numbers.length - 1]!
              : sum / numbers.length;
  return { value, sample: numbers.length };
}

export function aggregate(rows: Row[], query: Query) {
  const buckets = new Map<string, Map<string, Row[]>>();
  for (const row of rows) {
    const label = row[query.x] || 'Unknown',
      group = query.group ? row[query.group] || 'Unknown' : '';
    const groups = buckets.get(label) ?? new Map<string, Row[]>();
    const entries = groups.get(group) ?? [];
    entries.push(row);
    groups.set(group, entries);
    buckets.set(label, groups);
  }
  const ranked = [...buckets].map(([label, groups]) => ({
    label,
    groups,
    total: measure([...groups.values()].flat(), query.metric, query.aggregation).value,
  }));
  ranked.sort(
    (a, b) =>
      (query.order === 'label'
        ? 0
        : query.order === 'asc'
          ? (a.total ?? Infinity) - (b.total ?? Infinity)
          : (b.total ?? -Infinity) - (a.total ?? -Infinity)) || a.label.localeCompare(b.label)
  );
  const points = ranked.slice(0, query.limit).flatMap(({ label, groups }) =>
    [...groups].map(([group, entries]) => ({
      label,
      group,
      ...measure(entries, query.metric, query.aggregation),
    }))
  );
  return {
    points,
    categories: buckets.size,
    sample: rows.length,
    summary: measure(rows, query.metric, query.aggregation),
  };
}
export async function queryExplorer(query: Query) {
  const requested = query.scope;
  const scope = { ...requested, year: requested.year || (await options()).active };
  const ignored = Object.entries(requested)
    .filter(
      ([key, value]) =>
        (Array.isArray(value) ? value.length > 0 : value !== undefined) &&
        !(datasets[query.dataset].filters as string[]).includes(key)
    )
    .map(([key]) => key);
  if (query.metric === 'placementRate' && scope.outcome) {
    delete scope.outcome;
    ignored.push('outcome');
  }
  const rowScope = Object.fromEntries(
    Object.entries(scope).filter(([key]) => !ignored.includes(key))
  ) as Scope;
  const baseRows = await sharedRows(
    query.dataset,
    rowScope,
    query.x === 'year' || query.group === 'year'
  );
  const payBands = query.x === 'payBand' || query.group === 'payBand';
  const rows = payBands
    ? baseRows
        .filter((row) => row.outcome === 'Placed')
        .map((row) => ({ ...row, payBand: row.payBand ?? 'Pay unavailable' }))
    : baseRows;
  return {
    ...aggregate(rows, query),
    definition: payBands
      ? 'Placed register students by annual fixed pay band, including missing pay.'
      : metrics[query.metric].description,
    ignored,
    scope,
    updatedAt: new Date().toISOString(),
  };
}

// Coalesce concurrent charts only. The next request after invalidation re-reads the database.
const pending = new Map<string, Promise<Row[]>>();
function sharedRows(dataset: Query['dataset'], scope: Scope, perYear: boolean) {
  const key = JSON.stringify([
    dataset,
    perYear,
    Object.entries(scope).sort(([a], [b]) => a.localeCompare(b)),
  ]);
  const existing = pending.get(key);
  if (existing) return existing;
  const loading = loadRows(dataset, scope, perYear).finally(() => pending.delete(key));
  pending.set(key, loading);
  return loading;
}

export function loadRows(dataset: Query['dataset'], scope: Scope, perYear = false) {
  switch (dataset) {
    case 'register':
      return registerRows(scope, perYear);
    case 'applications':
      return applicationRows(scope);
    case 'drives':
      return driveRows(scope, false);
    case 'skills':
      return driveRows(scope, true);
  }
}
export type ExplorerRow = Row;
