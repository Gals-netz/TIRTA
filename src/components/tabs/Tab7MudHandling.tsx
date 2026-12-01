import {useMemo, useState} from 'react';
import {FileDown, TrendingDown} from 'lucide-react';
import type {ChartConfiguration} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {
  exportRowsToCSV,
  filterBySite,
  fmtNum,
  fmtPct,
  getEnrichedMudHandling,
} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';

interface Tab7Props {
  appData: DashboardData;
  selectedSite: string;
  onOpenSump: (distrik: string, sump: string) => void;
  onToast: (msg: string) => void;
}

export function Tab7MudHandling({appData, selectedSite, onOpenSump, onToast}: Tab7Props) {
  const [filterMetode, setFilterMetode] = useState('ALL');
  const [onlyUnderPlan, setOnlyUnderPlan] = useState(false);

  const mhs = useMemo(
    () => getEnrichedMudHandling(filterBySite(appData.mudHandling || [], selectedSite), appData),
    [appData, selectedSite],
  );

  const totalMudExisting = mhs.filter((m) => m.isFirstForSump).reduce((a, b) => a + b.mudVolExisting, 0);
  const uniqueSumpCount = mhs.filter((m) => m.isFirstForSump).length;

  const totalPlan = mhs.reduce((a, m) => a + m.volPlan, 0);
  const totalAct = mhs.reduce((a, m) => a + m.volAct, 0);
  const totalAch = totalPlan > 0 ? (totalAct / totalPlan) * 100 : 0;

  const pumping = mhs.filter((m) => m.metode.toLowerCase().includes('pump'));
  const loading = mhs.filter((m) => m.metode.toLowerCase().includes('load'));
  const pPlan = pumping.reduce((a, m) => a + m.volPlan, 0);
  const pAct = pumping.reduce((a, m) => a + m.volAct, 0);
  const lPlan = loading.reduce((a, m) => a + m.volPlan, 0);
  const lAct = loading.reduce((a, m) => a + m.volAct, 0);

  const dists = useMemo(() => Array.from(new Set(mhs.map((m) => m.distrik))).sort(), [mhs]);

  const distPerf = useMemo(
    () =>
      dists.map((d) => {
        const arr = mhs.filter((m) => m.distrik === d);
        const vPlan = arr.reduce((a, b) => a + b.volPlan, 0);
        const vAct = arr.reduce((a, b) => a + b.volAct, 0);
        const avgUa = arr.reduce((a, b) => a + b.uaAct, 0) / arr.length;
        const achPct = vPlan > 0 ? (vAct / vPlan) * 100 : 0;
        const sumpsList = Array.from(new Set(arr.map((x) => x.sump)));
        return {distrik: d, units: arr.length, avgUa, vPlan, vAct, achPct, sumpsList};
      }),
    [dists, mhs],
  );

  const bottom3 = useMemo(
    () => [...distPerf].sort((a, b) => a.achPct - b.achPct || a.avgUa - b.avgUa).slice(0, 3),
    [distPerf],
  );

  const districtChartConfig: ChartConfiguration = useMemo(() => {
    const sumBy = (d: string, methodSub: string, field: 'volPlan' | 'volAct') =>
      Math.round(
        mhs
          .filter((m) => m.distrik === d && m.metode.toLowerCase().includes(methodSub))
          .reduce((a, b) => a + b[field], 0),
      );
    return {
      type: 'bar',
      data: {
        labels: dists,
        datasets: [
          {
            type: 'bar',
            label: 'Mud Pumping Plan',
            data: dists.map((d) => sumBy(d, 'pump', 'volPlan')),
            backgroundColor: '#99f6e4',
            stack: 'plan',
            yAxisID: 'y',
            order: 3,
          },
          {
            type: 'bar',
            label: 'Mud Loading Plan',
            data: dists.map((d) => sumBy(d, 'load', 'volPlan')),
            backgroundColor: '#bae6fd',
            stack: 'plan',
            yAxisID: 'y',
            order: 3,
          },
          {
            type: 'bar',
            label: 'Mud Pumping Actual',
            data: dists.map((d) => sumBy(d, 'pump', 'volAct')),
            backgroundColor: '#0f766e',
            stack: 'act',
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'bar',
            label: 'Mud Loading Actual',
            data: dists.map((d) => sumBy(d, 'load', 'volAct')),
            backgroundColor: '#0f2942',
            stack: 'act',
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: '% Ach Volume',
            data: distPerf.map((d) => Number(d.achPct.toFixed(1))),
            borderColor: '#d97706',
            backgroundColor: '#ffffff',
            pointBorderColor: '#d97706',
            pointBorderWidth: 2,
            pointRadius: 4,
            borderWidth: 2.2,
            tension: 0.15,
            yAxisID: 'yAch',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {position: 'top', labels: {boxWidth: 11, font: {size: 10.5}}},
          tooltip: {
            callbacks: {
              label: (ctx) =>
                ctx.dataset.yAxisID === 'yAch'
                  ? `% Ach Volume: ${fmtPct(ctx.raw as number)}`
                  : `${ctx.dataset.label}: ${fmtNum(ctx.raw as number)} m³`,
            },
          },
        },
        scales: {
          x: {grid: {display: false}, ticks: {font: {size: 10, weight: 'bold'}}},
          y: {beginAtZero: true, position: 'left', title: {display: true, text: 'Volume (m³)', font: {size: 10.5}}},
          yAch: {
            beginAtZero: true,
            max: 115,
            position: 'right',
            grid: {drawOnChartArea: false},
            ticks: {callback: (v) => (Number(v) <= 100 ? `${v}%` : ''), font: {size: 9.5}, color: '#b45309'},
            title: {display: true, text: '% Ach', font: {size: 10.5}, color: '#b45309'},
          },
        },
      },
    };
  }, [dists, distPerf, mhs]);

  const methodChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: ['Mud Pumping', 'Mud Loading'],
        datasets: [
          {label: 'Plan (m³)', data: [Math.round(pPlan), Math.round(lPlan)], backgroundColor: '#cbd5e1', borderRadius: 4},
          {
            label: 'Actual (m³)',
            data: [Math.round(pAct), Math.round(lAct)],
            backgroundColor: ['#0f766e', '#0f2942'],
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {legend: {position: 'top', labels: {font: {size: 10.5}}}},
        scales: {y: {beginAtZero: true, title: {display: true, text: 'm³', font: {size: 10.5}}}},
      },
    }),
    [pPlan, lPlan, pAct, lAct],
  );

  const tableRows = useMemo(
    () =>
      mhs.filter((m) => {
        if (filterMetode !== 'ALL' && m.metode.toLowerCase() !== filterMetode.toLowerCase()) return false;
        if (onlyUnderPlan && !(m.volAct < m.volPlan)) return false;
        return true;
      }),
    [mhs, filterMetode, onlyUnderPlan],
  );

  const sumpUnitCount = useMemo(() => {
    const map: Record<string, number> = {};
    mhs.forEach((m) => {
      map[m.dedupKey] = (map[m.dedupKey] || 0) + 1;
    });
    return map;
  }, [mhs]);

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Distrik',
        'PIT',
        'Nama Sump',
        'Mud Vol Existing (m3)',
        'Sumber Vol',
        'Metode',
        'SN',
        'EGI',
        'PA Plan/Act',
        'UA Plan/Act',
        'Prodty Plan/Act',
        'SG Plan/Act',
        'Vol Plan (m3)',
        'Vol Act (m3)',
        '% Ach',
        'Problem',
      ],
      tableRows.map((m) => {
        const ach = m.volPlan > 0 ? (m.volAct / m.volPlan) * 100 : 0;
        return [
          m.distrik,
          m.pit || '-',
          m.sump,
          fmtNum(m.mudVolExisting),
          m.mudVolSource,
          m.metode,
          m.sn || '-',
          m.egi || '-',
          `${m.paPlan.toFixed(0)}% / ${m.paAct.toFixed(1)}%`,
          `${m.uaPlan.toFixed(0)}% / ${m.uaAct.toFixed(1)}%`,
          `${fmtNum(m.prodPlan)} / ${fmtNum(m.prodAct)}`,
          `${m.sgPlan.toFixed(2)} / ${m.sgAct.toFixed(2)}`,
          fmtNum(m.volPlan),
          fmtNum(m.volAct),
          `${ach.toFixed(1)}%`,
          m.problem || '-',
        ];
      }),
      'Mud_Handling_Performance.csv',
    );
    onToast('Berhasil mengunduh Mud_Handling_Performance.csv');
  };

  return (
    <div className="space-y-4">
      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-navy p-4">
          <div className="text-xs font-semibold text-slate-500">Mud Vol Existing (Dedup 1x/Sump)</div>
          <div className="text-2xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {fmtNum(totalMudExisting)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {uniqueSumpCount} sump unik · {mhs.length} unit aktif
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="text-xs font-semibold text-slate-500">Total Mud Handling Actual</div>
          <div
            className={`text-2xl font-extrabold mt-1 font-mono tabular-nums ${
              totalAct < totalPlan ? 'text-warnamber' : 'text-tealcorp'
            }`}
          >
            {fmtNum(totalAct)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Plan <strong className="font-mono">{fmtNum(totalPlan)}</strong> · Ach{' '}
            <strong className="font-mono">{totalAch.toFixed(1)}%</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="text-xs font-semibold text-slate-500">Mud Pumping ({pumping.length} Unit)</div>
          <div className="text-2xl font-extrabold text-tealcorp mt-1 font-mono tabular-nums">
            {fmtNum(pAct)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Plan {fmtNum(pPlan)} · Ach <strong className="font-mono">{pPlan > 0 ? ((pAct / pPlan) * 100).toFixed(1) : '0.0'}%</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-sky-600 p-4">
          <div className="text-xs font-semibold text-slate-500">Mud Loading ({loading.length} Unit)</div>
          <div className="text-2xl font-extrabold text-sky-700 mt-1 font-mono tabular-nums">
            {fmtNum(lAct)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Plan {fmtNum(lPlan)} · Ach <strong className="font-mono">{lPlan > 0 ? ((lAct / lPlan) * 100).toFixed(1) : '0.0'}%</strong>
          </div>
        </div>
      </div>

      {/* Bottom 3 Mud Performance */}
      <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs font-bold text-warnamber flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4" />
              Bottom 3 Mud Performance per Distrik
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Capaian volume (% Ach) terendah · Ketuk kartu untuk detail unit &amp; sump
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {bottom3.map((b, i) => (
            <button
              key={b.distrik}
              type="button"
              onClick={() => onOpenSump(b.distrik, b.sumpsList[0] || '')}
              className="rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 p-3.5 text-left transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-floodred">#{i + 1} {b.distrik}</span>
                  <span className="text-xs text-slate-500 ml-2">
                    {b.units} unit · UA {fmtPct(b.avgUa)}
                  </span>
                </div>
                <span className="text-lg font-extrabold text-floodred font-mono tabular-nums">
                  {fmtPct(b.achPct)}
                </span>
              </div>
              <div className="text-xs text-slate-700 mt-1.5 font-mono tabular-nums">
                Act <strong>{fmtNum(b.vAct)} m³</strong> / Plan {fmtNum(b.vPlan)} m³
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">Sump: {b.sumpsList.join(', ')}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">Volume Mud Handling Actual vs Plan &amp; % Ach</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Perbandingan volume Mud Pumping dan Mud Loading beserta % Achievement per distrik
          </p>
          <ChartCanvas config={districtChartConfig} heightClass="h-[310px]" />
        </div>
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">Ringkasan per Metode Handling</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">Mud Pumping vs Mud Loading (Plan vs Actual)</p>
          <ChartCanvas config={methodChartConfig} heightClass="h-[310px]" />
        </div>
      </div>

      {/* Detail Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-navy">Detail Performa Mud Handling ({tableRows.length})</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mud Volume Existing disinkronkan otomatis ke Sump Performance (dedup 1x/sump)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              value={filterMetode}
              onChange={(e) => setFilterMetode(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-3 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua Metode</option>
              <option value="Mud Pumping">Mud Pumping</option>
              <option value="Mud Loading">Mud Loading</option>
            </select>
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyUnderPlan}
                onChange={(e) => setOnlyUnderPlan(e.target.checked)}
                className="rounded text-amber-600 focus:ring-0"
              />
              Actual &lt; Plan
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
          {tableRows.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada unit Mud Handling sesuai filter.</div>
          ) : (
            tableRows.map((m, i) => {
              const ach = m.volPlan > 0 ? (m.volAct / m.volPlan) * 100 : 0;
              const isUnder = m.volAct < m.volPlan;
              return (
                <div
                  key={`${m.sn}-${i}`}
                  onClick={() => onOpenSump(m.distrik, m.sump)}
                  className={`py-3.5 space-y-1.5 cursor-pointer active:bg-slate-50 ${
                    isUnder ? 'bg-amber-50/40 -mx-4 px-4' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-navy">{m.sn}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-bold text-slate-700">{m.distrik}</span>
                        <span className="text-[11px] font-semibold text-tealcorp">{m.metode}</span>
                      </div>
                      <div className="text-xs font-semibold text-navy mt-0.5">{m.sump} ({m.egi})</div>
                    </div>
                    <span className={`font-mono tabular-nums text-sm font-extrabold ${isUnder ? 'text-floodred' : 'text-tealcorp'}`}>
                      {ach.toFixed(1)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Vol Act / Plan</span>
                      <strong className={`font-mono ${isUnder ? 'text-floodred' : 'text-tealcorp'}`}>
                        {fmtNum(m.volAct)}
                      </strong>
                      <span className="text-slate-400 font-mono"> / {fmtNum(m.volPlan)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">PA / UA Act</span>
                      <span className="font-mono">{m.paAct.toFixed(0)}% / {m.uaAct.toFixed(0)}%</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Mud Vol Existing</span>
                      <span className="font-mono text-navy">{fmtNum(m.mudVolExisting)}</span>
                    </div>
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
                <th>Distrik</th>
                <th>PIT</th>
                <th>Nama Sump</th>
                <th className="text-right">Mud Vol Existing (m³)</th>
                <th>Metode</th>
                <th>SN</th>
                <th>EGI</th>
                <th className="text-right">PA Plan/Act</th>
                <th className="text-right">UA Plan/Act</th>
                <th className="text-right">Prodty Plan/Act</th>
                <th className="text-right">SG Plan/Act</th>
                <th className="text-right">Vol Plan (m³)</th>
                <th className="text-right">Vol Act (m³)</th>
                <th className="text-right">% Ach</th>
                <th>Problem</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="text-center py-6 text-slate-400">
                    Tidak ada unit Mud Handling sesuai filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((m, i) => {
                  const ach = m.volPlan > 0 ? (m.volAct / m.volPlan) * 100 : 0;
                  const isUnder = m.volAct < m.volPlan;
                  const isPumping = m.metode.toLowerCase().includes('pump');
                  const shared = sumpUnitCount[m.dedupKey] > 1;
                  return (
                    <tr key={`${m.sn}-${i}`} className={isUnder ? 'bg-amber-50/55' : ''}>
                      <td className="font-bold text-navy">{m.distrik}</td>
                      <td>{m.pit || '-'}</td>
                      <td
                        onClick={() => onOpenSump(m.distrik, m.sump)}
                        className="font-semibold text-navy cursor-pointer underline decoration-dotted underline-offset-2"
                      >
                        {m.sump}
                      </td>
                      <td className="text-right font-mono tabular-nums">
                        <div className={`font-semibold ${!m.isFirstForSump ? 'text-slate-400' : 'text-navy'}`}>
                          {fmtNum(m.mudVolExisting)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {m.mudVolSource === 'Sump Performance' ? 'Sync SP' : 'Manual'}
                          {shared ? ` · ${m.isFirstForSump ? '1x Dedup' : 'Shared'}` : ''}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`text-xs font-bold whitespace-nowrap ${
                            isPumping ? 'text-tealcorp' : 'text-navy'
                          }`}
                        >
                          {m.metode}
                        </span>
                      </td>
                      <td className="font-mono font-semibold">{m.sn || '-'}</td>
                      <td className="font-mono text-[11px]">{m.egi || '-'}</td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {m.paPlan.toFixed(0)}% /{' '}
                        <strong className={m.paAct < m.paPlan ? 'text-floodred' : 'text-tealcorp'}>
                          {m.paAct.toFixed(1)}%
                        </strong>
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {m.uaPlan.toFixed(0)}% /{' '}
                        <strong className={m.uaAct < m.uaPlan ? 'text-warnamber' : 'text-tealcorp'}>
                          {m.uaAct.toFixed(1)}%
                        </strong>
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {fmtNum(m.prodPlan)} /{' '}
                        <strong className={m.prodAct < m.prodPlan ? 'text-warnamber' : 'text-tealcorp'}>
                          {fmtNum(m.prodAct)}
                        </strong>
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {m.sgPlan.toFixed(2)} / <strong>{m.sgAct.toFixed(2)}</strong>
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(m.volPlan)}</td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          isUnder ? 'text-floodred bg-red-100/50' : 'text-tealcorp'
                        }`}
                      >
                        {fmtNum(m.volAct)}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          isUnder ? 'text-floodred' : 'text-tealcorp'
                        }`}
                      >
                        {ach.toFixed(1)}%
                      </td>
                      <td className="text-[11px] text-slate-600">{m.problem || '-'}</td>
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
