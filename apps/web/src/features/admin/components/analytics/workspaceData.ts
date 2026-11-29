import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export type Student = {
  studentId: string;
  fullName: string | null;
  academicYear: string;
  department: string;
  status: string;
  companyName: string | null;
  fixedSalaryLpa: number | null;
  band: string | null;
};
export type Drive = {
  id: string;
  title: string;
  company: string;
  status: string;
  window: string;
  open: boolean;
  submittedAt: string | null;
  applications: number;
  deadline: string | null;
  rounds: { title: string; date: string | null; time: string | null; timezone: string }[];
};
export type Application = {
  id: string;
  studentId: string;
  name: string;
  company: string;
  companyId: string;
  driveId: string;
  title: string;
  status: string;
  offered: boolean;
  rounds: { id: string; title: string; roundNumber: number }[];
};
export type Register = { rows: Student[]; definition: string; bands: string[] };
export type Scope = { academicYear: string; department: string };
export type Detail = {
  title: string;
  columns: string[];
  rows: (string | number)[][];
  note?: string;
};
export type Show = (detail: Detail) => void;
export const field = 'rounded-md border border-border bg-background px-3 py-2 text-sm';
export const action = 'text-sm font-medium text-primary underline underline-offset-4';
export const tones = ['var(--primary)', 'var(--muted-foreground)', '#b98126'];
export const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
export const percent = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—');
export function usePanel<T>(panel: string, scope: Scope, enabled = true) {
  return useQuery({
    queryKey: ['analytics', 'workspace', panel, scope],
    queryFn: async () =>
      (await api.get<T>('/admin/analytics/workspace/' + panel, { params: scope })).data,
    enabled,
    staleTime: 60000,
    refetchInterval: 60000,
  });
}
export const students = (title: string, rows: Student[], note: string): Detail => ({
  title,
  note,
  columns: [
    'Student',
    'Student ID',
    'Year',
    'Department',
    'Outcome',
    'Company',
    'Annual fixed pay (₹ LPA)',
  ],
  rows: rows.map((r) => [
    r.fullName || 'Unnamed',
    r.studentId,
    r.academicYear,
    r.department,
    r.status,
    r.companyName || '—',
    r.fixedSalaryLpa ?? '—',
  ]),
});
