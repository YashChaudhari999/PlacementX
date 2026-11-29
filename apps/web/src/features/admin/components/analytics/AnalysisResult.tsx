import { useMemo, useState } from 'react';
import { AnalyticsChart, chartOption } from './AnalyticsChart';
import { useAnalysis, label, scopeText } from './explorerData';
import type { ChartConfig, Query, Point, Registry } from './explorerData';
import { DataDialog, Panel, State } from './WorkspacePanel';
import { field } from './workspaceData';
import type { Detail } from './workspaceData';

export function presetChart(
  name: string,
  dataset: Query['dataset'],
  x: string,
  metric = 'records',
  aggregation = 'count',
  type: ChartConfig['type'] = 'bar',
  group?: string
): ChartConfig {
  return {
    id: name,
    name,
    type,
    query: {
      dataset,
      x,
      metric,
      aggregation,
      group,
      scope: { departments: [] },
      order: ['day', 'week', 'month', 'year'].includes(x) ? 'label' : 'desc',
      limit: 15,
    },
    pinned: false,
    horizontal: type === 'bar',
    legend: true,
    labels: false,
  };
}
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export function renderNumber(value: number | null | undefined) {
  return value == null ? '—' : number.format(value);
}
export function AnalysisResult({
  config,
  registry,
  target,
  onDepartment,
}: {
  config: ChartConfig;
  registry: Registry;
  target?: number | null;
  onDepartment?: (d: string) => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const query = useAnalysis(config.query);
  const priorQuery = useAnalysis(
    { ...config.query, scope: { ...config.query.scope, year: config.compare } },
    !!config.compare
  );
  const comparison = !!config.compare && !config.query.group;
  const points = useMemo(() => {
    const current = query.data?.points ?? [];
    if (!comparison || !priorQuery.data) return current;
    return [
      ...current.map((p) => ({ ...p, group: query.data?.scope.year ?? 'Current' })),
      ...priorQuery.data.points.map((p) => ({ ...p, group: config.compare! })),
    ];
  }, [query.data, priorQuery.data, comparison, config.compare]);
  const option = useMemo(
    () => chartOption(points, config.type, config.horizontal, config.legend, config.labels, target),
    [points, config.type, config.horizontal, config.legend, config.labels, target]
  );
  const metric = registry.metrics[config.query.metric];
  return (
    <Panel title={config.name}>
      <State query={query}>
        {(data) => {
          const open = (selection?: string) => {
            const slice = selection ? points.filter((p) => p.label === selection) : points;
            const detailRow = (p: Point) => [
              p.label,
              p.group || '—',
              p.value ?? 'Unavailable',
              p.sample,
              p.numerator ?? '—',
              p.denominator ?? '—',
            ];
            setDetail({
              title: selection ? config.name + ' / ' + selection : config.name,
              columns: [
                label(config.query.x),
                comparison ? 'Period' : config.query.group ? label(config.query.group) : 'Series',
                metric?.label ?? 'Value',
                'Sample size',
                'Numerator',
                'Denominator',
              ],
              rows: slice.map(detailRow),
              note: data.definition + ' ' + scopeText(data.scope),
            });
          };
          const onPoint = (category: string) => {
            if (
              config.query.x === 'department' &&
              registry.departments.includes(category) &&
              onDepartment
            )
              onDepartment(category);
            else if (points.some((p) => p.label === category)) open(category);
          };
          return (
            <>
              <p className="mb-2 text-sm text-muted-foreground">{data.definition}</p>
              {data.ignored.length > 0 && (
                <p className="mb-2 text-xs text-muted-foreground">
                  Outside this chart’s scope: {data.ignored.map(label).join(', ')}.
                </p>
              )}
              {comparison && priorQuery.isError && (
                <p role="alert">
                  Comparison unavailable.{' '}
                  <button className={field} onClick={() => priorQuery.refetch()}>
                    Retry comparison
                  </button>
                </p>
              )}
              {comparison && priorQuery.isFetching && <p role="status">Loading comparison…</p>}
              {points.some((p) => p.value !== null) ? (
                <AnalyticsChart name={config.name} option={option} onPoint={onPoint} />
              ) : (
                <p className="my-6 text-sm">No measurable values for this selection.</p>
              )}
              {data.categories > (config.query.limit ?? 12) && (
                <p className="text-xs text-muted-foreground">
                  Showing {config.query.limit ?? 12} of {data.categories} categories.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={field} onClick={() => open()}>
                  View data and export
                </button>
                {config.query.x === 'department' && onDepartment && (
                  <select
                    className={field}
                    aria-label={'Filter by department from ' + config.name}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) onDepartment(e.target.value);
                    }}
                  >
                    <option value="">Focus a department</option>
                    {[...new Set(points.map((p) => p.label))]
                      .filter((d) => registry.departments.includes(d))
                      .map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                  </select>
                )}
              </div>
              {detail && (
                <DataDialog
                  data={detail}
                  scope={{
                    academicYear: data.scope.year ?? '',
                    department: data.scope.departments.join(', '),
                  }}
                  close={() => setDetail(null)}
                />
              )}
            </>
          );
        }}
      </State>
    </Panel>
  );
}
