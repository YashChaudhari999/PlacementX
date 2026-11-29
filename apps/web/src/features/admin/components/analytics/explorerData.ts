import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export type Dataset = 'register' | 'applications' | 'drives' | 'skills';
export type Scope = {
  year?: string;
  departments: string[];
  company?: string;
  industry?: string;
  role?: string;
  location?: string;
  workMode?: string;
  outcome?: string;
  status?: string;
  batch?: string;
  from?: string;
  to?: string;
  minCgpa?: number;
  maxCgpa?: number;
  minPay?: number;
  maxPay?: number;
};
export type Query = {
  dataset: Dataset;
  x: string;
  group?: string;
  metric: string;
  aggregation: string;
  order?: 'asc' | 'desc' | 'label';
  limit?: number;
  scope: Scope;
};
export type ChartType =
  | 'bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'heatmap'
  | 'sankey'
  | 'treemap'
  | 'sunburst'
  | 'lollipop'
  | 'mekko';
export type ChartConfig = {
  id: string;
  name: string;
  query: Query;
  type: ChartType;
  pinned: boolean;
  horizontal: boolean;
  legend: boolean;
  labels: boolean;
  compare?: string;
};
export type Preferences = {
  charts: ChartConfig[];
  presets: { name: string; scope: Scope }[];
  target: number | null;
};
export type Registry = {
  active: string;
  years: string[];
  departments: string[];
  companies: { value: string; label: string }[];
  industries: string[];
  roles: string[];
  locations: string[];
  workModes: string[];
  statuses: string[];
  batches: string[];
  datasets: Record<
    Dataset,
    { label: string; dimensions: string[]; metrics: string[]; filters: string[] }
  >;
  metrics: Record<string, { label: string; description: string; functions: string[] }>;
};
export type Point = {
  label: string;
  group: string;
  value: number | null;
  sample: number;
  numerator?: number;
  denominator?: number;
};
export type Result = {
  points: Point[];
  categories: number;
  sample: number;
  summary: Pick<Point, 'value' | 'sample' | 'numerator' | 'denominator'>;
  scope: Scope;
  definition: string;
  ignored: string[];
  updatedAt: string;
};
const base = '/admin/analytics/explorer';
export const explorerKey = ['analytics', 'explorer'];
export const loadRegistry = async (signal: AbortSignal) =>
  (await api.get<Registry>(base + '/options', { signal })).data;
export const loadPreferences = async (signal: AbortSignal) =>
  (await api.get<Preferences>(base + '/preferences', { signal })).data;
export const savePreferences = async (value: Preferences) =>
  (await api.put<Preferences>(base + '/preferences', value)).data;
export function useAnalysis(query: Query, enabled = true) {
  return useQuery({
    queryKey: [...explorerKey, 'query', query],
    queryFn: async ({ signal }) =>
      (await api.post<Result>(base + '/query', query, { signal })).data,
    enabled,
    staleTime: 60000,
    refetchInterval: 90000,
  });
}
type Bin = { min: number; max: number; count: number };
type Shape = { qq: number[][]; density: number[][] };
export type Stats = {
  departmentProfiles: {
    department: string;
    sample: number;
    rate: number;
    cgpa: number;
    pay: number;
  }[];
  control: {
    points: { day: string; value: number }[];
    center: number;
    lower: number;
    upper: number;
    groupSize: number;
  } | null;
  pay: Bin[];
  cgpa: Bin[];
  payShape: Shape;
  cgpaShape: Shape;
  boxPlots: { department: string; sample: number; quartiles: number[] | null; outliers: number }[];
  paired: number;
  coefficient: number | null;
  cells: { cgpa: number; pay: number; count: number }[];
  suppressed: number;
  sample: number;
  scope: Scope;
  updatedAt: string;
};
export function useStatistics(scope: Scope, bins: number, method: string) {
  return useQuery({
    queryKey: [...explorerKey, 'statistics', scope, bins, method],
    queryFn: async ({ signal }) =>
      (await api.post<Stats>(base + '/statistics', { scope, bins, method }, { signal })).data,
    staleTime: 60000,
    refetchInterval: 90000,
  });
}
export const label = (value: string) =>
  ({
    year: 'Academic year',
    department: 'Department',
    cgpaBand: 'CGPA band',
    payBand: 'Annual fixed pay band',
    workMode: 'Work mode',
    minPay: 'Minimum fixed pay',
    maxPay: 'Maximum fixed pay',
    from: 'Start date',
    to: 'End date',
    departments: 'Department',
    minCgpa: 'Minimum CGPA',
    maxCgpa: 'Maximum CGPA',
    p90: '90th percentile',
  })[value] ?? value.replace(/^./, (c) => c.toUpperCase());
export const scopeText = (scope: Scope) =>
  Object.entries(scope)
    .filter(([, v]) => (Array.isArray(v) ? v.length : v !== undefined && v !== ''))
    .map(([k, v]) => label(k) + ' ' + v)
    .join(' / ');
