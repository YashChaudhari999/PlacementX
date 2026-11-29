import { Link, useSearchParams } from 'react-router-dom';
import { Panel, State, DriveLink } from './WorkspacePanel';
import { usePanel, dateTime, action, field } from './workspaceData';
import type { Scope, Drive } from './workspaceData';
function PendingProfiles({ scope }: { scope: Scope }) {
  const query = usePanel<
    { id: string; firstName: string | null; lastName: string | null; branch: string | null }[]
  >('profiles', scope);
  return (
    <State query={query} fresh={false}>
      {(profiles) =>
        profiles.length > 0 ? (
          <details className="mt-3 border-t pt-3">
            <summary>{profiles.length} profiles awaiting verification</summary>
            <p className="text-xs">Seasonal profiles are matched to the register by student ID.</p>
            <ul>
              {profiles.map((p) => (
                <li key={p.id}>
                  <Link
                    className={action}
                    to={
                      '/admin/students/verifications?' +
                      new URLSearchParams({
                        profile: p.id,
                        year: scope.academicYear,
                        department: scope.department,
                      })
                    }
                  >
                    {[p.firstName, p.lastName].filter(Boolean).join(' ') || 'Student profile'} ·{' '}
                    {p.branch || 'Unknown department'}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ) : null
      }
    </State>
  );
}
export function DrivePanels({
  drives,
  now,
  scope,
  performance = false,
}: {
  drives: Drive[];
  now: number;
  scope: Scope;
  performance?: boolean;
}) {
  const [params, setParams] = useSearchParams();

  const soon = (date: string | null) =>
    !!date && Date.parse(date) >= now && Date.parse(date) <= now + 7 * 86400000;
  // Round dates are stored as calendar dates with a separate local clock and zone.
  // Compare wall-clock strings in that zone so an afternoon round survives midnight.
  const events = drives
    .filter((d) => !['CANCELLED', 'REJECTED', 'SUSPENDED'].includes(d.status))
    .flatMap((d) => {
      const entries: { date: string; title: string; display: string; d: Drive }[] = [];
      if (d.deadline && d.open && soon(d.deadline))
        entries.push({
          date: d.deadline,
          title: 'Application deadline',
          display: dateTime(d.deadline) + ' IST',
          d,
        });
      for (const r of d.rounds) {
        if (!r.date) continue;
        let clock: Intl.DateTimeFormat;
        try {
          clock = new Intl.DateTimeFormat('sv-SE', {
            timeZone: r.timezone || 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          });
        } catch {
          continue;
        }
        const day = r.date.slice(0, 10);
        const timed = r.time && /^([01]\d|2[0-3]):[0-5]\d/.test(r.time);
        const when = timed ? day + ' ' + r.time!.slice(0, 5) : day;
        const start = clock.format(now),
          end = clock.format(now + 7 * 86400000);
        if (when < (timed ? start : start.slice(0, 10)) || when > (timed ? end : end.slice(0, 10)))
          continue;
        entries.push({
          date: day + 'T' + (timed ? r.time!.slice(0, 5) : '00:00'),
          title: r.title,
          display: day + ' ' + (r.time ? r.time + ' ' + r.timezone : '(time not recorded)'),
          d,
        });
      }
      return entries;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const attention = [
    ...drives
      .filter((d) => d.open && soon(d.deadline))
      .sort((a, b) => Date.parse(a.deadline!) - Date.parse(b.deadline!))
      .map((d) => ({
        d,
        reason:
          (d.applications === 0 ? 'No applications yet. ' : '') +
          'Applications close ' +
          dateTime(d.deadline!) +
          ' IST',
      })),
    ...drives
      .filter((d) => ['SUBMITTED', 'ADMIN_REVIEW'].includes(d.status))
      .map((d) => ({
        d,
        reason:
          'HR submission awaiting review' +
          (d.submittedAt ? ' since ' + dateTime(d.submittedAt) + ' IST' : ''),
      })),
  ];
  const item = (a: (typeof attention)[number]) => (
    <li className="border-t py-3" key={a.d.id}>
      <DriveLink id={a.d.id} title={a.d.company + ' · ' + a.d.title} />
      <p className="text-sm">{a.reason}</p>
    </li>
  );
  if (performance) {
    const filter = params.get('window') || 'All';
    return (
      <Panel title="Drive performance">
        <label>
          Application window{' '}
          <select
            className={field}
            value={filter}
            onChange={(e) => {
              params.set('window', e.target.value);
              setParams(params);
            }}
          >
            {['All', 'Open', 'Upcoming', 'Closed'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {drives
          .filter((d) => filter === 'All' || d.window === filter)
          .map((d) => (
            <div key={d.id} className="border-b py-3">
              <DriveLink id={d.id} title={d.company + ' · ' + d.title} />
              {d.applications} applications · {d.status}
            </div>
          ))}
      </Panel>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Needs attention">
        <p className="text-xs text-muted-foreground">
          Institution-wide drive queue · selected season
        </p>
        {attention.length ? (
          <ul className="mt-2 border-l-2 border-amber-500 pl-3">
            {attention.slice(0, 4).map(item)}
            {attention.length > 4 && (
              <li>
                <details>
                  <summary>View all ({attention.length})</summary>
                  <ul>{attention.slice(4).map(item)}</ul>
                </details>
              </li>
            )}
          </ul>
        ) : (
          <p>No pending submissions or open deadlines in the next week.</p>
        )}
        <PendingProfiles scope={scope} />
      </Panel>
      <Panel title="Next 7 days">
        <p className="text-xs text-muted-foreground">
          Institution-wide schedule · India Standard Time
        </p>
        {events.length ? (
          events.map((e, i) => (
            <div className="border-b py-3" key={i}>
              <DriveLink id={e.d.id} title={e.d.company + ' · ' + e.d.title} />
              <p>
                {e.title} · {e.display}
              </p>
            </div>
          ))
        ) : (
          <p className="mt-3">No scheduled deadlines or rounds this week.</p>
        )}
      </Panel>
    </div>
  );
}
