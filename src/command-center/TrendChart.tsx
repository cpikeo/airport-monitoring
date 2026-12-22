"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent, LegendComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { Series } from "@/lib/metrics/metrics";

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

/** 趋势图：缺失值（null）保持断点，不补零；上一周期不足时不绘制对比线 */
export function TrendChart({ series, kind, compare }: { series: Series; kind: "bar" | "line"; compare: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const c = echarts.init(ref.current, undefined, { renderer: "canvas" });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      c.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const showPrev = compare && series.previous && series.comparison === "ok";
    const rotate = series.labels.length > 12;
    c.setOption(
      {
        animation: false,
        grid: { left: 30, right: 8, top: 8, bottom: rotate ? 18 : 18 },
        tooltip: { trigger: "axis", backgroundColor: "#0B1424", borderColor: "#24324A", textStyle: { color: "#E6ECF5", fontSize: 11 }, valueFormatter: (v: unknown) => (v == null ? "无数据" : `${v}${series.unit}`) },
        xAxis: { type: "category", data: series.labels, axisLabel: { color: "#8593A8", fontSize: 10, interval: series.labels.length > 5 ? Math.ceil(series.labels.length / 5) - 1 : 0 }, axisLine: { lineStyle: { color: "#24324A" } }, axisTick: { show: false } },
        yAxis: { type: "value", minInterval: 1, axisLabel: { color: "#8593A8", fontSize: 10 }, splitLine: { lineStyle: { color: "#152036" } }, max: series.unit === "%" ? 100 : undefined, min: 0 },
        series: [
          ...(showPrev ? [{ name: "上一周期", type: "line", data: series.previous, showSymbol: false, connectNulls: false, lineStyle: { color: "#6B778A", type: "dashed", width: 1.2 }, itemStyle: { color: "#6B778A" } }] : []),
          kind === "bar"
            ? { name: series.name, type: "bar", data: series.current, itemStyle: { color: series.key === "alerts" ? "#F2603A" : "#7FC4E8" }, barMaxWidth: 14 }
            : { name: series.name, type: "line", data: series.current, connectNulls: false, showSymbol: true, symbolSize: 5, lineStyle: { color: "#5FD1C4", width: 1.8 }, itemStyle: { color: "#5FD1C4" } },
        ],
      },
      { notMerge: true },
    );
  }, [series, kind, compare]);

  return <div ref={ref} style={{ width: "100%", height: "100%" }} />;
}
