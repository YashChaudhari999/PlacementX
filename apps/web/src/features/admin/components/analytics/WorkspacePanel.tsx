import { exportPlacementData } from './exportPlacementData';
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { action, field } from './workspaceData';
import type { Detail, Scope } from './workspaceData';
export function State<T>({
  query,
  children,
  fresh = true,
}: {
  query: UseQueryResult<T>;
  fresh?: boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.data === undefined)
    return query.isError ? (
      <p role="alert">
        Couldn’t load this panel.{' '}
        <button className={action} onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    ) : (
      <div aria-label="Loading" className="h-20 rounded bg-muted motion-safe:animate-pulse" />
    );
  return (
    <>
      {fresh && (
        <small className="col-span-full mb-2 block text-muted-foreground" role="status">
          {query.isFetching
            ? 'Refreshing...'
            : 'Updated ' +
              new Date(query.dataUpdatedAt).toLocaleTimeString('en-IN', {
                timeZone: 'Asia/Kolkata',
              }) +
              ' IST'}
        </small>
      )}
      {query.isError && (
        <p role="status">
          Showing earlier data.{' '}
          <button className={action} onClick={() => query.refetch()}>
            Retry refresh
          </button>
        </p>
      )}
      {children(query.data)}
    </>
  );
}
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border bg-card p-5 text-card-foreground">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
export function DataDialog({
  data,
  scope,
  close,
}: {
  data: Detail;
  scope: Scope;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  async function download() {
    const url = URL.createObjectURL(new Blob([await exportPlacementData(data, scope)]));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'placement-data.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="records-title"
      className="m-auto max-h-[85vh] w-[min(90vw,60rem)] overflow-auto rounded-xl border bg-background p-5 text-foreground backdrop:bg-black/40"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="records-title" className="text-xl font-semibold">
          {data.title}
        </h2>
        <button className={field} onClick={close}>
          Close
        </button>
      </div>
      <p className="my-3 text-sm">
        {scope.academicYear} · {scope.department || 'All departments'} · {data.rows.length} rows
      </p>
      <p>{data.note}</p>
      <button className={action} onClick={download}>
        Export Excel
      </button>
      <table className="mt-4 w-full text-left text-sm">
        <thead>
          <tr>
            {data.columns.map((c) => (
              <th className="p-2" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r, i) => (
            <tr className="border-t" key={i}>
              {r.map((v, j) => (
                <td className="p-2" key={j}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </dialog>
  );
}
export function DriveLink({ id, title }: { id: string; title: string }) {
  const [params] = useSearchParams();
  return (
    <Link
      className={'mr-3 ' + action}
      to={'/admin/placement-events/' + id + '?' + params.toString()}
    >
      {title}
    </Link>
  );
}
