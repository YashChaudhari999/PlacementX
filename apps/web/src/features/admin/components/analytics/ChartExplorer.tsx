import { useState } from 'react';
import { AnalysisResult, presetChart } from './AnalysisResult';
import type { ChartConfig, ChartType, Dataset, Preferences, Registry, Scope } from './explorerData';
import { label } from './explorerData';
import { Panel } from './WorkspacePanel';
import { field } from './workspaceData';

const temporal = new Set(['year', 'month', 'week', 'day']);
const formats: Record<ChartType, string> = {
  bar: 'Bar',
  line: 'Line',
  area: 'Area',
  donut: 'Donut',
  heatmap: 'Heatmap',
  sankey: 'Sankey',
  treemap: 'Treemap',
  sunburst: 'Sunburst',
  lollipop: 'Lollipop',
  mekko: '100% stacked',
};
function allowed(config: ChartConfig): ChartType[] {
  const { x, group, metric } = config.query;
  const additive = ['records', 'placed', 'offers', 'accepted'].includes(metric);
  const types: ChartType[] = ['bar', 'lollipop'];
  if (temporal.has(x)) types.push('line', 'area');
  if (group) types.push('heatmap');
  if (additive && !group) types.push('donut');
  if (additive && group) types.push('sankey', 'treemap', 'sunburst', 'mekko');
  return types;
}
const fresh = (scope: Scope): ChartConfig => ({
  ...presetChart('Untitled chart', 'register', 'department', 'placed'),
  id: crypto.randomUUID(),
  query: { ...presetChart('', 'register', 'department', 'placed').query, scope },
});
export default function ChartExplorer({
  registry,
  scope,
  preferences,
  save,
  busy,
  onDepartment,
  restoreScope,
}: {
  registry: Registry;
  scope: Scope;
  preferences?: Preferences;
  save: (p: Preferences) => void;
  busy: boolean;
  onDepartment: (d: string) => void;
  restoreScope: (scope: Scope) => void;
}) {
  const [draft, setDraft] = useState(() => fresh(scope));
  const active = preferences?.charts.find((c) => c.id === draft.id);
  const dataset = registry.datasets[draft.query.dataset];
  const dimensions =
    draft.query.metric === 'placementRate'
      ? dataset.dimensions.filter((d) => d !== 'outcome')
      : dataset.dimensions;
  const select = (
    name: string,
    value: string,
    options: string[],
    onChange: (s: string) => void,
    display = label
  ) => (
    <label className="grid gap-1 text-xs">
      {name}
      <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option value={o} key={o}>
            {display(o)}
          </option>
        ))}
      </select>
    </label>
  );
  function update(config: ChartConfig) {
    if (!allowed(config).includes(config.type)) config = { ...config, type: 'bar' };
    if (config.query.group || temporal.has(config.query.x))
      config = { ...config, compare: undefined };
    setDraft(config);
  }
  function write(config: ChartConfig, remove = false) {
    if (!preferences) return;
    const exists = preferences.charts.some((c) => c.id === config.id);
    const charts = remove
      ? preferences.charts.filter((c) => c.id !== config.id)
      : exists
        ? preferences.charts.map((c) => (c.id === config.id ? config : c))
        : [...preferences.charts, config];
    save({ ...preferences, charts });
  }
  function move(offset: number) {
    if (!preferences || !active) return;
    const charts = [...preferences.charts];
    const index = charts.findIndex((chart) => chart.id === active.id);
    if (index + offset < 0 || index + offset >= charts.length) return;
    charts.splice(index, 1);
    charts.splice(index + offset, 0, active);
    save({ ...preferences, charts });
  }
  const duplicate = () =>
    setDraft({
      ...draft,
      name: (draft.name + ' copy').slice(0, 100),
      id: crypto.randomUUID(),
      pinned: false,
    });
  return (
    <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <Panel title="Chart builder">
        <div className="grid gap-3">
          {select(
            'Saved charts',
            active?.id ?? '',
            ['', ...(preferences?.charts.map((c) => c.id) ?? [])],
            (id) => {
              setDraft(preferences?.charts.find((c) => c.id === id) ?? fresh(scope));
            },
            (id) => preferences?.charts.find((c) => c.id === id)?.name ?? 'New chart'
          )}
          <label className="grid gap-1 text-xs">
            Chart name
            <input
              className={field}
              maxLength={100}
              value={draft.name}
              onChange={(e) => update({ ...draft, name: e.target.value })}
            />
          </label>
          {select(
            'Dataset',
            draft.query.dataset,
            Object.keys(registry.datasets),
            (value) => {
              const key = value as Dataset,
                next = registry.datasets[key];
              update({
                ...draft,
                query: {
                  ...draft.query,
                  dataset: key,
                  x: next.dimensions[0]!,
                  group: undefined,
                  metric: 'records',
                  aggregation: 'count',
                },
              });
            },
            (k) => registry.datasets[k as Dataset].label
          )}
          {select(
            'Metric',
            draft.query.metric,
            dataset.metrics,
            (metric) => {
              update({
                ...draft,
                query: {
                  ...draft.query,
                  metric,
                  aggregation: registry.metrics[metric]!.functions[0]!,
                  x:
                    metric === 'placementRate' && draft.query.x === 'outcome'
                      ? 'department'
                      : draft.query.x,
                  group:
                    metric === 'placementRate' && draft.query.group === 'outcome'
                      ? undefined
                      : draft.query.group,
                },
              });
            },
            (k) => registry.metrics[k]!.label
          )}
          {select('Dimension', draft.query.x, dimensions, (x) =>
            update({
              ...draft,
              query: {
                ...draft.query,
                x,
                order: temporal.has(x) ? 'label' : 'desc',
                group: draft.query.group === x ? undefined : draft.query.group,
              },
            })
          )}
          {select(
            'Group or color by',
            draft.query.group ?? '',
            ['', ...dimensions.filter((d) => d !== draft.query.x)],
            (group) => update({ ...draft, query: { ...draft.query, group: group || undefined } }),
            (v) => (v ? label(v) : 'None')
          )}
          {select(
            'Aggregation',
            draft.query.aggregation,
            registry.metrics[draft.query.metric]!.functions,
            (aggregation) => update({ ...draft, query: { ...draft.query, aggregation } })
          )}
          {select(
            'Chart type',
            draft.type,
            allowed(draft),
            (type) => update({ ...draft, type: type as ChartType }),
            (k) => formats[k as ChartType]
          )}
          {!draft.query.group &&
            !temporal.has(draft.query.x) &&
            select(
              'Compare academic year',
              draft.compare ?? '',
              ['', ...registry.years.filter((y) => y !== scope.year)],
              (v) => update({ ...draft, compare: v || undefined }),
              (v) => v || 'None'
            )}
          {select(
            'Sort order',
            draft.query.order ?? 'desc',
            ['desc', 'asc', 'label'],
            (order) =>
              update({
                ...draft,
                query: { ...draft.query, order: order as ChartConfig['query']['order'] },
              }),
            (o) => ({ desc: 'Largest first', asc: 'Smallest first', label: 'Dimension order' })[o]!
          )}
          {select(
            'Top categories',
            String(draft.query.limit ?? 12),
            [
              ...new Set([
                '5',
                '10',
                '12',
                '15',
                '20',
                '30',
                '50',
                String(draft.query.limit ?? 12),
              ]),
            ],
            (v) => update({ ...draft, query: { ...draft.query, limit: Number(v) } }),
            (v) => v
          )}
          <div className="flex flex-wrap gap-3">
            {(['horizontal', 'legend', 'labels', 'pinned'] as const).map((key) => (
              <label key={key} className="text-xs">
                <input
                  className="mr-1"
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => update({ ...draft, [key]: e.target.checked })}
                />
                {key === 'pinned' ? 'Pin to overview' : label(key)}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={field}
              disabled={
                !preferences ||
                busy ||
                !draft.name.trim() ||
                (!active && preferences.charts.length >= 20)
              }
              onClick={() => write({ ...draft, query: { ...draft.query, scope } })}
            >
              Save chart
            </button>
            <button className={field} onClick={duplicate}>
              Duplicate
            </button>
            <button className={field} onClick={() => setDraft(fresh(scope))}>
              Reset
            </button>
            {active && (
              <>
                <button className={field} onClick={() => restoreScope(active.query.scope)}>
                  Restore saved filters
                </button>
                <button className={field} disabled={busy} onClick={() => move(-1)}>
                  Move up
                </button>
                <button className={field} disabled={busy} onClick={() => move(1)}>
                  Move down
                </button>
              </>
            )}
            {active && (
              <button
                className={field}
                disabled={busy}
                onClick={() => {
                  write(active, true);
                  setDraft(fresh(scope));
                }}
              >
                Delete
              </button>
            )}
          </div>
        </div>
      </Panel>
      <AnalysisResult
        config={{ ...draft, query: { ...draft.query, scope } }}
        registry={registry}
        onDepartment={onDepartment}
      />
    </div>
  );
}
