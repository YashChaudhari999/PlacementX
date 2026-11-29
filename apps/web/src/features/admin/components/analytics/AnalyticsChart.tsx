import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { init, use as registerCharts } from 'echarts/core';
import type { EChartsType, EChartsCoreOption } from 'echarts/core';
import {
  BarChart,
  LineChart,
  PieChart,
  HeatmapChart,
  SankeyChart,
  TreemapChart,
  SunburstChart,
  ScatterChart,
  BoxplotChart,
  ParallelChart,
  RadarChart,
} from 'echarts/charts';
import {
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  MarkLineComponent,
  ParallelComponent,
  RadarComponent,
} from 'echarts/components';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';
import type { ChartType, Point } from './explorerData';
import { field } from './workspaceData';

registerCharts([
  BarChart,
  LineChart,
  PieChart,
  HeatmapChart,
  SankeyChart,
  TreemapChart,
  SunburstChart,
  ScatterChart,
  BoxplotChart,
  ParallelChart,
  RadarChart,
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  MarkLineComponent,
  ParallelComponent,
  RadarComponent,
  SVGRenderer,
  CanvasRenderer,
]);

export function AnalyticsChart({
  name,
  option,
  onPoint,
  sparkline = false,
  insideDialog = false,
}: {
  name: string;
  option: EChartsCoreOption;
  onPoint?: (category: string) => void;
  sparkline?: boolean;
  insideDialog?: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const chart = useRef<EChartsType | null>(null);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!element.current) return;
    const instance = init(element.current, undefined, { renderer: 'svg' });
    chart.current = instance;
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(element.current);
    return () => {
      resize.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = chart.current;
    if (!instance) return;
    const render = () => {
      const styles = getComputedStyle(element.current!);
      const ink = styles.getPropertyValue('--color-foreground').trim();
      const bg = styles.getPropertyValue('--color-card').trim();
      const border = styles.getPropertyValue('--color-border').trim();
      const axis = {
        axisLabel: { color: ink },
        axisLine: { lineStyle: { color: border } },
        splitLine: { lineStyle: { color: border } },
      };
      const styleAxis = (configured?: Record<string, unknown>) =>
        configured
          ? {
              ...axis,
              ...configured,
              axisLabel: { ...axis.axisLabel, ...(configured.axisLabel as object) },
            }
          : undefined;
      instance.setOption(
        {
          backgroundColor: 'transparent',
          color: ['#5873df', '#169e75', '#d69230', '#c35468', '#8a66cb', '#67879d'],
          textStyle: { color: ink, fontFamily: styles.fontFamily },
          animation: false,
          aria: { enabled: true, description: name },
          grid: { left: 54, right: 24, top: 45, bottom: 66 },
          ...option,
          xAxis: styleAxis(option.xAxis as Record<string, unknown> | undefined),
          yAxis: styleAxis(option.yAxis as Record<string, unknown> | undefined),
          legend: { textStyle: { color: ink }, ...(option.legend as object) },
          tooltip: {
            renderMode: 'richText',
            backgroundColor: bg,
            borderColor: border,
            textStyle: { color: ink },
            ...(option.tooltip as object),
          },
        },
        true
      );
    };
    render();
    const observer = new MutationObserver(render);
    observer.observe(document.documentElement, { attributeFilter: ['class', 'data-theme'] });
    const click = (event: { name?: string }) => {
      if (event.name) onPoint?.(event.name);
    };
    instance.on('click', click);
    return () => {
      observer.disconnect();
      instance.off('click', click);
    };
  }, [name, option, onPoint]);
  useLayoutEffect(() => {
    const modal = dialog.current;
    if (expanded && modal) {
      modal.showModal();
      return () => modal.close();
    }
  }, [expanded]);
  function exportImage(format: 'svg' | 'png') {
    const current = chart.current;
    if (!current) return;
    const download = (source: string) => {
      const link = document.createElement('a');
      link.href = source;
      link.download = name + '.' + format;
      link.click();
    };
    if (format === 'svg') {
      download(current.getDataURL({ type: 'svg', excludeComponents: ['dataZoom'] }));
      return;
    }
    const holder = document.createElement('div');
    const image = init(holder, undefined, {
      renderer: 'canvas',
      width: current.getWidth(),
      height: current.getHeight(),
    });
    try {
      image.setOption(current.getOption());
      const backgroundColor = getComputedStyle(element.current!)
        .getPropertyValue('--color-card')
        .trim();
      download(
        image.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor,
          excludeComponents: ['dataZoom'],
        })
      );
    } finally {
      image.dispose();
    }
  }
  const plot = (
    <div
      ref={element}
      className={sparkline ? 'h-10 w-full' : 'h-[19rem] min-w-0 sm:h-[23rem]'}
      role="img"
      aria-label={name}
    />
  );
  if (sparkline) return plot;
  return (
    <>
      <div className="flex flex-wrap justify-end gap-2">
        <button
          className={field}
          onClick={() => chart.current?.dispatchAction({ type: 'restore' })}
        >
          Reset chart
        </button>
        <button className={field} onClick={() => exportImage('svg')}>
          SVG
        </button>
        <button className={field} onClick={() => exportImage('png')}>
          PNG
        </button>
        {!insideDialog && (
          <button className={field} onClick={() => setExpanded(true)}>
            Full screen
          </button>
        )}
      </div>
      {plot}
      {expanded && (
        <dialog
          ref={dialog}
          aria-label={name}
          onCancel={() => setExpanded(false)}
          className="m-auto w-[95vw] max-w-7xl rounded-xl border border-border bg-card p-5 text-card-foreground backdrop:bg-black/50"
        >
          <div className="mb-3 flex justify-between">
            <h3>{name}</h3>
            <button className={field} onClick={() => setExpanded(false)}>
              Close
            </button>
          </div>
          <AnalyticsChart name={name} option={option} onPoint={onPoint} insideDialog />
        </dialog>
      )}
    </>
  );
}

export function chartOption(
  points: Point[],
  type: ChartType,
  horizontal = false,
  legend = true,
  labels = false,
  target?: number | null
): EChartsCoreOption {
  const categories = [...new Set(points.map((p) => p.label))],
    groups = [...new Set(points.map((p) => p.group))];
  const data = points.flatMap((p) => (p.value === null ? [] : [{ name: p.label, value: p.value }]));
  const layout = { legend: { show: legend }, tooltip: { trigger: 'axis', confine: true } };
  const outcomeColors: Record<string, string> = {
    Placed: '#168467',
    Seeking: '#bc7d25',
    Unknown: '#78868f',
  };
  if (type === 'donut')
    return {
      ...layout,
      tooltip: { trigger: 'item' },
      series: [
        {
          type: 'pie',
          radius: ['42%', '69%'],
          center: ['50%', '56%'],
          label: { show: labels },
          data,
        },
      ],
    };
  if (type === 'heatmap')
    return {
      ...layout,
      tooltip: { trigger: 'item' },
      xAxis: { type: 'category', data: categories },
      yAxis: { type: 'category', data: groups },
      visualMap: {
        min: 0,
        max: Math.max(1, ...data.map((p) => p.value)),
        bottom: 0,
        calculable: true,
      },
      series: [
        {
          type: 'heatmap',
          label: { show: labels },
          data: points.flatMap((p) =>
            p.value === null
              ? []
              : [[categories.indexOf(p.label), groups.indexOf(p.group), p.value]]
          ),
        },
      ],
    };
  if (type === 'sankey') {
    const links = points.flatMap((p) =>
      p.value && p.value > 0
        ? [{ source: 'From · ' + p.label, target: 'To · ' + p.group, value: p.value }]
        : []
    );
    return {
      ...layout,
      tooltip: { trigger: 'item' },
      series: [
        {
          type: 'sankey',
          data: [...new Set(links.flatMap((l) => [l.source, l.target]))].map((name) => ({ name })),
          links,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient' },
        },
      ],
    };
  }
  if (type === 'treemap' || type === 'sunburst')
    return {
      ...layout,
      tooltip: { trigger: 'item' },
      series: [
        {
          type,
          data: groups.some(Boolean)
            ? categories.map((name) => ({
                name,
                children: points
                  .filter((p) => p.label === name && p.value !== null)
                  .map((p) => ({ name: p.group, value: p.value })),
              }))
            : data,
          leafDepth: 1,
        },
      ],
    };
  const category = {
    type: 'category',
    data: categories,
    inverse: horizontal,
    axisLabel: { width: horizontal ? 105 : 85, overflow: 'truncate' },
  };
  const value = { type: 'value' };
  const temporal = type === 'line' || type === 'area';
  const totals = new Map(
    categories.map((c) => [
      c,
      points.filter((p) => p.label === c).reduce((sum, p) => sum + (p.value ?? 0), 0),
    ])
  );
  const series = groups.flatMap<Record<string, unknown>>((group) => {
    const values = categories.map(
      (c) => points.find((p) => p.label === c && p.group === group)?.value ?? null
    );
    const style = {
      name: group || 'Value',
      label: { show: labels },
      data: values,
      itemStyle: outcomeColors[group] ? { color: outcomeColors[group] } : undefined,
    };
    if (type === 'lollipop')
      return [
        { ...style, type: 'bar', barWidth: 2 },
        { ...style, type: 'scatter', symbolSize: 10 },
      ];
    return [
      {
        ...style,
        type: temporal ? 'line' : 'bar',
        areaStyle: type === 'area' ? { opacity: 0.22 } : undefined,
        stack: type === 'mekko' ? 'share' : undefined,
        data:
          type === 'mekko'
            ? values.map((v, i) =>
                v === null
                  ? null
                  : { value: (100 * v) / (totals.get(categories[i]!) || 1), count: v }
              )
            : values,
        markLine:
          target == null
            ? undefined
            : {
                symbol: 'none',
                data: [
                  horizontal
                    ? { xAxis: target, name: 'Target' }
                    : { yAxis: target, name: 'Target' },
                ],
              },
      },
    ];
  });
  return {
    ...layout,
    tooltip:
      type === 'mekko'
        ? {
            trigger: 'axis',
            formatter: (items: { seriesName: string; value: number; data: { count: number } }[]) =>
              items
                .filter((i) => i.data)
                .map((i) => i.seriesName + '  ' + i.value.toFixed(1) + '% (' + i.data.count + ')')
                .join('\n'),
          }
        : layout.tooltip,
    legend: { show: legend && groups.length > 1, type: 'scroll' },
    grid: { left: horizontal ? 126 : 54, right: 28, top: 40, bottom: 66 },
    xAxis: horizontal ? value : category,
    yAxis: horizontal ? category : value,
    dataZoom:
      categories.length > 10
        ? [{ type: 'inside', ...(horizontal ? { yAxisIndex: 0 } : { xAxisIndex: 0 }) }]
        : [],
    series,
  };
}
