'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SheetChart, SheetData } from '@/lib/types';
import { formatCoord, parseRange } from '@/lib/sheets/cellUtils';
import { extractNumericValue } from '@/lib/sheets/numberFormat';
import { Trash2, Move } from 'lucide-react';

interface SheetChartCardProps {
  chart: SheetChart;
  sheet: SheetData;
  evaluatedMap: Map<string, string>;
  onUpdate: (patch: Partial<SheetChart>) => void;
  onDelete: () => void;
}

const PALETTES: Record<string, string[]> = {
  forest: ['#245C45', '#398568', '#54B68E', '#84CC16', '#0D9488', '#2563EB'],
  corporate: ['#1E3A8A', '#2563EB', '#3B82F6', '#60A5FA', '#0284C7', '#6366F1'],
  vibrant: ['#D97706', '#E11D48', '#7C3AED', '#059669', '#2563EB', '#DC2626'],
};

export function SheetChartCard({
  chart,
  sheet,
  evaluatedMap,
  onUpdate,
  onDelete,
}: SheetChartCardProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<any>(null);
  const [dragging, setDragging] = useState(false);

  const parsedSeries = useMemo(() => {
    const range = parseRange(chart.dataRange || 'A1:E5');
    if (!range) return { categories: ['A', 'B', 'C'], series: [{ name: 'Series 1', data: [10, 20, 30] }] };

    const getVal = (c: number, r: number) => {
      const coord = formatCoord(c, r);
      return evaluatedMap.get(`${sheet.id}::${coord}`) ?? sheet.cells[coord]?.value ?? '';
    };

    const categories: string[] = [];
    const numCols = range.end.col - range.start.col + 1;
    const numRows = range.end.row - range.start.row + 1;

    if (numCols === 1) {
      const data: number[] = [];
      for (let r = range.start.row; r <= range.end.row; r++) {
        categories.push(`Row ${r}`);
        data.push(extractNumericValue(getVal(range.start.col, r)) ?? 0);
      }
      return { categories, series: [{ name: chart.title, data }] };
    }

    const firstRowHasTextHeader = Array.from({ length: numCols - 1 }, (_, idx) =>
      extractNumericValue(getVal(range.start.col + 1 + idx, range.start.row)) === null
    ).some(Boolean);

    const dataStartRow = firstRowHasTextHeader && numRows > 1 ? range.start.row + 1 : range.start.row;
    for (let r = dataStartRow; r <= range.end.row; r++) {
      categories.push(getVal(range.start.col, r) || `Row ${r}`);
    }

    const series: { name: string; data: number[] }[] = [];
    for (let c = range.start.col + 1; c <= range.end.col; c++) {
      const sName = firstRowHasTextHeader ? getVal(c, range.start.row) || `Series ${c}` : `Col ${c}`;
      const data: number[] = [];
      for (let r = dataStartRow; r <= range.end.row; r++) {
        data.push(extractNumericValue(getVal(c, r)) ?? 0);
      }
      series.push({ name: sName, data });
    }
    return { categories, series };
  }, [chart.dataRange, chart.title, sheet.id, sheet.cells, evaluatedMap]);

  useEffect(() => {
    let disposed = false;

    const init = async () => {
      if (!chartContainerRef.current) return;
      const echarts = await import('echarts');
      if (disposed || !chartContainerRef.current) return;
      const instance = echarts.init(chartContainerRef.current);
      instanceRef.current = instance;
      const colors = PALETTES[chart.palette || 'forest'] || PALETTES.forest;

      const longCategoryLabel = parsedSeries.categories.some((c) => c.length > 9);
      const showLegend = chart.showLegend !== false;

      let option: any;
      if (chart.type === 'pie' || chart.type === 'doughnut') {
        const s0 = parsedSeries.series[0]?.data || [];
        option = {
          color: colors,
          tooltip: { trigger: 'item', confine: true },
          legend: showLegend
            ? {
                type: 'scroll',
                bottom: 2,
                left: 8,
                right: 8,
                itemWidth: 10,
                itemHeight: 10,
                textStyle: { fontSize: 10, color: '#64748B' },
              }
            : undefined,
          series: [
            {
              name: parsedSeries.series[0]?.name || chart.title,
              type: 'pie',
              center: ['50%', showLegend ? '43%' : '50%'],
              radius: chart.type === 'doughnut' ? ['32%', '56%'] : '56%',
              data: parsedSeries.categories.map((cat, idx) => ({ name: cat, value: s0[idx] ?? 0 })),
              label: {
                fontSize: 10,
                color: '#334155',
                width: 90,
                overflow: 'truncate',
                formatter: '{b}: {d}%',
              },
              labelLayout: { hideOverlap: true },
            },
          ],
        };
      } else if (chart.type === 'bar') {
        option = {
          color: colors,
          tooltip: { trigger: 'axis', confine: true },
          legend: showLegend
            ? {
                type: 'scroll',
                bottom: 2,
                left: 8,
                right: 8,
                itemWidth: 10,
                itemHeight: 10,
                textStyle: { fontSize: 10, color: '#64748B' },
              }
            : undefined,
          grid: {
            containLabel: true,
            top: 14,
            left: 10,
            right: 22,
            bottom: showLegend ? 32 : 10,
          },
          xAxis: {
            type: 'value',
            axisLabel: { fontSize: 10, color: '#64748B', hideOverlap: true },
          },
          yAxis: {
            type: 'category',
            data: parsedSeries.categories,
            axisLabel: { fontSize: 10, color: '#334155', width: 96, overflow: 'truncate' },
          },
          series: parsedSeries.series.map((s) => ({
            name: s.name,
            type: 'bar',
            data: s.data,
            label: chart.showDataLabels ? { show: true, position: 'right', fontSize: 9 } : undefined,
          })),
        };
      } else {
        const eType = chart.type === 'column' ? 'bar' : chart.type === 'area' ? 'line' : chart.type;
        option = {
          color: colors,
          tooltip: { trigger: 'axis', confine: true },
          legend: showLegend
            ? {
                type: 'scroll',
                bottom: 2,
                left: 8,
                right: 8,
                itemWidth: 10,
                itemHeight: 10,
                textStyle: { fontSize: 10, color: '#64748B' },
              }
            : undefined,
          grid: {
            containLabel: true,
            top: 16,
            left: 10,
            right: 16,
            bottom: showLegend ? 34 : 12,
          },
          xAxis: {
            type: 'category',
            data: parsedSeries.categories,
            axisLabel: {
              fontSize: 10,
              color: '#334155',
              interval: 0,
              rotate: longCategoryLabel && parsedSeries.categories.length > 4 ? 22 : 0,
              width: 82,
              overflow: 'truncate',
              hideOverlap: true,
            },
          },
          yAxis: {
            type: 'value',
            axisLabel: { fontSize: 10, color: '#64748B', hideOverlap: true },
          },
          series: parsedSeries.series.map((s) => ({
            name: s.name,
            type: eType,
            data: s.data,
            areaStyle: chart.type === 'area' ? { opacity: 0.25 } : undefined,
            smooth: chart.type === 'line' || chart.type === 'area',
            label: chart.showDataLabels ? { show: true, position: 'top', fontSize: 9 } : undefined,
          })),
        };
      }

      instance.setOption(option);
    };

    init();
    return () => {
      disposed = true;
      instanceRef.current?.dispose?.();
      instanceRef.current = null;
    };
  }, [chart.type, chart.palette, chart.showLegend, chart.showDataLabels, parsedSeries, chart.width, chart.height]);

  // Keep ECharts crisp when card is resized
  useEffect(() => {
    if (!chartContainerRef.current) return;
    const ro = new ResizeObserver(() => {
      instanceRef.current?.resize?.();
    });
    ro.observe(chartContainerRef.current);
    return () => ro.disconnect();
  }, []);

  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = chart.x ?? 380;
    const origY = chart.y ?? 60;

    const onMove = (ev: MouseEvent) => {
      onUpdate({
        x: Math.max(0, origX + (ev.clientX - startX)),
        y: Math.max(0, origY + (ev.clientY - startY)),
      });
    };
    const onUp = () => {
      setDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = chart.width ?? 440;
    const origH = chart.height ?? 300;

    const onMove = (ev: MouseEvent) => {
      onUpdate({
        width: Math.max(200, Math.min(1400, origW + (ev.clientX - startX))),
        height: Math.max(140, Math.min(900, origH + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      data-sheet-chart-card="true"
      data-sheet-chart-title={chart.title}
      style={{
        left: `${chart.x ?? 380}px`,
        top: `${chart.y ?? 60}px`,
        width: `${chart.width ?? 440}px`,
        height: `${chart.height ?? 300}px`,
      }}
      onClick={(e) => e.stopPropagation()}
      className={`absolute z-30 flex flex-col rounded-xl border bg-[var(--surface)] shadow-xl overflow-hidden ${
        dragging ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30' : 'border-[var(--border)]'
      }`}
    >
      <div
        onMouseDown={handleDragStart}
        className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 cursor-move select-none shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Move className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
          <span className="truncate text-xs font-semibold text-[var(--text)]">{chart.title}</span>
          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">({chart.dataRange})</span>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
          title="Delete Chart"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div ref={chartContainerRef} className="flex-1 w-full min-h-0 p-2" />
      <div
        onMouseDown={handleResizeStart}
        title="Drag to resize chart"
        className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize opacity-50 hover:opacity-100"
        style={{
          background: 'linear-gradient(135deg, transparent 50%, var(--primary) 50%)',
        }}
      />
    </div>
  );
}
