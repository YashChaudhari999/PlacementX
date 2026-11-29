import { useSearchParams } from 'react-router-dom';
import { Panel, State, DriveLink } from './WorkspacePanel';
import { usePanel, percent, action, field } from './workspaceData';
import type { Scope, Show, Application, Detail } from './workspaceData';
function appData(title: string, rows: Application[]): Detail {
  return {
    title,
    columns: ['Application', 'Student', 'Drive', 'Company', 'Current status', 'Recorded offer'],
    rows: rows.map((r) => [r.id, r.name, r.title, r.company, r.status, r.offered ? 'Yes' : 'No']),
  };
}
export function ApplicationPanel({ scope, tab, show }: { scope: Scope; tab: string; show: Show }) {
  const q = usePanel<Application[]>('applications', scope);
  const [params, setParams] = useSearchParams();
  return (
    <Panel title={tab === 'Recruiters' ? 'Recruiter outcomes' : 'Application progression'}>
      <State query={q}>
        {(apps) => {
          if (!apps.length) return <p>No live applications for this cohort.</p>;
          if (tab === 'Recruiters') {
            const companies = [...new Set(apps.map((a) => a.companyId))]
              .map((id) => {
                const records = apps.filter((a) => a.companyId === id);
                const offers = records.filter((a) => a.offered);
                return {
                  id,
                  records,
                  offers,
                  unique: new Set(offers.map((a) => a.studentId)).size,
                };
              })
              .sort((a, b) => b.unique - a.unique);
            return (
              <>
                <p className="mb-4 text-sm">
                  Unique students with a recorded offer by company. Conversion uses applications
                  with offers divided by all applications.
                </p>
                {companies.map((c) => (
                  <details className="border-b py-3" key={c.id}>
                    <summary className="cursor-pointer">
                      {c.records[0]!.company} · {c.unique} students offered{' '}
                      <span
                        className="mt-1 block h-2 rounded bg-primary"
                        style={{
                          width: (100 * c.unique) / Math.max(1, companies[0]!.unique) + '%',
                        }}
                      />
                    </summary>
                    <p>
                      {c.records.length} applications · {c.offers.length} offers ·{' '}
                      {percent(c.offers.length, c.records.length)} conversion
                    </p>
                    {[...new Map(c.records.map((r) => [r.driveId, r])).values()].map((r) => (
                      <DriveLink key={r.driveId} id={r.driveId} title={r.title} />
                    ))}
                    <button
                      className={action}
                      onClick={() => show(appData(c.records[0]!.company, c.records))}
                    >
                      View data
                    </button>
                  </details>
                ))}
              </>
            );
          }
          const drives = [...new Map(apps.map((a) => [a.driveId, a])).values()];
          const id = drives.some((d) => d.driveId === params.get('drive'))
            ? params.get('drive')
            : drives[0]!.driveId;
          const rows = apps.filter((a) => a.driveId === id);
          const rounds = [
            ...new Map(rows.flatMap((a) => a.rounds.map((r) => [r.id, r] as const))).values(),
          ].sort((a, b) => a.roundNumber - b.roundNumber);
          const complete =
            rounds.length > 0 &&
            rows.every((a) =>
              rounds.every(
                (r, i) =>
                  !a.rounds.some((x) => x.id === r.id) ||
                  rounds.slice(0, i).every((prev) => a.rounds.some((x) => x.id === prev.id))
              )
            ) &&
            rows.every((a) => !a.offered || a.rounds.length === rounds.length);
          const stages = complete
            ? [
                { title: 'Applied', records: rows },
                ...rounds.map((r) => ({
                  title: r.title,
                  records: rows.filter((a) => a.rounds.some((x) => x.id === r.id)),
                })),
                { title: 'Recorded offer', records: rows.filter((a) => a.offered) },
              ]
            : [...new Set(rows.map((r) => r.status))].map((s) => ({
                title: s,
                records: rows.filter((r) => r.status === s),
              }));
          const drops = stages.slice(1).map((s, i) => stages[i]!.records.length - s.records.length);
          const largest = Math.max(0, ...drops);
          return (
            <>
              <select
                className={field}
                aria-label="Drive"
                value={id || ''}
                onChange={(e) => {
                  params.set('drive', e.target.value);
                  setParams(params);
                }}
              >
                {drives.map((d) => (
                  <option key={d.driveId} value={d.driveId}>
                    {d.company} · {d.title}
                  </option>
                ))}
              </select>
              <p className="my-3 text-sm">
                {complete
                  ? 'Applications with recorded round results, including later rejections.'
                  : 'Current-status distribution. The recorded history cannot establish a complete sequence of stages.'}
              </p>
              {stages.map((s, i) => (
                <button
                  key={i}
                  className="block w-full py-2 text-left"
                  onClick={() => show(appData(s.title, s.records))}
                >
                  {s.title} · {s.records.length}
                  {complete && i > 0
                    ? ' · ' +
                      percent(s.records.length, stages[i - 1]!.records.length) +
                      ' of previous'
                    : ''}
                  <span
                    className="block h-3 rounded bg-primary"
                    style={{ width: (100 * s.records.length) / rows.length + '%' }}
                  />
                </button>
              ))}
              {complete && largest > 0 && (
                <p>
                  Largest recorded drop · {stages[drops.indexOf(largest) + 1]!.title} ({largest}{' '}
                  applications)
                </p>
              )}
              <button className={action} onClick={() => show(appData('Drive applications', rows))}>
                View data
              </button>
            </>
          );
        }}
      </State>
    </Panel>
  );
}
