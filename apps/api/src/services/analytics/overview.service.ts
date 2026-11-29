import { AnalyticsFilterInput } from '../../schemas/analytics.schema';
import { prisma, computeMedian } from './analytics.service';

import { register, rate } from './workspace.service';

interface OverviewStats {
  totalStudents: number;
  eligibleStudents: number;
  placedStudents: number;
  unplacedStudents: number;
  placementRate: number;
  overallPlacementRate: number;
  activeDrives: number;
  participatingCompanies: number;
  totalOffers: number;
  averagePackage: number | null;
  medianPackage: number | null;
  highestPackage: number | null;
  recruiterRetentionRate: number | null;
}

export interface OverviewResponse {
  current: OverviewStats;
  previous: OverviewStats | null;
}

async function fetchOverviewStats(
  filters: AnalyticsFilterInput,
  yearOverride?: string
): Promise<OverviewStats> {
  const rows = await register({ ...filters, academicYear: yearOverride ?? filters.academicYear });
  const totalStudents = rows.length;
  const eligibleStudents = rows.filter((r) => r.activeBacklogs === 0).length;
  const placed = rows.filter((r) => r.status === 'Placed');
  const placedStudents = placed.length;
  const pay = placed
    .flatMap((r) => (r.band && r.fixedSalaryLpa !== null ? [r.fixedSalaryLpa] : []))
    .sort((a, b) => a - b);
  const medianPackage = pay.length ? computeMedian(pay) : null;

  // Live drive data
  const driveYear = yearOverride ?? filters.academicYear ?? undefined;
  const driveWhere: Record<string, unknown> = {};
  if (driveYear && driveYear !== 'All Years') {
    driveWhere.academicYear = driveYear;
  }

  const [activeDrives, companyGroups, offerCount] = await Promise.all([
    prisma.placementDrive.count({
      where: { ...driveWhere, status: 'ACTIVE' },
    }),
    prisma.placementDrive.groupBy({
      by: ['companyId'],
      where: driveWhere,
    }),
    prisma.driveApplication.count({
      where: {
        OR: [
          { status: { in: ['OFFERED', 'ACCEPTED'] } },
          { offerLetter: { offerLetterUrl: { not: null } } },
          { offerLetter: { acceptedAt: { not: null } } },
          { offerLetter: { confirmedAt: { not: null } } },
        ],
        student:
          filters.department && filters.department !== 'All Departments'
            ? { branch: filters.department }
            : undefined,
        drive: driveWhere,
      },
    }),
  ]);

  const unplacedStudents = rows.filter((r) => r.status === 'Seeking').length;
  const placementRate = rate(placedStudents, totalStudents) ?? 0;
  const overallPlacementRate = placementRate;
  return {
    totalStudents,
    eligibleStudents,
    placedStudents,
    unplacedStudents,
    placementRate,
    overallPlacementRate,
    activeDrives,
    participatingCompanies: companyGroups.length,
    totalOffers: offerCount,
    averagePackage: pay.length ? pay.reduce((a, b) => a + b, 0) / pay.length : null,
    medianPackage,
    highestPackage: pay[pay.length - 1] ?? null,
    recruiterRetentionRate: null, // computed separately if compareWith present
  };
}

/**
 * Compute recruiter retention: returning companies / previous-year companies.
 */
async function computeRecruiterRetention(
  currentYear: string,
  previousYear: string
): Promise<number | null> {
  const [currentCompanies, previousCompanies] = await Promise.all([
    prisma.importedStudent.groupBy({
      by: ['companyName'],
      where: {
        academicYear: currentYear,
        companyName: { not: null },
        placementStatus: 'Placed',
      },
    }),
    prisma.importedStudent.groupBy({
      by: ['companyName'],
      where: {
        academicYear: previousYear,
        companyName: { not: null },
        placementStatus: 'Placed',
      },
    }),
  ]);

  if (previousCompanies.length === 0) return null;

  const prevNames = new Set(previousCompanies.map((c) => c.companyName));
  const returning = currentCompanies.filter((c) => prevNames.has(c.companyName));

  return parseFloat(((returning.length / previousCompanies.length) * 100).toFixed(1));
}

export async function getOverview(filters: AnalyticsFilterInput): Promise<OverviewResponse> {
  const current = await fetchOverviewStats(filters);

  let previous: OverviewStats | null = null;
  if (
    filters.academicYear &&
    filters.compareWith &&
    filters.academicYear !== 'All Years' &&
    filters.compareWith !== 'All Years'
  ) {
    previous = await fetchOverviewStats(filters, filters.compareWith);
    // Compute recruiter retention
    const currentYear = filters.academicYear;
    current.recruiterRetentionRate = await computeRecruiterRetention(
      currentYear,
      filters.compareWith
    );
  }

  return { current, previous };
}
