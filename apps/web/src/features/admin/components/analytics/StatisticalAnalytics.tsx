import { useState } from 'react';
import { AnalyticsChart, chartOption } from './AnalyticsChart';
import { Panel, State, DataDialog } from './WorkspacePanel';
import { label, useStatistics } from './explorerData';
import { renderNumber } from './AnalysisResult';
import type { Scope } from './explorerData';
import type { Detail } from './workspaceData';
import { field } from './workspaceData';

export default function StatisticalAnalytics({ scope }: { scope: Scope }) {
  const [bins, setBins] = useState(10);
  const [method, setMethod] = useState('pearson');
  const [shapeMetric, setShapeMetric] = useState<'pay' | 'cgpa'>('pay');
  const [detail, setDetail] = useState<Detail | null>(null);
  const query = useStatistics(scope, bins, method);
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          Histogram bins{' '}
          <select className={field} value={bins} onChange={(e) => setBins(+e.target.value)}>
            {[5, 10, 15, 20, 30].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Correlation method{' '}
          <select className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="pearson">Pearson</option>
            <option value="spearman">Spearman</option>
          </select>
        </label>
      </div>
      <State query={query}>
        {(data) => {
          const box = data.boxPlots.filter((b) => b.quartiles);
          const shape = shapeMetric === 'pay' ? data.payShape : data.cgpaShape;
          return (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                {(['cgpa', 'pay'] as const).map((key) => (
                  <Panel
                    title={key === 'cgpa' ? 'CGPA distribution' : 'Annual fixed pay distribution'}
                    key={key}
                  >
                    <p className="text-sm text-muted-foreground">
                      {data[key].reduce((n, b) => n + b.count, 0)} valid records of {data.sample}{' '}
                      register students.
                    </p>
                    {data[key].length ? (
                      <AnalyticsChart
                        name={label(key) + ' histogram'}
                        option={chartOption(
                          data[key].map((b, i) => ({
                            label: renderNumber(b.min) + ' to ' + renderNumber(b.max),
                            group: '',
                            value: b.count,
                            sample: i,
                          })),
                          'bar'
                        )}
                      />
                    ) : (
                      <p className="py-5">No values in this cohort.</p>
                    )}
                    <button
                      className={field}
                      onClick={() =>
                        setDetail({
                          title: label(key) + ' distribution',
                          columns: ['Lower boundary', 'Upper boundary', 'Records'],
                          rows: data[key].map((b) => [b.min, b.max, b.count]),
                        })
                      }
                    >
                      View bins
                    </button>
                  </Panel>
                ))}
                <Panel title="Fixed pay by department">
                  <p className="text-sm text-muted-foreground">
                    Quartiles and Tukey whiskers. Departments need at least five fixed-pay
                    observations.
                  </p>
                  {box.length ? (
                    <AnalyticsChart
                      name="Fixed pay by department"
                      option={{
                        xAxis: { type: 'category', data: box.map((b) => b.department) },
                        yAxis: { type: 'value' },
                        tooltip: { trigger: 'item' },
                        series: [{ type: 'boxplot', data: box.map((b) => b.quartiles) }],
                      }}
                    />
                  ) : (
                    <p className="py-5">Insufficient pay records.</p>
                  )}
                  <button
                    className={field}
                    onClick={() =>
                      setDetail({
                        title: 'Fixed pay by department',
                        columns: [
                          'Department',
                          'Sample',
                          'Lower whisker',
                          'Q1',
                          'Median',
                          'Q3',
                          'Upper whisker',
                          'Outliers',
                        ],
                        rows: data.boxPlots.map((b) => [
                          b.department,
                          b.sample,
                          ...(b.quartiles ?? Array<string>(5).fill('—')),
                          b.quartiles ? b.outliers : '—',
                        ]),
                      })
                    }
                  >
                    View quartiles
                  </button>
                </Panel>
                <Panel title="CGPA and annual fixed pay">
                  <p className="text-sm">
                    {method === 'pearson' ? 'Pearson' : 'Spearman'} coefficient{' '}
                    {renderNumber(data.coefficient)} · {data.paired} paired records
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Five or more paired observations and variation in both measures are required.
                    Correlation does not establish causation. Bins with fewer than five students are
                    suppressed.
                  </p>
                  {data.cells.length ? (
                    <AnalyticsChart
                      name="CGPA and fixed pay, grouped into cells"
                      option={{
                        xAxis: { type: 'value', name: 'CGPA', min: 0, max: 10 },
                        yAxis: { type: 'value', name: 'Fixed pay (₹ LPA)' },
                        tooltip: { trigger: 'item' },
                        series: [
                          {
                            type: 'scatter',
                            symbolSize: (v: number[]) => Math.min(32, 5 + 4 * Math.sqrt(v[2] ?? 0)),
                            data: data.cells.map((c) => [c.cgpa, c.pay, c.count]),
                          },
                        ],
                      }}
                    />
                  ) : (
                    <p className="py-5">No cells meet the privacy threshold.</p>
                  )}
                  <button
                    className={field}
                    onClick={() =>
                      setDetail({
                        title: 'CGPA and annual fixed pay',
                        columns: ['CGPA band start', 'Fixed pay band start', 'Students'],
                        rows: data.cells.map((c) => [c.cgpa, c.pay, c.count]),
                        note:
                          method +
                          ' coefficient ' +
                          renderNumber(data.coefficient) +
                          ' / ' +
                          data.paired +
                          ' paired records / ' +
                          data.suppressed +
                          ' suppressed cells.',
                      })
                    }
                  >
                    View grouped points
                  </button>
                </Panel>
                <div className="xl:col-span-2">
                  <label className="text-sm">
                    Distribution diagnostics{' '}
                    <select
                      className={field}
                      value={shapeMetric}
                      onChange={(e) => setShapeMetric(e.target.value as typeof shapeMetric)}
                    >
                      <option value="pay">Annual fixed pay</option>
                      <option value="cgpa">CGPA</option>
                    </select>
                  </label>
                </div>
                <Panel title="Kernel density estimate">
                  <p className="text-sm text-muted-foreground">
                    Gaussian kernel with bandwidth determined from the sample. Values shown between
                    the 2nd and 98th percentiles.
                  </p>
                  {shape.density.length ? (
                    <AnalyticsChart
                      name="Kernel density estimate"
                      option={{
                        xAxis: { type: 'value', scale: true },
                        yAxis: { type: 'value' },
                        tooltip: { trigger: 'axis' },
                        series: [{ type: 'line', data: shape.density, showSymbol: false }],
                      }}
                    />
                  ) : (
                    <p className="py-4">Requires at least 20 valid observations with variation.</p>
                  )}
                  <button
                    className={field}
                    onClick={() =>
                      setDetail({
                        title: 'Kernel density estimate',
                        columns: [label(shapeMetric), 'Density'],
                        rows: shape.density,
                        note: 'Gaussian kernel, interior 2nd–98th percentile range.',
                      })
                    }
                  >
                    View density points
                  </button>
                </Panel>
                <Panel title="Normal Q–Q plot">
                  <p className="text-sm text-muted-foreground">
                    Compares observed quantiles with a standard normal distribution. A straight
                    pattern is consistent with normality.
                  </p>
                  {shape.qq.length ? (
                    <AnalyticsChart
                      name="Normal Q–Q plot"
                      option={{
                        xAxis: { type: 'value', name: 'Normal quantile' },
                        yAxis: { type: 'value', scale: true },
                        tooltip: { trigger: 'item' },
                        series: [{ type: 'scatter', data: shape.qq }],
                      }}
                    />
                  ) : (
                    <p className="py-4">Requires at least 20 valid observations with variation.</p>
                  )}
                  <button
                    className={field}
                    onClick={() =>
                      setDetail({
                        title: 'Normal Q–Q plot',
                        columns: ['Normal quantile', label(shapeMetric)],
                        rows: shape.qq,
                        note: 'Observed quantiles at 5% intervals.',
                      })
                    }
                  >
                    View quantiles
                  </button>
                </Panel>
                <Panel title="Department profiles">
                  <p className="text-sm text-muted-foreground">
                    Placement rate on a 0–100 scale, median CGPA multiplied by 10, and median fixed
                    pay relative to the highest department median. Pay and CGPA each require five
                    records.
                  </p>
                  {data.departmentProfiles.length >= 2 ? (
                    <AnalyticsChart
                      name="Department profiles"
                      option={{
                        parallelAxis: [
                          { dim: 0, name: 'Placement rate', min: 0, max: 100 },
                          { dim: 1, name: 'Median CGPA', min: 0, max: 100 },
                          { dim: 2, name: 'Relative fixed pay', min: 0, max: 100 },
                        ],
                        parallel: { left: 35, right: 30, top: 55, bottom: 40 },
                        legend: { show: true },
                        series: data.departmentProfiles.map((d) => ({
                          name: d.department,
                          type: 'parallel',
                          data: [
                            [
                              d.rate,
                              d.cgpa * 10,
                              (100 * d.pay) /
                                (Math.max(...data.departmentProfiles.map((p) => p.pay)) || 1),
                            ],
                          ],
                        })),
                      }}
                    />
                  ) : (
                    <p className="py-4">
                      At least two departments with sufficient records are required.
                    </p>
                  )}
                  <button
                    className={field}
                    onClick={() =>
                      setDetail({
                        title: 'Department profiles',
                        columns: [
                          'Department',
                          'Students',
                          'Placement rate (%)',
                          'Median CGPA',
                          'Median fixed pay (LPA)',
                        ],
                        rows: data.departmentProfiles.map((d) => [
                          d.department,
                          d.sample,
                          d.rate,
                          d.cgpa,
                          d.pay,
                        ]),
                      })
                    }
                  >
                    View department measures
                  </button>
                </Panel>
                <Panel title="Application-to-acceptance control chart">
                  <p className="text-sm text-muted-foreground">
                    Individuals and moving-range limits for daily mean processing times with equal
                    sample sizes. Limits measure process variation. Dates use application day.
                  </p>
                  {data.control ? (
                    <>
                      <p className="text-xs">
                        Daily sample {data.control.groupSize} · center{' '}
                        {renderNumber(data.control.center)} days · limits{' '}
                        {renderNumber(data.control.lower)} and {renderNumber(data.control.upper)}{' '}
                        days
                      </p>
                      <AnalyticsChart
                        name="Application-to-acceptance control chart"
                        option={{
                          xAxis: { type: 'category', data: data.control.points.map((p) => p.day) },
                          yAxis: { type: 'value', name: 'Days' },
                          series: [
                            {
                              type: 'line',
                              data: data.control.points.map((p) => p.value),
                              markLine: {
                                data: [
                                  { name: 'Center', yAxis: data.control.center },
                                  { name: 'Lower control limit', yAxis: data.control.lower },
                                  { name: 'Upper control limit', yAxis: data.control.upper },
                                ],
                              },
                            },
                          ],
                          tooltip: { trigger: 'axis' },
                        }}
                      />
                    </>
                  ) : (
                    <p className="py-4">
                      Requires at least 20 comparable dates with five or more accepted applications
                      per day and measurable variation.
                    </p>
                  )}
                </Panel>
              </div>
              {detail && (
                <DataDialog
                  data={detail}
                  scope={{
                    academicYear: scope.year ?? '',
                    department: scope.departments.join(', '),
                  }}
                  close={() => setDetail(null)}
                />
              )}
            </>
          );
        }}
      </State>
    </>
  );
}
