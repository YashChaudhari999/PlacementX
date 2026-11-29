import { exportPlacementData } from './exportPlacementData';
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
    <section className="min-w-0 rounded-xl border border-border bg-card p-5 text-card-foreground">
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
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(data.rows.length / 50));
  const [exportError, setExportError] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  async function download(format: 'xlsx' | 'csv') {
    setExportError(false);
    try {
      const csvCell = (value: string | number) => {
        const text = String(value);
        return (
          '"' +
          (typeof value === 'string' && /^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(
            /"/g,
            '""'
          ) +
          '"'
        );
      };
      const file =
        format === 'xlsx'
          ? await exportPlacementData(data, scope)
          : [
              ['Report', data.title],
              ['Period', scope.academicYear],
              ['Department', scope.department || 'All departments'],
              ['Definition', data.note || ''],
              ['Generated', new Date().toISOString()],
              data.columns,
              ...data.rows,
            ]
              .map((row) => row.map(csvCell).join(','))
              .join('\r\n');
      const url = URL.createObjectURL(
        new Blob([file], {
          type:
            format === 'csv'
              ? 'text/csv;charset=utf-8'
              : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'placement-data.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError(true);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="records-title"
      className="m-auto max-h-[85vh] w-[min(90vw,60rem)] overflow-auto rounded-xl border border-border bg-background p-5 text-foreground backdrop:bg-black/40"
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
      <div className="mt-3 flex flex-wrap gap-3">
        <button className={action} onClick={() => download('xlsx')}>
          Export Excel
        </button>
        <button className={action} onClick={() => download('csv')}>
          Export CSV
        </button>
      </div>
      {exportError && <p role="alert">Export failed. Try again.</p>}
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
          {data.rows.slice(page * 50, (page + 1) * 50).map((r, i) => (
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
      {pageCount > 1 && (
        <div className="mt-3 flex items-center gap-3">
          <button className={field} disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span>
            Page {page + 1} of {pageCount}
          </span>
          <button
            className={field}
            disabled={page + 1 >= pageCount}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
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
