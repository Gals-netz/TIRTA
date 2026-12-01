import {useEffect, useRef} from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type Plugin,
} from 'chart.js';

interface RefLineConfig {
  axis?: 'x' | 'y';
  value: number;
  color?: string;
  dash?: number[];
  width?: number;
  label?: string;
}

interface BarBadgeItem {
  badgeText: string;
  badgeType: 'invalid' | 'incomplete';
  badgeY?: number;
}

interface SiteBandGroup {
  site: string;
  startIdx: number;
  endIdx: number;
}

const refLinePlugin: Plugin = {
  id: 'refLines',
  afterDatasetsDraw(chart, _args, opts: {lines?: RefLineConfig[]} | undefined) {
    if (!opts || !Array.isArray(opts.lines)) return;
    const {ctx, chartArea, scales} = chart;
    if (!chartArea) return;
    opts.lines.forEach((line) => {
      const axis = line.axis === 'x' ? scales.x : scales.y;
      if (!axis) return;
      const pos = axis.getPixelForValue(line.value);
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash(line.dash || [5, 4]);
      ctx.lineWidth = line.width || 1.8;
      ctx.strokeStyle = line.color || '#dc2626';
      if (line.axis === 'x') {
        if (pos >= chartArea.left && pos <= chartArea.right) {
          ctx.moveTo(pos, chartArea.top);
          ctx.lineTo(pos, chartArea.bottom);
          ctx.stroke();
        }
      } else if (pos >= chartArea.top && pos <= chartArea.bottom) {
        ctx.moveTo(chartArea.left, pos);
        ctx.lineTo(chartArea.right, pos);
        ctx.stroke();
        if (line.label) {
          ctx.fillStyle = line.color || '#dc2626';
          ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(line.label, chartArea.right - 4, pos - 4);
        }
      }
      ctx.restore();
    });
  },
};

const barBadgesPlugin: Plugin = {
  id: 'barBadges',
  afterDatasetsDraw(chart, _args, opts: {items?: Array<BarBadgeItem | null>} | undefined) {
    if (!opts || !Array.isArray(opts.items)) return;
    const {ctx, scales} = chart;
    const xScale = scales.x;
    const yScale = scales.y;
    if (!xScale || !yScale) return;

    opts.items.forEach((it, idx) => {
      if (!it || !it.badgeText) return;
      const cx = xScale.getPixelForValue(idx);
      const yBase = yScale.getPixelForValue(it.badgeY ?? 35);
      const isInv = it.badgeType === 'invalid';
      const bg = isInv ? '#fff1f2' : '#f8fafc';
      const bd = isInv ? '#dc2626' : '#94a3b8';
      const fg = isInv ? '#991b1b' : '#475569';
      const lines = String(it.badgeText).split('\n');
      const bw = 54;
      const bh = lines.length * 11 + 6;

      ctx.save();
      ctx.fillStyle = bg;
      ctx.strokeStyle = bd;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, yBase - bh / 2, bw, bh, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = fg;
      ctx.font = '700 8px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, li) => {
        const ly = yBase - (lines.length - 1) * 5.5 + li * 11;
        ctx.fillText(ln, cx, ly);
      });
      ctx.restore();
    });
  },
};

const siteBandsPlugin: Plugin = {
  id: 'siteBands',
  beforeDatasetsDraw(chart, _args, opts: {groups?: SiteBandGroup[]} | undefined) {
    if (!opts || !Array.isArray(opts.groups)) return;
    const {ctx, chartArea, scales} = chart;
    const xScale = scales.x;
    if (!chartArea || !xScale) return;

    opts.groups.forEach((g, idx) => {
      const startP = xScale.getPixelForValue(g.startIdx - 0.5);
      const endP = xScale.getPixelForValue(g.endIdx + 0.5);
      const left = Math.max(chartArea.left, startP);
      const right = Math.min(chartArea.right, endP);

      ctx.save();
      if (idx % 2 === 1) {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
        ctx.fillRect(left, chartArea.top, Math.max(0, right - left), chartArea.bottom - chartArea.top);
      }
      if (idx > 0 && startP >= chartArea.left && startP <= chartArea.right) {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(startP, chartArea.top);
        ctx.lineTo(startP, chartArea.bottom);
        ctx.stroke();
      }
      ctx.restore();
    });
  },
  afterDatasetsDraw(chart, _args, opts: {groups?: SiteBandGroup[]} | undefined) {
    if (!opts || !Array.isArray(opts.groups)) return;
    const {ctx, chartArea, scales} = chart;
    const xScale = scales.x;
    if (!chartArea || !xScale) return;

    opts.groups.forEach((g, idx) => {
      const midVal = (g.startIdx + g.endIdx) / 2;
      const cx = xScale.getPixelForValue(midVal);
      if (cx < chartArea.left || cx > chartArea.right) return;
      const label = g.site;
      ctx.save();
      ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(label).width + 10;
      const th = 14;
      const ty = chartArea.top + 3;
      ctx.fillStyle = idx % 2 === 0 ? '#e2e8f0' : '#dbeafe';
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, ty, tw, th, 3);
      ctx.fill();
      ctx.fillStyle = '#0f2942';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, ty + th / 2 + 0.5);
      ctx.restore();
    });
  },
};

const barValueLabelPlugin: Plugin = {
  id: 'barValueLabels',
  afterDatasetsDraw(
    chart,
    _args,
    opts: {enabled?: boolean; labels?: string[]} | undefined,
  ) {
    if (!opts || !opts.enabled) return;
    const {ctx, scales} = chart;
    const xScale = scales.x;
    const yScale = scales.y;
    if (!xScale || !yScale) return;

    const ds0 = chart.data.datasets[0];
    if (!ds0) return;
    const meta0 = chart.getDatasetMeta(0);
    const customLabels = opts.labels || [];

    meta0.data.forEach((barEl, idx) => {
      const lbl = customLabels[idx];
      if (!lbl) return;
      const pos = barEl.tooltipPosition(false);
      if (pos.x === null || pos.y === null) return;
      const rawV = ds0.data[idx];
      ctx.save();
      ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      if (typeof rawV === 'number' && rawV < 0) {
        ctx.fillStyle = '#991b1b';
        ctx.textBaseline = 'top';
        ctx.fillText(lbl, pos.x, pos.y + 3);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lbl, pos.x, pos.y - 3);
      }
      ctx.restore();
    });
  },
};

let registered = false;
function ensureChartRegistered() {
  if (registered) return;
  Chart.register(
    BarController,
    BarElement,
    LineController,
    LineElement,
    PointElement,
    CategoryScale,
    LinearScale,
    Tooltip,
    Legend,
    refLinePlugin,
    barBadgesPlugin,
    siteBandsPlugin,
    barValueLabelPlugin,
  );
  Chart.defaults.font.family = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  registered = true;
}

interface ChartCanvasProps {
  config: ChartConfiguration;
  heightClass?: string;
}

export function ChartCanvas({config, heightClass = 'h-[260px]'}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    ensureChartRegistered();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }
    chartRef.current = new Chart(canvas, config);
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config]);

  return (
    <div className={`relative w-full ${heightClass}`}>
      <canvas ref={canvasRef} />
    </div>
  );
}
