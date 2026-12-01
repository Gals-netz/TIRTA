import {useMemo, useState} from 'react';
import {ArrowUpDown, FileDown, Sliders} from 'lucide-react';
import type {ChartConfiguration, TooltipItem} from 'chart.js';
import type {CatchmentItem, DashboardData} from '../../types/dewatering';
import {exportRowsToCSV, filterBySite, fmtNum, fmtPct, fmtRp, fmtRpShort} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';

interface Tab4Props {
  appData: DashboardData;
  selectedSite: string;
  onToast: (msg: string) => void;
}

type SortKey = keyof CatchmentItem;

export function Tab4Catchment({appData, selectedSite, onToast}: Tab4Props) {
  const [onlyOver, setOnlyOver] = useState(false);
  const [sort, setSort] = useState<{key: SortKey; dir: 'asc' | 'desc'}>({key: 'overRp', dir: 'desc'});

  const meta = appData.meta;
  const cas = useMemo(() => filterBySite(appData.catchment || [], selectedSite), [appData.catchment, selectedSite]);

  const totalRp = cas.reduce((a, c) => a + c.overRp, 0);
  const totalUsd = cas.reduce((a, c) => a + c.overUsd, 0);
  const overPits = cas.filter((c) => c.ratioPct > 105);
  const totalOverCa = cas.reduce((a, c) => a + c.overCa, 0);
  const totalOverVol = cas.reduce((a, c) => a + c.overVol, 0);

  const overCostConfig: ChartConfiguration = useMemo(() => {
    const siteCostMap: Record<string, number> = {};
    cas.forEach((c) => {
      siteCostMap[c.distrik] = (siteCostMap[c.distrik] || 0) + c.overRp;
    });
    const siteEntries = Object.entries(siteCostMap).sort((a, b) => b[1] - a[1]);

    return {
      type: 'bar',
      data: {
        labels: siteEntries.map((e) => e[0]),
        datasets: [
          {
            label: 'Over Cost (Rp Juta)',
            data: siteEntries.map((e) => Number((e[1] / 1e6).toFixed(2))),
            backgroundColor: siteEntries.map((e) =>
              e[1] > 1e8 ? '#991b1b' : e[1] > 0 ? '#d97706' : '#cbd5e1',
            ),
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          tooltip: {callbacks: {label: (ctx) => `Rp ${fmtNum(ctx.raw as number, 2)} Juta`}},
        },
        scales: {x: {beginAtZero: true, title: {display: true, text: 'Rp Juta', font: {size: 11}}}},
      },
    };
  }, [cas]);

  const ratioConfig: ChartConfiguration = useMemo(() => {
    const alphaPits = [...cas].sort(
      (a, b) => a.distrik.localeCompare(b.distrik) || a.pit.localeCompare(b.pit),
    );
    const groups: Array<{site: string; startIdx: number; endIdx: number}> = [];
    alphaPits.forEach((item, idx) => {
      const last = groups[groups.length - 1];
      if (!last || last.site !== item.distrik) {
        groups.push({site: item.distrik, startIdx: idx, endIdx: idx});
      } else {
        last.endIdx = idx;
      }
    });

    return {
      type: 'bar',
      data: {
        labels: alphaPits.map((c) => c.pit),
        datasets: [
          {
            label: 'CA vs Boundary (%)',
            data: alphaPits.map((c) => c.ratioPct),
            backgroundColor: alphaPits.map((c) =>
              c.ratioPct > 150 ? '#991b1b' : c.ratioPct > 105 ? '#d97706' : '#0f766e',
            ),
            borderRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          siteBands: {groups},
          refLines: {lines: [{value: 105, color: '#991b1b', label: 'Batas 105%'}]},
          tooltip: {
            callbacks: {
              title: (items: TooltipItem<'bar'>[]) => {
                const idx = items[0].dataIndex;
                const p = alphaPits[idx];
                return `${p.distrik} — ${p.pit}`;
              },
              label: (ctx: TooltipItem<'bar'>) => `CA vs Boundary: ${fmtPct(ctx.raw as number)}`,
            },
          },
        } as Record<string, unknown>,
        scales: {
          x: {grid: {display: false}, ticks: {font: {size: 9}, maxRotation: 55, minRotation: 40}},
          y: {beginAtZero: true, suggestedMax: 520, title: {display: true, text: '%', font: {size: 11}}},
        },
      },
    };
  }, [cas]);

  const rows = useMemo(() => {
    const base = onlyOver ? cas.filter((c) => c.ratioPct > 105) : [...cas];
    base.sort((a, b) => {
      const va = a[sort.key];
      const vb = b[sort.key];
      const cmp = typeof va === 'string' && typeof vb === 'string' ? va.localeCompare(vb) : Number(va) - Number(vb);
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return base;
  }, [cas, onlyOver, sort]);

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key
        ? {key, dir: prev.dir === 'asc' ? 'desc' : 'asc'}
        : {key, dir: key === 'distrik' || key === 'pit' ? 'asc' : 'desc'},
    );
  };

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Distrik',
        'Lokasi (PIT)',
        'CA (Ha)',
        'Boundary (Ha)',
        'CA vs BDY (%)',
        'Over CA (Ha)',
        'Curah Hujan (mm)',
        'Over Volume (m3)',
        'Over Cost ($)',
        'Over Cost (Rp)',
      ],
      rows.map((c) => [
        c.distrik,
        c.pit,
        fmtNum(c.ca, 2),
        fmtNum(c.bdy, 2),
        fmtPct(c.ratioPct),
        fmtNum(c.overCa, 2),
        fmtNum(c.ch, 1),
        fmtNum(c.overVol, 0),
        c.overUsd > 0 ? `$${fmtNum(c.overUsd, 2)}` : '-',
        c.overRp > 0 ? fmtRp(c.overRp) : '-',
      ]),
      'Catchment_Area_Over_Cost.csv',
    );
    onToast('Berhasil mengunduh Catchment_Area_Over_Cost.csv');
  };

  const columns: Array<{key: SortKey; label: string; align?: 'right'}> = [
    {key: 'distrik', label: 'Distrik'},
    {key: 'pit', label: 'Lokasi (PIT)'},
    {key: 'ca', label: 'CA (Ha)', align: 'right'},
    {key: 'bdy', label: 'Boundary (Ha)', align: 'right'},
    {key: 'ratioPct', label: 'CA vs BDY (%)', align: 'right'},
    {key: 'overCa', label: 'Over CA (Ha)', align: 'right'},
    {key: 'ch', label: 'CH (mm)', align: 'right'},
    {key: 'overVol', label: 'Over Vol (m³)', align: 'right'},
    {key: 'overUsd', label: 'Over Cost ($)', align: 'right'},
    {key: 'overRp', label: 'Over Cost (Rp)', align: 'right'},
  ];

  return (
    <div className="space-y-4">
      {/* Parameters Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-navy">
        <span className="font-bold flex items-center gap-2">
          <Sliders className="w-4 h-4 text-tealcorp" />
          Parameter Perhitungan Excel
        </span>
        <div className="flex flex-wrap items-center gap-4 font-semibold tabular-nums">
          <span>
            Cost Dewatering <strong className="text-tealcorp font-mono">{meta.costDewatering ?? 0.105} $/m³</strong>
          </span>
          <span>
            Kurs <strong className="text-tealcorp font-mono">{fmtNum(meta.kurs ?? 18000)} Rp/$</strong>
          </span>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-floodred p-4">
          <div className="text-xs font-semibold text-slate-500">Total Over Cost Pemompaan</div>
          <div className="text-2xl font-extrabold text-floodred mt-1 font-mono tabular-nums">
            {fmtRpShort(totalRp)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums truncate" title={fmtRp(totalRp)}>
            {fmtRp(totalRp)} (${fmtNum(totalUsd, 2)})
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="text-xs font-semibold text-slate-500">Pit Over-CA (&gt;105%)</div>
          <div className="text-2xl font-extrabold text-warnamber mt-1 font-mono tabular-nums">
            {overPits.length} <span className="text-xs font-sans font-medium text-slate-400">/ {cas.length} pit</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {cas.length ? ((overPits.length / cas.length) * 100).toFixed(1) : '0.0'}% melebihi batas 105%
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-navy p-4">
          <div className="text-xs font-semibold text-slate-500">Total Over Catchment Area</div>
          <div className="text-2xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {fmtNum(totalOverCa, 2)} <span className="text-xs font-sans font-medium text-slate-500">Ha</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Akumulasi luasan di atas 105% boundary</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="text-xs font-semibold text-slate-500">Total Over Volume Air</div>
          <div className="text-2xl font-extrabold text-tealcorp mt-1 font-mono tabular-nums">
            {fmtNum(totalOverVol, 0)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Estimasi tambahan air masuk pit</div>
        </div>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">Over Cost Pemompaan per Site (Rp Juta)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Total tambahan biaya pemompaan akibat Catchment Area &gt;105%
          </p>
          <ChartCanvas config={overCostConfig} heightClass="h-[320px]" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">Rasio Catchment Area vs Boundary Pit (%)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Seluruh pit dikelompokkan per site dengan garis batas toleransi 105%
          </p>
          <ChartCanvas config={ratioConfig} heightClass="h-[320px]" />
        </div>
      </div>

      {/* Detail Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-navy">Detail Catchment Area &amp; Over Cost per Pit</h3>
            <p className="text-xs text-slate-500 mt-0.5">Ketuk judul kolom pada tabel untuk mengurutkan</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-floodred cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyOver}
                onChange={(e) => setOnlyOver(e.target.checked)}
                className="rounded text-red-700 focus:ring-0"
              />
              Hanya Over-CA (&gt;105%)
            </label>
            <button
              onClick={handleExport}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-tealcorp" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 -mx-4 px-4">
          {rows.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada data Catchment Area pada filter ini.</div>
          ) : (
            rows.map((c, i) => {
              const isOver = c.ratioPct > 105;
              return (
                <div
                  key={`${c.distrik}-${c.pit}-${i}`}
                  className={`py-3.5 space-y-1.5 ${isOver ? 'bg-red-50/30 -mx-4 px-4' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold text-navy">{c.distrik}</span>
                      <span className="text-slate-300 mx-1.5">·</span>
                      <span className="text-sm font-bold text-slate-900">{c.pit}</span>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-sm font-extrabold ${
                        c.ratioPct > 150 ? 'text-floodred' : isOver ? 'text-warnamber' : 'text-tealcorp'
                      }`}
                    >
                      {fmtPct(c.ratioPct)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 tabular-nums">
                    <div>
                      CA / Bdy: <strong className="font-mono text-navy">{fmtNum(c.ca, 1)}</strong> / {fmtNum(c.bdy, 1)} Ha
                    </div>
                    <div className="text-right">
                      Over CA: <strong className="font-mono text-warnamber">{fmtNum(c.overCa, 2)} Ha</strong>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums pt-0.5">
                    <span className="text-slate-500">
                      CH {fmtNum(c.ch, 1)} mm · Over Vol {fmtNum(c.overVol)} m³
                    </span>
                    <strong className={`font-mono ${c.overRp > 0 ? 'text-floodred' : 'text-slate-400'}`}>
                      {c.overRp > 0 ? fmtRpShort(c.overRp) : '-'}
                    </strong>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block table-scroll">
          <table className="pama-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`cursor-pointer select-none hover:bg-navy-light transition ${
                      col.align === 'right' ? 'text-right' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {sort.key === col.key ? (
                        <span className="text-teal-300">{sort.dir === 'asc' ? '▲' : '▼'}</span>
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-45" />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-6 text-slate-400">
                    Tidak ada data Catchment Area pada filter ini.
                  </td>
                </tr>
              ) : (
                rows.map((c, i) => {
                  const isOver = c.ratioPct > 105;
                  return (
                    <tr key={`${c.distrik}-${c.pit}-${i}`} className={isOver ? 'bg-red-50/35' : ''}>
                      <td className="font-bold text-navy">{c.distrik}</td>
                      <td className="font-semibold">{c.pit}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(c.ca, 2)}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(c.bdy, 2)}</td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          c.ratioPct > 150 ? 'text-floodred' : isOver ? 'text-warnamber' : 'text-tealcorp'
                        }`}
                      >
                        {fmtPct(c.ratioPct)}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums ${
                          c.overCa > 0 ? 'font-semibold text-warnamber' : 'text-slate-400'
                        }`}
                      >
                        {fmtNum(c.overCa, 2)}
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(c.ch, 1)}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(c.overVol, 0)}</td>
                      <td className="text-right font-mono tabular-nums">
                        {c.overUsd > 0 ? `$${fmtNum(c.overUsd, 2)}` : '-'}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          c.overRp > 0 ? 'text-floodred' : 'text-slate-400'
                        }`}
                      >
                        {c.overRp > 0 ? fmtRp(c.overRp) : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
