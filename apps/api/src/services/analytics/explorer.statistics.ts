import { computePercentile } from './analytics.service';
import { loadRows } from './explorer.service';
import type { Scope } from './explorer.schema';

function ranks(values: number[]) {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const result = new Array<number>(values.length);
  for (let start = 0; start < sorted.length;) {
    let end = start + 1;
    while (end < sorted.length && sorted[end].value === sorted[start].value) end++;
    for (let index = start; index < end; index++)
      result[sorted[index].index] = (start + 1 + end) / 2;
    start = end;
  }
  return result;
}

export function correlation(x: number[], y: number[], spearman: boolean) {
  if (x.length < 5 || x.length !== y.length) return null;
  const a = spearman ? ranks(x) : x,
    b = spearman ? ranks(y) : y;
  const meanA = a.reduce((p, v) => p + v, 0) / a.length,
    meanB = b.reduce((p, v) => p + v, 0) / b.length;
  let covariance = 0,
    varianceA = 0,
    varianceB = 0;
  a.forEach((v, i) => {
    const da = v - meanA,
      db = b[i] - meanB;
    covariance += da * db;
    varianceA += da * da;
    varianceB += db * db;
  });
  const denominator = Math.sqrt(varianceA * varianceB);
  return denominator > 0 ? Math.max(-1, Math.min(1, covariance / denominator)) : null;
}

export function distribution(values: number[], binCount: number) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return [];
  const min = sorted[0],
    max = sorted[sorted.length - 1],
    width = (max - min) / binCount || 1;
  const bins = Array.from({ length: max === min ? 1 : binCount }, (_, i) => ({
    min: min + i * width,
    max: max === min ? max : min + (i + 1) * width,
    count: 0,
  }));
  for (const value of sorted)
    bins[Math.min(bins.length - 1, Math.floor((value - min) / width))].count++;
  return bins;
}

// Normal quantiles use a rational approximation and fixed interior probabilities
// so the display does not expose individual min/max observations.
function normalQuantile(p: number) {
  const tail = Math.min(p, 1 - p);
  const t = Math.sqrt(-2 * Math.log(tail));
  const estimate =
    t -
    (2.515517 + 0.802853 * t + 0.010328 * t * t) /
      (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
  return p < 0.5 ? -estimate : estimate;
}

function shape(values: number[]) {
  if (values.length < 20) return { qq: [], density: [] };
  const sorted = [...values].sort((a, b) => a - b);
  const mean = sorted.reduce((n, v) => n + v, 0) / sorted.length;
  const sd = Math.sqrt(sorted.reduce((n, v) => n + (v - mean) ** 2, 0) / (sorted.length - 1));
  if (!sd) return { qq: [], density: [] };
  const bandwidth = 1.06 * sd * sorted.length ** -0.2;
  const lo = computePercentile(sorted, 2),
    hi = computePercentile(sorted, 98);
  const density = Array.from({ length: 40 }, (_, i) => {
    const x = lo + ((hi - lo) * i) / 39;
    const y =
      sorted.reduce((sum, v) => sum + Math.exp(-0.5 * ((x - v) / bandwidth) ** 2), 0) /
      (bandwidth * sorted.length * Math.sqrt(2 * Math.PI));
    return [x, y];
  });
  const qq = Array.from({ length: 19 }, (_, i) => {
    const percentile = 5 * (i + 1);
    return [normalQuantile(percentile / 100), computePercentile(sorted, percentile)];
  });
  return { qq, density };
}

export async function statistics(scope: Scope, binCount: number, spearman: boolean) {
  const [rows, apps] = await Promise.all([
    loadRows('register', scope),
    loadRows('applications', scope),
  ]);
  const cgpa = rows.flatMap((r) => (r.cgpa === undefined ? [] : [r.cgpa]));
  const pay = rows.flatMap((r) => (r.pay === undefined ? [] : [r.pay]));
  const pairs = rows.flatMap((r) =>
    r.cgpa === undefined || r.pay === undefined ? [] : [[r.cgpa, r.pay]]
  );
  const boxes = new Map<string, number[]>();
  for (const row of rows) {
    if (row.pay === undefined) continue;
    const name = row.department || 'Unknown',
      values = boxes.get(name) ?? [];
    values.push(row.pay);
    boxes.set(name, values);
  }
  const boxPlots = [...boxes].map(([department, values]) => {
    if (values.length < 5)
      return { department, sample: values.length, quartiles: null, outliers: 0 };
    const sorted = values.sort((a, b) => a - b),
      q1 = computePercentile(sorted, 25),
      median = computePercentile(sorted, 50),
      q3 = computePercentile(sorted, 75);
    const fences = 1.5 * (q3 - q1),
      inside = sorted.filter((p) => p >= q1 - fences && p <= q3 + fences);
    return {
      department,
      sample: values.length,
      quartiles: [inside[0], q1, median, q3, inside[inside.length - 1]],
      outliers: sorted.length - inside.length,
    };
  });
  const cells = new Map<string, { cgpa: number; pay: number; count: number }>();
  for (const [academic, salary] of pairs) {
    const x = Math.floor(academic * 2) / 2,
      y = Math.floor(salary / 2) * 2,
      key = x + ':' + y;
    const cell = cells.get(key) ?? { cgpa: x, pay: y, count: 0 };
    cell.count++;
    cells.set(key, cell);
  }
  const departmentProfiles = [...new Set(rows.map((r) => r.department || 'Unknown'))].flatMap(
    (department) => {
      const members = rows.filter((r) => (r.department || 'Unknown') === department);
      const grades = members
        .flatMap((r) => (r.cgpa === undefined ? [] : [r.cgpa]))
        .sort((a, b) => a - b);
      const salaries = members
        .flatMap((r) => (r.pay === undefined ? [] : [r.pay]))
        .sort((a, b) => a - b);
      if (members.length < 5 || grades.length < 5 || salaries.length < 5) return [];
      return [
        {
          department,
          sample: members.length,
          rate: (100 * members.filter((r) => r.outcome === 'Placed').length) / members.length,
          cgpa: computePercentile(grades, 50),
          pay: computePercentile(salaries, 50),
        },
      ];
    }
  );
  const durations = apps
    .flatMap((a) =>
      a.processingDays === undefined || !a.day ? [] : [{ day: a.day, value: a.processingDays }]
    )
    .sort((a, b) => a.day.localeCompare(b.day));
  // Daily means avoid imposing an arbitrary sequence on events sharing a date.
  const daily = new Map<string, number[]>();
  for (const { day, value } of durations) {
    const values = daily.get(day) ?? [];
    values.push(value);
    daily.set(day, values);
  }
  const stable = [...daily].filter(([, values]) => values.length >= 5);
  const groupSize = stable[0]?.[1].length;
  const comparable = stable.filter(([, values]) => values.length === groupSize);
  const means = comparable.map(([day, values]) => ({
    day,
    value: values.reduce((a, b) => a + b, 0) / values.length,
  }));
  const center = means.reduce((sum, m) => sum + m.value, 0) / (means.length || 1);
  const movingRange =
    means.slice(1).reduce((sum, m, i) => sum + Math.abs(m.value - means[i].value), 0) /
    Math.max(1, means.length - 1);
  const control =
    means.length >= 20 && movingRange > 0
      ? {
          points: means,
          center,
          lower: center - 2.66 * movingRange,
          upper: center + 2.66 * movingRange,
          groupSize,
        }
      : null;
  return {
    cgpa: distribution(cgpa, binCount),
    pay: distribution(pay, binCount),
    boxPlots,
    departmentProfiles,
    control,
    payShape: shape(pay),
    cgpaShape: shape(cgpa),
    paired: pairs.length,
    coefficient: correlation(
      pairs.map((p) => p[0]),
      pairs.map((p) => p[1]),
      spearman
    ),
    cells: [...cells.values()].filter((c) => c.count >= 5),
    suppressed: [...cells.values()].filter((c) => c.count < 5).length,
    sample: rows.length,
    scope,
    updatedAt: new Date().toISOString(),
  };
}
