import { AnalyticsFilterInput } from '../../schemas/analytics.schema';
import { register, rate, computeMedian } from './workspace.service';
import { INSIGHT_THRESHOLDS } from './analytics.constants';

export interface DepartmentStats {
  department: string;
  totalStudents: number;
  eligibleStudents: number;
  placedStudents: number;
  placementRate: number;
  averagePackage: number;
  medianPackage: number;
  highestPackage: number;
  applicationRate: number;
  // YoY comparison
  previous?: {
    totalStudents: number;
    placedStudents: number;
    placementRate: number;
    averagePackage: number;
  };
  placementRateChange: number;
  packageChange: number;
}

export interface DepartmentRisk {
  department: string;
  placementRate: number;
  institutionRate: number;
  gap: number;
  affectedStudents: number;
  description: string;
}

export interface DepartmentResponse {
  departments: DepartmentStats[];
  institutionRate: number;
  risks: DepartmentRisk[];
}

function groups(rows: Awaited<ReturnType<typeof register>>) {
  const result = new Map<string, typeof rows>();
  for (const row of rows) {
    const group = result.get(row.department) ?? [];
    group.push(row);
    result.set(row.department, group);
  }
  return [...result].map(([department, group]) => {
    const placed = group.filter((r) => r.status === 'Placed');
    const pay = placed
      .flatMap((r) => (r.band && r.fixedSalaryLpa !== null ? [r.fixedSalaryLpa] : []))
      .sort((a, b) => a - b);
    return {
      department,
      totalStudents: group.length,
      placedStudents: placed.length,
      eligibleStudents: group.filter((r) => r.activeBacklogs === 0).length,
      placementRate: rate(placed.length, group.length) ?? 0,
      averagePackage: pay.length ? pay.reduce((a, b) => a + b) / pay.length : 0,
      medianPackage: computeMedian(pay),
      highestPackage: pay[pay.length - 1] ?? 0,
      applicationRate: rate(group.filter((r) => r.applicationStatus).length, group.length) ?? 0,
    };
  });
}
export async function getDepartments(filters: AnalyticsFilterInput): Promise<DepartmentResponse> {
  const [rows, prior] = await Promise.all([
    register(filters),
    filters.compareWith ? register({ ...filters, academicYear: filters.compareWith }) : [],
  ]);
  const previousGroups = new Map(groups(prior).map((r) => [r.department, r]));
  const institutionRate = rate(rows.filter((r) => r.status === 'Placed').length, rows.length) ?? 0;
  const departments = groups(rows)
    .map((d) => {
      const previous = previousGroups.get(d.department);
      return {
        ...d,
        previous,
        placementRateChange: previous ? d.placementRate - previous.placementRate : 0,
        packageChange: previous ? d.averagePackage - previous.averagePackage : 0,
      };
    })
    .sort((a, b) => b.placementRate - a.placementRate);
  const risks = departments
    .filter(
      (d) =>
        institutionRate - d.placementRate >= INSIGHT_THRESHOLDS.departmentRisk &&
        d.totalStudents >= INSIGHT_THRESHOLDS.minimumSampleSize
    )
    .map((d) => ({
      department: d.department,
      placementRate: d.placementRate,
      institutionRate,
      gap: institutionRate - d.placementRate,
      affectedStudents: d.totalStudents - d.placedStudents,
      description: d.department + ' is below the cohort placement rate.',
    }));
  return { departments, institutionRate, risks };
}
