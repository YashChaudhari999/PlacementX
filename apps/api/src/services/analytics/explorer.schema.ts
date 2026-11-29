import { z } from 'zod';

export const dimensionKeys = [
  'year',
  'department',
  'outcome',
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
  'skill',
  'cgpaBand',
  'payBand',
] as const;
export const metricKeys = [
  'records',
  'students',
  'placed',
  'placementRate',
  'pay',
  'cgpa',
  'offers',
  'accepted',
  'acceptanceRate',
  'offerRate',
  'processingDays',
] as const;
export const functions = [
  'count',
  'distinct',
  'sum',
  'average',
  'median',
  'min',
  'max',
  'percent',
  'p90',
] as const;

const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((date) => {
    const time = new Date(date);
    return Number.isFinite(time.getTime()) && time.toISOString().slice(0, 10) === date;
  });
export const scopeSchema = z
  .object({
    year: z.string().max(30).optional(),
    departments: z.array(z.string().min(1).max(120)).max(20).default([]),
    company: z.string().max(120).optional(),
    industry: z.string().max(120).optional(),
    role: z.string().max(200).optional(),
    location: z.string().max(200).optional(),
    workMode: z.string().max(80).optional(),
    outcome: z.enum(['Placed', 'Seeking', 'Unknown']).optional(),
    status: z.string().max(80).optional(),
    batch: z
      .string()
      .regex(/^\d{4}$/)
      .optional(),
    from: validDate.optional(),
    to: validDate.optional(),
    minCgpa: z.number().min(0).max(10).optional(),
    maxCgpa: z.number().min(0).max(10).optional(),
    minPay: z.number().min(0).optional(),
    maxPay: z.number().min(0).optional(),
  })
  .strict()
  .refine(
    (s) =>
      (!s.from || !s.to || s.from <= s.to) &&
      (s.minCgpa === undefined || s.maxCgpa === undefined || s.minCgpa <= s.maxCgpa) &&
      (s.minPay === undefined || s.maxPay === undefined || s.minPay <= s.maxPay),
    'Filter range is reversed'
  );

export const querySchema = z
  .object({
    dataset: z.enum(['register', 'applications', 'drives', 'skills']),
    x: z.enum(dimensionKeys),
    group: z.enum(dimensionKeys).optional(),
    metric: z.enum(metricKeys),
    aggregation: z.enum(functions),
    order: z.enum(['asc', 'desc', 'label']).default('desc'),
    limit: z.number().int().min(1).max(100).default(12),
    scope: scopeSchema,
  })
  .strict();

export const chartTypes = [
  'bar',
  'line',
  'area',
  'donut',
  'heatmap',
  'sankey',
  'treemap',
  'sunburst',
  'lollipop',
  'mekko',
] as const;
export const preferencesSchema = z
  .object({
    charts: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            name: z.string().trim().min(1).max(100),
            query: querySchema,
            type: z.enum(chartTypes),
            pinned: z.boolean(),
            horizontal: z.boolean(),
            legend: z.boolean(),
            labels: z.boolean(),
            compare: z.string().max(30).optional(),
          })
          .strict()
      )
      .max(20),
    presets: z
      .array(z.object({ name: z.string().trim().min(1).max(80), scope: scopeSchema }).strict())
      .max(12),
    target: z.number().min(0).max(100).nullable(),
  })
  .strict();

export type Scope = z.infer<typeof scopeSchema>;
export type Query = z.infer<typeof querySchema>;
export type Metric = Query['metric'];
export type Dimension = Query['x'];
