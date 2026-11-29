import { lazy, Suspense, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { AnalyticsFilters } from './AnalyticsFilters';
import { AnalysisResult, presetChart, renderNumber } from './AnalysisResult';
import { AnalyticsChart } from './AnalyticsChart';
import { State, Panel, DataDialog } from './WorkspacePanel';
import { field } from './workspaceData';
import {
  explorerKey,
  loadRegistry,
  loadPreferences,
  savePreferences,
  useAnalysis,
  scopeText,
  label,
} from './explorerData';
import type { Registry, Scope, Preferences, ChartConfig } from './explorerData';
import type { Detail } from './workspaceData';

const StatisticalAnalytics = lazy(() => import('./StatisticalAnalytics'));
const ChartExplorer = lazy(() => import('./ChartExplorer'));
const ApplicationPanel = lazy(() =>
  import('./ApplicationOutcomes').then((m) => ({ default: m.ApplicationPanel }))
);
const Progress = lazy(() => import('./PlacementCharts').then((m) => ({ default: m.Progress })));
const DrivePanels = lazy(() =>
  import('./DriveOperations').then((m) => ({ default: m.DrivePanels }))
);
import { usePanel } from './workspaceData';
import type { Drive } from './workspaceData';

const tabs = [
  ['overview', 'Executive overview'],
  ['performance', 'Placement performance'],
  ['students', 'Students'],
  ['pipeline', 'Recruitment pipeline'],
  ['companies', 'Company intelligence'],
  ['pay', 'Salary and compensation'],
  ['skills', 'Skills and industry'],
  ['trends', 'Placement trends'],
  ['statistics', 'Advanced statistics'],
  ['explorer', 'Chart explorer'],
  ['reports', 'Reports and insights'],
] as const;
const p = presetChart;
const chartSets = {
  performance: [
    p('Department placement rate', 'register', 'department', 'placementRate', 'percent'),
    p(
      'Placement outcomes by department',
      'register',
      'department',
      'records',
      'count',
      'mekko',
      'outcome'
    ),
    p('Academic year placement rate', 'register', 'year', 'placementRate', 'percent', 'line'),
  ],
  students: [
    p(
      'Academic bands and placement outcomes',
      'register',
      'cgpaBand',
      'records',
      'count',
      'heatmap',
      'outcome'
    ),
    p('Register outcomes', 'register', 'outcome', 'records', 'count', 'donut'),
    p('Applications by graduation batch', 'applications', 'batch', 'students', 'distinct'),
  ],
  pipeline: [
    p(
      'Applications by department and current status',
      'applications',
      'department',
      'records',
      'count',
      'sankey',
      'status'
    ),
    p(
      'Recruitment activity by company',
      'applications',
      'company',
      'records',
      'count',
      'heatmap',
      'status'
    ),
  ],
  companies: [
    p('Recruiter application volume', 'applications', 'company', 'records', 'count', 'lollipop'),
    p('Recorded offers by company', 'applications', 'company', 'offers'),
    p(
      'Industry and company opportunities',
      'drives',
      'industry',
      'records',
      'count',
      'treemap',
      'company'
    ),
    p('Job role opportunities', 'drives', 'role'),
  ],
  pay: [
    p('Annual fixed pay bands', 'register', 'payBand', 'records', 'count', 'bar'),
    p(
      'Median annual fixed pay by department',
      'register',
      'department',
      'pay',
      'median',
      'lollipop'
    ),
  ],
  skills: [
    p('Most requested skills', 'skills', 'skill', 'records', 'count', 'lollipop'),
    p(
      'Skills requested across industries',
      'skills',
      'industry',
      'records',
      'count',
      'heatmap',
      'skill'
    ),
    p('Opportunity work modes', 'drives', 'workMode', 'records', 'count', 'donut'),
  ],
};
const kpis = [
  p('Total-batch placement rate', 'register', 'year', 'placementRate', 'percent'),
  p('Median annual fixed pay', 'register', 'year', 'pay', 'median'),
  p('Offer acceptance rate', 'applications', 'year', 'acceptanceRate', 'percent'),
  p('Application to offer rate', 'applications', 'year', 'offerRate', 'percent'),
];
const universalYears = (config: ChartConfig, scope: Scope) => ({
  ...config.query,
  limit: 100,
  scope,
});
function SummaryCard({
  config,
  scope,
  registry,
  prior,
  target,
  open,
}: {
  config: ChartConfig;
  scope: Scope;
  registry: Registry;
  prior?: string;
  target?: number | null;
  open: (d: Detail) => void;
}) {
  const compare = useAnalysis(
    universalYears(config, { ...scope, year: 'All Years' }),
    !!prior || (!scope.from && !scope.to)
  );
  const direct = scope.year === 'All Years' || !!scope.from || !!scope.to;
  const current = useAnalysis(
    { ...config.query, x: config.query.dataset === 'register' ? 'department' : 'status', scope },
    direct
  );
  const shown =
    scope.year === 'All Years'
      ? current.data?.summary
      : compare.data?.points.find((r) => r.label === scope.year);
  const previous = compare.data?.points.find((r) => r.label === prior);
  const row = scope.from || scope.to || !compare.data ? current.data?.summary : shown;
  const percent = config.query.aggregation === 'percent';
  const delta = row?.value != null && previous?.value != null ? row.value - previous.value : null;
  const historical =
    compare.data?.points.filter(
      (r) => !scope.year || scope.year === 'All Years' || r.label <= scope.year
    ) ?? [];
  const cardQuery = direct ? current : compare;
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4">
      <button
        className="text-left text-sm font-medium underline underline-offset-4"
        onClick={() =>
          open({
            title: config.name,
            columns: ['Period', 'Value', 'Observations'],
            rows: [
              ...(row ? [[scope.year ?? 'Current', row.value ?? 'Unavailable', row.sample]] : []),
              ...(previous
                ? [[prior ?? '', previous.value ?? 'Unavailable', previous.sample]]
                : []),
            ],
            note: registry.metrics[config.query.metric]?.description + ' ' + scopeText(scope),
          })
        }
      >
        {config.name}
      </button>
      <State query={cardQuery} fresh={false}>
        {() => (
          <>
            <strong className="mt-2 block text-2xl tabular-nums">
              {renderNumber(row?.value)}
              {row?.value != null && (percent ? '%' : config.query.metric === 'pay' ? ' LPA' : '')}
            </strong>
            <span className="text-xs text-muted-foreground">
              {delta === null
                ? 'Comparison unavailable'
                : (delta > 0 ? '↑ +' : delta < 0 ? '↓ ' : '→ ') +
                  renderNumber(delta) +
                  (percent ? ' pp' : ' LPA') +
                  ' vs ' +
                  prior +
                  ' (' +
                  renderNumber(previous?.value) +
                  ')'}
            </span>
            {target != null && config.query.metric === 'placementRate' && (
              <span className="block text-xs">Target {target}%</span>
            )}
            {historical.filter((r) => r.value !== null).length > 1 && (
              <AnalyticsChart
                sparkline
                name={config.name + ' trend'}
                option={{
                  grid: { left: 3, right: 3, top: 5, bottom: 5 },
                  xAxis: { type: 'category', show: false, data: historical.map((r) => r.label) },
                  yAxis: { type: 'value', show: false, scale: true },
                  series: [{ type: 'line', data: historical.map((r) => r.value), symbolSize: 3 }],
                }}
              />
            )}
          </>
        )}
      </State>
    </div>
  );
}
function FollowUp({
  scope,
  registry,
  go,
  onDepartment,
}: {
  scope: Scope;
  registry: Registry;
  go: (t: string) => void;
  onDepartment: (d: string) => void;
}) {
  const rates = useAnalysis({
    ...p('', 'register', 'department', 'placementRate', 'percent').query,
    order: 'asc',
    scope,
  });
  const offers = useAnalysis({ ...p('', 'applications', 'status', 'offers').query, scope });
  return (
    <Panel title="Reports and insights">
      <State query={rates}>
        {(data) => {
          const below = data.points.find(
            (d) =>
              d.value !== null &&
              d.sample >= 10 &&
              data.summary.value !== null &&
              data.summary.value - d.value >= 10
          );
          return below ? (
            <div className="mb-4 rounded-lg border-l-4 border-amber-500 bg-muted/50 p-4">
              <p className="font-medium">{below.label} is below the selected cohort rate</p>
              <p className="text-sm">
                {renderNumber(below.value)}% placed across {below.sample} records. The selected
                cohort rate is {renderNumber(data.summary.value)}% for {scope.year}. Review support
                with this department.
              </p>
              <button
                className={field}
                onClick={() => {
                  onDepartment(below.label);
                }}
              >
                Review department outcomes
              </button>
            </div>
          ) : (
            <p className="mb-4 text-sm">
              No department in the displayed results is at least 10 percentage points below the
              selected cohort rate with 10 or more register records.
            </p>
          );
        }}
      </State>
      <State query={offers}>
        {(data) => (
          <p className="text-sm">
            {data.sample
              ? renderNumber(data.summary.value) +
                ' recorded offers across ' +
                data.sample +
                ' live applications. Review the recruitment pipeline to see current statuses.'
              : 'No live applications for these recruitment filters.'}
          </p>
        )}
      </State>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={field} onClick={() => go('pipeline')}>
          Review pipeline
        </button>
        <button className={field} onClick={() => window.print()}>
          Print or save PDF
        </button>
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer">Metric definitions and coverage</summary>
        <dl className="mt-2 grid gap-2">
          {Object.values(registry.metrics).map((m) => (
            <div key={m.label}>
              <dt className="font-medium">{m.label}</dt>
              <dd className="text-sm text-muted-foreground">{m.description}</dd>
            </div>
          ))}
        </dl>
      </details>
    </Panel>
  );
}
function ScheduledDrives({ scope }: { scope: Scope }) {
  const query = usePanel<Drive[]>('operations', { academicYear: scope.year ?? '', department: '' });
  return (
    <State query={query}>
      {(drives) => (
        <>
          <p className="text-xs text-muted-foreground">
            This operational schedule uses academic year only.
          </p>
          <DrivePanels
            drives={drives}
            now={query.dataUpdatedAt}
            scope={{ academicYear: scope.year ?? '', department: '' }}
          />
        </>
      )}
    </State>
  );
}
export default function IntelligenceDashboard() {
  const [params, setParams] = useSearchParams();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'year'>('month');
  const user = useAuthStore((s) => s.user?.id);
  const client = useQueryClient();
  const options = useQuery({
    queryKey: [...explorerKey, 'options'],
    queryFn: ({ signal }) => loadRegistry(signal),
    staleTime: 180000,
  });
  const preferences = useQuery({
    queryKey: [...explorerKey, 'preferences', user],
    queryFn: ({ signal }) => loadPreferences(signal),
    enabled: !!user,
  });
  const save = useMutation({
    mutationFn: savePreferences,
    onSuccess: (value) => client.setQueryData([...explorerKey, 'preferences', user], value),
  });
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab')! : 'overview';
  function navigate(next: string) {
    setParams((current) => {
      const copy = new URLSearchParams(current);
      copy.set('tab', next);
      return copy;
    });
  }
  return (
    <main className="mx-auto grid max-w-[100rem] gap-4 p-4 md:p-7 print:p-0">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Placement Intelligence</h1>
          <p className="text-sm text-muted-foreground">Placement Analytics</p>
        </div>
        <button
          className={field + ' print:hidden'}
          onClick={() => client.invalidateQueries({ queryKey: ['analytics'] })}
        >
          Refresh analytics
        </button>
      </header>
      <nav
        aria-label="Placement analytics views"
        className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-2 print:hidden"
      >
        {tabs.map(([key, name]) => (
          <button
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            className={
              'rounded px-3 py-2 text-sm ' +
              (tab === key ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')
            }
            onClick={() => navigate(key)}
          >
            {name}
          </button>
        ))}
      </nav>
      <State query={options} fresh={false}>
        {(registry) => {
          const scope: Scope = {
            year: params.get('year') || registry.active,
            departments: params.getAll('department'),
          };
          for (const key of [
            'company',
            'industry',
            'role',
            'location',
            'workMode',
            'outcome',
            'status',
            'batch',
            'from',
            'to',
          ] as const) {
            const val = params.get(key);
            if (val) scope[key] = val;
          }
          for (const key of ['minCgpa', 'maxCgpa', 'minPay', 'maxPay'] as const) {
            const val = params.get(key);
            if (val !== null && Number.isFinite(Number(val))) scope[key] = Number(val);
          }
          function apply(value: Scope) {
            setParams((current) => {
              const next = new URLSearchParams(current);
              Object.keys(scope).forEach((key) =>
                next.delete(key === 'departments' ? 'department' : key)
              );
              Object.entries(value).forEach(([key, val]) => {
                if (Array.isArray(val)) val.forEach((v) => next.append('department', v));
                else if (val !== undefined) next.set(key, String(val));
              });
              return next;
            });
          }
          const focus = (department: string) => apply({ ...scope, departments: [department] });
          const prior =
            scope.year === 'All Years' || scope.from || scope.to
              ? undefined
              : registry.years.find((y) => y < scope.year!);
          const charts = (configs: ChartConfig[]) => (
            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              {configs.map((config) => (
                <AnalysisResult
                  key={config.id}
                  config={{
                    ...config,
                    query: {
                      ...config.query,
                      scope:
                        config.query.x === 'year' &&
                        config.query.dataset === 'register' &&
                        !config.pinned
                          ? { ...scope, year: 'All Years' }
                          : scope,
                    },
                  }}
                  registry={registry}
                  target={
                    config.query.metric === 'placementRate' ? preferences.data?.target : undefined
                  }
                  onDepartment={focus}
                />
              ))}
            </div>
          );
          const summary = (
            ['performance', 'students', 'pipeline', 'companies', 'pay', 'skills'] as const
          ).find((t) => t === tab);
          const legacyScope = {
            academicYear: scope.year ?? '',
            department: scope.departments[0] ?? '',
          };
          const saveAll = (value: Preferences) => save.mutate(value);
          return (
            <>
              <div className="sticky top-0 z-10 min-w-0 print:hidden">
                <AnalyticsFilters
                  key={JSON.stringify(scope)}
                  registry={registry}
                  scope={scope}
                  apply={apply}
                  save={saveAll}
                  preferences={preferences.data}
                  busy={save.isPending}
                />
              </div>
              <p className="hidden text-sm print:block">
                {scopeText(scope)} · Generated {new Date().toLocaleDateString('en-IN')}
              </p>
              {preferences.isError && (
                <p role="alert">
                  Saved settings unavailable.{' '}
                  <button className={field} onClick={() => preferences.refetch()}>
                    Retry settings
                  </button>
                </p>
              )}
              {save.isError && <p role="alert">Preferences could not be saved. Try again.</p>}
              <Suspense
                fallback={
                  <div
                    aria-label="Loading analytics"
                    className="h-32 rounded-xl bg-muted motion-safe:animate-pulse"
                  />
                }
              >
                {tab === 'overview' && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      {kpis.map((config) => (
                        <SummaryCard
                          key={config.id}
                          scope={scope}
                          registry={registry}
                          prior={prior}
                          config={config}
                          target={preferences.data?.target}
                          open={setDetail}
                        />
                      ))}
                    </div>
                    {charts([
                      p(
                        'Department outcomes',
                        'register',
                        'department',
                        'records',
                        'count',
                        'bar',
                        'outcome'
                      ),
                      p(
                        'Monthly application activity',
                        'applications',
                        'month',
                        'records',
                        'count',
                        'area'
                      ),
                    ])}
                    {preferences.data?.charts.some((c) => c.pinned) && (
                      <>
                        <h2 className="text-lg font-semibold">Pinned charts</h2>
                        {charts(preferences.data.charts.filter((c) => c.pinned))}
                      </>
                    )}
                  </>
                )}
                {summary && charts(chartSets[summary])}
                {tab === 'pipeline' && (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Drive round results use a single department and academic year. For
                      multi-department or more granular analysis use the pipeline charts above.
                    </p>
                    {scope.departments.length <= 1 && (
                      <ApplicationPanel scope={legacyScope} tab="Progression" show={setDetail} />
                    )}
                    <ScheduledDrives scope={scope} />
                  </>
                )}
                {tab === 'companies' && scope.departments.length <= 1 && (
                  <details>
                    <summary className="cursor-pointer">Open company application records</summary>
                    <ApplicationPanel scope={legacyScope} tab="Recruiters" show={setDetail} />
                  </details>
                )}
                {tab === 'trends' && (
                  <>
                    <label className="flex items-center gap-2 text-sm">
                      Application time grain{' '}
                      <select
                        className={field}
                        value={period}
                        onChange={(e) => setPeriod(e.target.value as typeof period)}
                      >
                        {['day', 'week', 'month', 'year'].map((x) => (
                          <option key={x} value={x}>
                            {label(x)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {charts([
                      {
                        ...p(
                          'Application activity by application date',
                          'applications',
                          period,
                          'records',
                          'count',
                          'line'
                        ),
                        query: { ...p('', 'applications', period).query, limit: 100 },
                      },
                      p('Yearly fixed pay median', 'register', 'year', 'pay', 'median', 'line'),
                      p(
                        'Academic year placement rate',
                        'register',
                        'year',
                        'placementRate',
                        'percent',
                        'line'
                      ),
                    ])}
                    {scope.departments.length <= 1 && (
                      <>
                        <p className="text-xs text-muted-foreground">
                          Confirmed placement progress uses the academic year and one department.
                        </p>
                        <Progress scope={legacyScope} show={setDetail} />
                      </>
                    )}
                    <Panel title="Historical coverage">
                      <p>
                        Imported placement records have no verified placement date. Applications can
                        be grouped by applied date. Status transitions, issued CTC, and comparable
                        forecasts require additional historical records.
                      </p>
                    </Panel>
                  </>
                )}
                {tab === 'statistics' && <StatisticalAnalytics scope={scope} />}
                {tab === 'explorer' && (
                  <ChartExplorer
                    registry={registry}
                    scope={scope}
                    preferences={preferences.data}
                    busy={save.isPending}
                    save={saveAll}
                    onDepartment={focus}
                    restoreScope={apply}
                  />
                )}
                {tab === 'reports' && (
                  <>
                    <FollowUp
                      scope={scope}
                      registry={registry}
                      go={navigate}
                      onDepartment={focus}
                    />
                    <Panel title="Placement target">
                      <p className="text-sm text-muted-foreground">
                        Optional personal benchmark for total-batch placement rate across the
                        dashboard.
                      </p>
                      <form
                        className="mt-2 flex flex-wrap gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const value = new FormData(e.currentTarget).get('target');
                          if (preferences.data)
                            saveAll({
                              ...preferences.data,
                              target: value === '' ? null : Number(value),
                            });
                        }}
                      >
                        <input
                          className={field}
                          key={preferences.data?.target ?? 'none'}
                          aria-label="Placement target percentage"
                          type="number"
                          name="target"
                          min="0"
                          max="100"
                          step="0.1"
                          defaultValue={preferences.data?.target ?? ''}
                          placeholder="Target %"
                        />
                        <button className={field} disabled={!preferences.data || save.isPending}>
                          Save target
                        </button>
                      </form>
                    </Panel>
                    {charts([
                      p(
                        'Executive placement summary by year',
                        'register',
                        'year',
                        'placementRate',
                        'percent',
                        'bar'
                      ),
                      p('Company recruitment report', 'applications', 'company', 'offers'),
                    ])}
                  </>
                )}
              </Suspense>
              {detail && (
                <DataDialog data={detail} scope={legacyScope} close={() => setDetail(null)} />
              )}
            </>
          );
        }}
      </State>
    </main>
  );
}
