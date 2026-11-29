import { useState } from 'react';
import type { Registry, Scope, Preferences } from './explorerData';
import { label, scopeText } from './explorerData';
import { field } from './workspaceData';

export function AnalyticsFilters({
  registry,
  scope,
  apply,
  preferences,
  save,
  busy,
}: {
  registry: Registry;
  scope: Scope;
  apply: (s: Scope) => void;
  preferences?: Preferences;
  save: (p: Preferences) => void;
  busy: boolean;
}) {
  const [draft, setDraft] = useState(scope);
  const [search, setSearch] = useState('');
  const [preset, setPreset] = useState('');
  const invalid =
    (draft.from && draft.to && draft.from > draft.to) ||
    (draft.minCgpa !== undefined && draft.maxCgpa !== undefined && draft.minCgpa > draft.maxCgpa) ||
    (draft.minPay !== undefined && draft.maxPay !== undefined && draft.minPay > draft.maxPay);
  const select = (
    key: 'company' | 'industry' | 'role' | 'location' | 'workMode' | 'status' | 'batch',
    values: { value: string; label: string }[]
  ) => (
    <label className="grid gap-1 text-xs" key={key}>
      {label(key)}
      <select
        className={field}
        value={draft[key] ?? ''}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value || undefined })}
      >
        <option value="">All</option>
        {values.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>
    </label>
  );
  const list = (values: string[]) => values.map((value) => ({ value, label: value }));
  const applyDraft = (value: Scope) => {
    setDraft(value);
    apply(value);
  };
  return (
    <details className="sticky top-0 z-10 rounded-lg border border-border bg-card p-3 shadow-sm" open>
      <summary className="cursor-pointer text-sm font-semibold">Cohort filters</summary>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) apply(draft);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-xs">
            Academic year
            <select
              className={field}
              value={draft.year ?? registry.active}
              onChange={(e) => setDraft({ ...draft, year: e.target.value })}
            >
              {['All Years', ...registry.years.filter((y) => y !== 'All Years')].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <details className="min-w-0 text-xs">
            <summary className={'cursor-pointer ' + field}>
              Departments{draft.departments.length ? ' (' + draft.departments.length + ')' : ''}
            </summary>
            <div className="mt-2 grid gap-1">
              <input
                className={field}
                placeholder="Find a department"
                aria-label="Find a department"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="max-h-32 overflow-auto">
                {registry.departments
                  .filter((d) => d.toLowerCase().includes(search.toLowerCase()))
                  .map((d) => (
                    <label key={d} className="flex gap-2 py-1">
                      <input
                        type="checkbox"
                        checked={draft.departments.includes(d)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            departments: e.target.checked
                              ? [...draft.departments, d]
                              : draft.departments.filter((v) => v !== d),
                          })
                        }
                      />
                      {d}
                    </label>
                  ))}
              </div>
            </div>
          </details>
          {(['from', 'to'] as const).map((key) => (
            <label className="grid gap-1 text-xs" key={key}>
              {label(key)}
              <input
                className={field}
                type="date"
                value={draft[key] ?? ''}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value || undefined })}
              />
            </label>
          ))}
        </div>
        <details>
          <summary className="cursor-pointer text-sm">More filters and presets</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {select('company', registry.companies)}
            {select('industry', list(registry.industries))}
            {select('role', list(registry.roles))}
            {select('location', list(registry.locations))}
            {select('workMode', list(registry.workModes))}
            {select('status', list(registry.statuses))}
            {select('batch', list(registry.batches))}
            <label className="grid gap-1 text-xs">
              Placement outcome
              <select
                className={field}
                value={draft.outcome ?? ''}
                onChange={(e) => setDraft({ ...draft, outcome: e.target.value || undefined })}
              >
                <option value="">All</option>
                {['Placed', 'Seeking', 'Unknown'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {(['minCgpa', 'maxCgpa', 'minPay', 'maxPay'] as const).map((key) => (
              <label className="grid gap-1 text-xs" key={key}>
                {label(key)}
                <input
                  className={field}
                  type="number"
                  min={0}
                  max={key.endsWith('Cgpa') ? 10 : undefined}
                  step="0.01"
                  value={draft[key] ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [key]: e.target.valueAsNumber || (e.target.value === '0' ? 0 : undefined),
                    })
                  }
                />
              </label>
            ))}
          </div>
          {preferences && (
            <div className="mt-3 flex flex-wrap gap-2">
              <select
                className={field}
                aria-label="Load filter preset"
                value=""
                onChange={(e) => {
                  const p = preferences.presets.find((p) => p.name === e.target.value);
                  if (p) applyDraft(p.scope);
                }}
              >
                <option value="">Load filter preset</option>
                {preferences.presets.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
              <input
                className={field}
                aria-label="New preset name"
                value={preset}
                maxLength={80}
                onChange={(e) => setPreset(e.target.value)}
                placeholder="Preset name"
              />
              <button
                type="button"
                className={field}
                disabled={!preset.trim() || busy || !!invalid}
                onClick={() => {
                  save({
                    ...preferences,
                    presets: [
                      ...preferences.presets.filter((p) => p.name !== preset.trim()),
                      { name: preset.trim(), scope: draft },
                    ].slice(-12),
                  });
                  setPreset('');
                }}
              >
                Save preset
              </button>
            </div>
          )}
        </details>
        <div className="flex flex-wrap items-center gap-2">
          <button className={field + ' border-primary text-primary'} disabled={!!invalid}>
            Apply filters
          </button>
          <button
            type="button"
            className={field}
            onClick={() => applyDraft({ year: registry.active, departments: [] })}
          >
            Reset filters
          </button>
          {invalid && <span role="alert">Check the start and end of the selected ranges.</span>}
          <span className="text-xs text-muted-foreground">{scopeText(scope)}</span>
        </div>
      </form>
    </details>
  );
}
