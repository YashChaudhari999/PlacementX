import { useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Panel, State, DataDialog } from './WorkspacePanel';
import { students, percent, action, field, usePanel } from './workspaceData';
import type { Detail, Register, Drive } from './workspaceData';
import { Progress, Salary, Outcomes } from './PlacementCharts';
import { ApplicationPanel } from './ApplicationOutcomes';
import { DrivePanels } from './DriveOperations';
export default function PlacementWorkspace({ analytics = false }: { analytics?: boolean }) {
  const [params, setParams] = useSearchParams();
  const [detail, setDetail] = useState<Detail | null>(null);
  const client = useQueryClient();
  const cache = client.getQueryCache();
  const refreshedAt = useSyncExternalStore(cache.subscribe, () => {
    const panels = cache
      .findAll({ queryKey: ['analytics', 'workspace'], type: 'active' })
      .filter((q) => q.queryKey[2] !== 'options');
    return panels.length ? Math.min(...panels.map((q) => q.state.dataUpdatedAt)) : 0;
  });
  const opts = useQuery({
    queryKey: ['analytics', 'workspace', 'options'],
    queryFn: async () =>
      (
        await api.get<{ active: string; years: string[]; departments: string[] }>(
          '/admin/analytics/workspace/options'
        )
      ).data,
  });
  const academicYear = params.get('year') || opts.data?.active || '';
  const department = params.get('department') || '';
  const scope = { academicYear, department };
  const tabs = ['Overview', 'Progression', 'Recruiters', 'Salary', 'Drives'];
  const tab = analytics && tabs.includes(params.get('tab') || '') ? params.get('tab')! : 'Overview';
  const reg = usePanel<Register>(
    'register',
    scope,
    !!academicYear && ['Overview', 'Salary'].includes(tab)
  );
  const ops = usePanel<Drive[]>(
    'operations',
    { academicYear, department: '' },
    !!academicYear && (!analytics || tab === 'Drives')
  );
  const change = (k: string, v: string) => {
    if (v) params.set(k, v);
    else params.delete(k);
    if (k !== 'tab') params.delete('drive');
    setParams(params);
  };
  return (
    <main className="mx-auto grid max-w-7xl gap-5 p-4 text-foreground md:p-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {analytics ? 'Placement Analytics' : 'Placement dashboard'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {academicYear} · {department || 'All departments'}
            {analytics ? ' · Current cohort' : ''}
          </p>
          {refreshedAt > 0 && (
            <p className="text-xs text-muted-foreground">
              Updated through{' '}
              {new Date(refreshedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <State query={opts} fresh={false}>
            {(o) => (
              <>
                <select
                  className={field}
                  aria-label="Academic year"
                  value={academicYear}
                  onChange={(e) => change('year', e.target.value)}
                >
                  {[...new Set(['All Years', ...o.years, academicYear])].map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
                <select
                  className={field}
                  aria-label="Student department"
                  value={department}
                  onChange={(e) => change('department', e.target.value)}
                >
                  <option value="">All departments</option>
                  {o.departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </>
            )}
          </State>
          <button
            className={field}
            onClick={() => client.invalidateQueries({ queryKey: ['analytics', 'workspace'] })}
          >
            Refresh
          </button>
        </div>
      </header>
      {analytics && (
        <nav className="flex flex-wrap gap-2 border-b pb-3" aria-label="Analytics views">
          {tabs.map((t) => (
            <button
              aria-current={tab === t ? 'page' : undefined}
              key={t}
              className={field + (tab === t ? ' font-bold ring-1 ring-primary' : '')}
              onClick={() => change('tab', t)}
            >
              {t}
            </button>
          ))}
        </nav>
      )}
      {academicYear && (
        <>
          {!analytics && (
            <section
              aria-label="Cohort summary"
              className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3"
            >
              <State query={reg} fresh={false}>
                {(data) => {
                  const placed = data.rows.filter((r) => r.status === 'Placed');
                  const seeking = data.rows.filter((r) => r.status === 'Seeking');
                  return (
                    <>
                      <Metric
                        title="Total-batch placement rate"
                        value={percent(placed.length, data.rows.length)}
                        note={
                          placed.length + ' / ' + data.rows.length + ' students. ' + data.definition
                        }
                        onClick={() =>
                          setDetail(students('Placed students', placed, data.definition))
                        }
                      />
                      <Metric
                        title="Still seeking placement"
                        value={String(seeking.length)}
                        note="Unique register students explicitly recorded as unplaced."
                        onClick={() =>
                          setDetail(students('Seeking placement', seeking, data.definition))
                        }
                      />
                    </>
                  );
                }}
              </State>
              <State query={ops} fresh={false}>
                {(drives) => (
                  <Link
                    className="text-sm"
                    title="Season-wide drives with an open registration window and available capacity"
                    to={
                      '/admin/placement-events?' +
                      new URLSearchParams({ year: academicYear, department, window: 'open' })
                    }
                  >
                    Accepting applications
                    <strong className="block text-3xl">
                      {drives.filter((d) => d.open).length}
                    </strong>
                  </Link>
                )}
              </State>
            </section>
          )}
          {tab === 'Overview' && <Progress scope={scope} show={setDetail} />}
          {!analytics && (
            <State query={ops}>
              {(drives) => <DrivePanels scope={scope} now={ops.dataUpdatedAt} drives={drives} />}
            </State>
          )}
          {analytics && tab === 'Overview' && (
            <State query={reg}>
              {(data) => (
                <>
                  <Outcomes data={data} show={setDetail} />
                  <Panel title="Follow-up">
                    <button
                      className={action}
                      onClick={() =>
                        setDetail(
                          students(
                            'Students seeking placement',
                            data.rows.filter((r) => r.status === 'Seeking'),
                            data.definition
                          )
                        )
                      }
                    >
                      {data.rows.filter((r) => r.status === 'Seeking').length} students recorded as
                      seeking placement
                    </button>
                    <br />
                    <button
                      className={action}
                      onClick={() =>
                        setDetail(
                          students(
                            'Status needs review',
                            data.rows.filter((r) => r.status === 'Unknown'),
                            data.definition
                          )
                        )
                      }
                    >
                      {data.rows.filter((r) => r.status === 'Unknown').length} register entries need
                      a placement status review
                    </button>
                  </Panel>
                </>
              )}
            </State>
          )}
          {tab === 'Salary' && (
            <State query={reg}>{(data) => <Salary data={data} show={setDetail} />}</State>
          )}
          {['Progression', 'Recruiters'].includes(tab) && (
            <ApplicationPanel scope={scope} tab={tab} show={setDetail} />
          )}
          {tab === 'Drives' && (
            <State query={ops}>
              {(drives) => (
                <DrivePanels scope={scope} now={ops.dataUpdatedAt} drives={drives} performance />
              )}
            </State>
          )}
        </>
      )}
      {detail && <DataDialog scope={scope} data={detail} close={() => setDetail(null)} />}
    </main>
  );
}
function Metric({
  title,
  value,
  note,
  onClick,
}: {
  title: string;
  value: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <div>
      <button className="text-left text-sm" onClick={onClick}>
        {title}
        <strong className="block text-3xl">{value}</strong>
      </button>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Definition</summary>
        {note}
      </details>
    </div>
  );
}
