import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import { Panel, State } from './WorkspacePanel';
import { usePanel, percent, tones, action, students, field } from './workspaceData';
import type { Scope, Show, Register } from './workspaceData';
export function Progress({ scope, show }: { scope: Scope; show: Show }) {
  const q = usePanel<{ day: string; total: number }[]>('progress', scope);
  const [params, setParams] = useSearchParams();
  const year = /^(\d{4})\/(\d{4})$/.exec(scope.academicYear);
  const previous = year ? Number(year[1]) - 1 + '/' + year[1] : '';
  const compare = !!previous && params.get('compare') === 'previous';
  const prior = usePanel<{ day: string; total: number }[]>(
    'progress',
    { ...scope, academicYear: previous },
    compare
  );
  return (
    <Panel title="Placement progress">
      <State query={q}>
        {(rows) => {
          const start = year ? Date.UTC(Number(year[1]), 5, 1) : null;
          const week = (day: string, offset: number) =>
            Math.floor((Date.parse(day) - offset) / (7 * 86400000)) + 1;
          const valid = (values: typeof rows, offset: number) =>
            values.length > 0 &&
            values.every((r) => week(r.day, offset) >= 1 && week(r.day, offset) <= 53);
          const priorStart = year ? Date.UTC(Number(year[1]) - 1, 5, 1) : 0;
          const aligned =
            start !== null &&
            compare &&
            prior.data &&
            valid(rows, start) &&
            valid(prior.data, priorStart);
          const weekly = new Map<number, { week: number; current?: number; previous?: number }>();
          if (aligned && start !== null) {
            for (const [values, offset, key] of [
              [rows, start, 'current'],
              [prior.data!, priorStart, 'previous'],
            ] as const) {
              for (const r of values) {
                const w = week(r.day, offset);
                const point = weekly.get(w) ?? { week: w };
                point[key] = r.total;
                weekly.set(w, point);
              }
            }
          }
          const points: { week: string | number; current?: number; previous?: number }[] = [
            ...weekly.values(),
          ].sort((a, b) => a.week - b.week);
          return (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
                Cumulative students with a dated live offer acceptance or confirmation. Imported
                placements have no recorded event date.
              </p>
              {rows.length ? (
                <>
                  {previous && (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={compare}
                        onChange={(e) => {
                          if (e.target.checked) params.set('compare', 'previous');
                          else params.delete('compare');
                          setParams(params);
                        }}
                      />
                      Compare with {previous}
                    </label>
                  )}
                  {compare && (
                    <State query={prior}>
                      {(past) => (
                        <p className="text-xs text-muted-foreground">
                          {aligned
                            ? 'Weeks since 1 June · ' +
                              scope.academicYear +
                              ' recorded through ' +
                              rows[rows.length - 1]!.day +
                              ' · ' +
                              previous +
                              ' through ' +
                              past[past.length - 1]!.day
                            : 'Comparison unavailable for these dates.'}
                        </p>
                      )}
                    </State>
                  )}
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart
                      data={
                        aligned
                          ? points
                          : rows.map((r) => ({
                              week: r.day,
                              current: r.total,
                              previous: undefined,
                            }))
                      }
                    >
                      <XAxis
                        dataKey="week"
                        tickFormatter={(v) => (aligned ? 'W' + v : String(v))}
                      />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Line
                        stroke={tones[0]}
                        dataKey="current"
                        name={scope.academicYear}
                        type="stepAfter"
                        connectNulls
                        isAnimationActive={false}
                      />
                      {aligned && (
                        <Line
                          stroke={tones[1]}
                          dataKey="previous"
                          name={previous}
                          type="stepAfter"
                          connectNulls
                          isAnimationActive={false}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                  <button
                    className={action}
                    onClick={() =>
                      show(
                        aligned
                          ? {
                              title: 'Placement progress',
                              columns: ['Academic week', scope.academicYear, previous],
                              rows: points.map((p) => [
                                p.week,
                                p.current ?? '—',
                                p.previous ?? '—',
                              ]),
                            }
                          : {
                              title: 'Placement progress',
                              columns: ['Day (IST)', 'Cumulative students'],
                              rows: rows.map((r) => [r.day, r.total]),
                            }
                      )
                    }
                  >
                    View data
                  </button>
                </>
              ) : (
                <p className="rounded-lg bg-muted p-5">
                  No dated placement confirmations in this cohort.
                </p>
              )}
            </>
          );
        }}
      </State>
    </Panel>
  );
}
export function Outcomes({ data, show }: { data: Register; show: Show }) {
  const [relative, setRelative] = useState(false);
  const statuses = ['Placed', 'Seeking', 'Unknown'];
  const groups = [...new Set(data.rows.map((r) => r.department))].sort().map((department) => {
    const rows = data.rows.filter((r) => r.department === department);
    const counts = statuses.map((s) => rows.filter((r) => r.status === s).length);
    return { department, rows, counts };
  });
  return (
    <Panel title="Department placement outcomes">
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <p className="text-sm text-muted-foreground">Placed · Seeking · Unknown</p>
        <button className={field} onClick={() => setRelative(!relative)}>
          {relative ? 'Percentage' : 'Count'} ⇄
        </button>
      </div>
      {groups.length === 0 && <p>No students in this register.</p>}
      {groups.map((g) => (
        <div key={g.department} className="mb-4">
          <div className="flex justify-between text-sm">
            <strong>{g.department}</strong>
            <span>
              {g.rows.length} students · {percent(g.counts[0]!, g.rows.length)} placed
            </span>
          </div>
          <div className="my-1 flex h-5 w-full overflow-hidden rounded bg-muted">
            {g.counts.map(
              (n, i) =>
                n > 0 && (
                  <button
                    key={i}
                    aria-label={g.department + ' ' + statuses[i] + ': ' + n}
                    title={
                      g.department +
                      ' · ' +
                      g.rows.length +
                      ' students · ' +
                      g.counts.join(' / ') +
                      ' placed / seeking / unknown · ' +
                      percent(g.counts[0]!, g.rows.length) +
                      ' placed'
                    }
                    style={{
                      backgroundColor: tones[i],
                      width:
                        (100 * n) /
                          (relative
                            ? g.rows.length
                            : Math.max(...groups.map((d) => d.rows.length))) +
                        '%',
                    }}
                    onClick={() =>
                      show(
                        students(
                          g.department + ' · ' + statuses[i],
                          g.rows.filter((r) => r.status === statuses[i]),
                          data.definition
                        )
                      )
                    }
                  />
                )
            )}
          </div>
          <p className="text-xs">
            {statuses
              .map(
                (s, i) => s + ' ' + (relative ? percent(g.counts[i]!, g.rows.length) : g.counts[i])
              )
              .join(' · ')}
          </p>
        </div>
      ))}
      <button
        className={action}
        onClick={() => show(students('Department outcomes', data.rows, data.definition))}
      >
        View data
      </button>
    </Panel>
  );
}
export function Salary({ data, show }: { data: Register; show: Show }) {
  const placed = data.rows.filter((r) => r.status === 'Placed');
  const pay = placed
    .flatMap((r) => (r.band && r.fixedSalaryLpa !== null ? [r.fixedSalaryLpa] : []))
    .sort((a, b) => a - b);
  const mid = Math.floor(pay.length / 2);
  const bars = data.bands.map((label) => ({
    label,
    records: placed.filter((r) => r.band === label),
  }));
  const pick = (label: string) =>
    show(
      students(
        label,
        placed.filter((r) => r.band === label),
        'Annual fixed pay in ₹ LPA from the imported register. Role is unavailable.'
      )
    );
  return (
    <Panel title="Annual fixed pay">
      <p className="text-2xl font-semibold">
        {pay.length
          ? '₹ ' + ((pay[mid]! + pay[Math.floor((pay.length - 1) / 2)]!) / 2).toFixed(2) + ' LPA'
          : '—'}{' '}
        median
      </p>
      <p className="my-2 text-sm">
        Average{' '}
        {pay.length ? (pay.reduce((a, b) => a + b, 0) / pay.length).toFixed(2) + ' LPA' : '—'} ·{' '}
        {pay.length} with pay · {placed.length - pay.length} missing or invalid
      </p>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={bars.map((b) => ({ label: b.label, count: b.records.length }))}>
          <XAxis dataKey="label" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar
            dataKey="count"
            fill={tones[0]}
            isAnimationActive={false}
            onClick={(_, index) => {
              const band = bars[index];
              if (band) pick(band.label);
            }}
          />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex flex-wrap gap-3">
        {bars.map((b) => (
          <button className={action} key={b.label} onClick={() => pick(b.label)}>
            {b.label} ({b.records.length})
          </button>
        ))}
      </div>
      <button
        className={action}
        onClick={() =>
          show(students('Annual fixed pay', placed, 'Imported placements, including missing pay.'))
        }
      >
        View data
      </button>
    </Panel>
  );
}
