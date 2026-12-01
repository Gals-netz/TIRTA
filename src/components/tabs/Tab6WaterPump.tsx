import {useMemo, useState} from 'react';
import {FileDown, Search, TrendingDown, TrendingUp} from 'lucide-react';
import type {ChartConfiguration} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {
  exportRowsToCSV,
  filterBySite,
  fmtNum,
  fmtPct,
  getDistrictHydroStats,
  getSumpLookup,
  normKey,
} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';
import {SumpStatusLabel} from '../StatusText';

interface Tab6Props {
  appData: DashboardData;
  selectedSite: string;
  onOpenSump: (distrik: string, sump: string) => void;
  onOpenDistrictHydro: (distrik: string) => void;
  onToast: (msg: string) => void;
}

export function Tab6WaterPump({
  appData,
  selectedSite,
  onOpenSump,
  onOpenDistrictHydro,
  onToast,
}: Tab6Props) {
  const [metricMode, setMetricMode] = useState<'BOTH' | 'UA' | 'PA'>('BOTH');
  const [search, setSearch] = useState('');
  const [filterEgi, setFilterEgi] = useState('ALL');
  const [filterSistem, setFilterSistem] = useState('ALL');
  const [onlyProblemSump, setOnlyProblemSump] = useState(false);

  const wps = useMemo(() => filterBySite(appData.waterPump || [], selectedSite), [appData.waterPump, selectedSite]);
  const spMap = useMemo(() => getSumpLookup(appData), [appData]);
  const hydroMap = useMemo(() => getDistrictHydroStats(appData), [appData]);

  const egis = useMemo(
    () => Array.from(new Set((appData.waterPump || []).map((w) => w.egi).filter(Boolean))).sort(),
    [appData.waterPump],
  );
  const sistems = useMemo(
    () => Array.from(new Set((appData.waterPump || []).map((w) => w.sistem).filter(Boolean))).sort(),
    [appData.waterPump],
  );

  const distStats = useMemo(() => {
    const dists = Array.from(new Set(wps.map((w) => w.distrik))).sort();
    return dists.map((d) => {
      const arr = wps.filter((w) => w.distrik === d);
      const h = hydroMap[d] || {totalVolAir: 0, avgCh: 0};
      return {
        distrik: d,
        count: arr.length,
        avgPa: arr.reduce((a, b) => a + b.paAct, 0) / arr.length,
        avgUa: arr.reduce((a, b) => a + b.uaAct, 0) / arr.length,
        volPlan: arr.reduce((a, b) => a + b.volPlan, 0),
        volAct: arr.reduce((a, b) => a + b.volAct, 0),
        totalVolAir: h.totalVolAir,
        avgCh: h.avgCh,
      };
    });
  }, [wps, hydroMap]);

  const top3 = useMemo(() => [...distStats].sort((a, b) => b.avgUa - a.avgUa).slice(0, 3), [distStats]);
  const bot3 = useMemo(() => [...distStats].sort((a, b) => a.avgUa - b.avgUa).slice(0, 3), [distStats]);

  const paUaConfig: ChartConfiguration = useMemo(() => {
    const ds: ChartConfiguration['data']['datasets'] = [];
    const refLines: Array<{value: number; color: string; label: string}> = [];
    if (metricMode === 'BOTH' || metricMode === 'PA') {
      ds.push({
        label: 'PA Actual (%)',
        data: distStats.map((d) => Number(d.avgPa.toFixed(1))),
        backgroundColor: '#0f2942',
        borderRadius: 4,
      });
      refLines.push({value: 85, color: '#0f766e', label: 'Target PA 85%'});
    }
    if (metricMode === 'BOTH' || metricMode === 'UA') {
      ds.push({
        label: 'UA Actual (%)',
        data: distStats.map((d) => Number(d.avgUa.toFixed(1))),
        backgroundColor: '#0f766e',
        borderRadius: 4,
      });
      refLines.push({value: 50, color: '#d97706', label: 'Target UA 50%'});
    }
    return {
      type: 'bar',
      data: {labels: distStats.map((d) => d.distrik), datasets: ds},
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {position: 'top', labels: {font: {size: 11}}},
          refLines: {lines: refLines},
        } as Record<string, unknown>,
        scales: {y: {beginAtZero: true, max: 110, title: {display: true, text: '%', font: {size: 11}}}},
      },
    };
  }, [distStats, metricMode]);

  const volConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: distStats.map((d) => d.distrik),
        datasets: [
          {
            label: 'Volume Plan (m³)',
            data: distStats.map((d) => Math.round(d.volPlan)),
            backgroundColor: '#cbd5e1',
            borderRadius: 4,
          },
          {
            label: 'Volume Actual (m³)',
            data: distStats.map((d) => Math.round(d.volAct)),
            backgroundColor: '#0f766e',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {legend: {position: 'top', labels: {font: {size: 11}}}},
        scales: {y: {beginAtZero: true, title: {display: true, text: 'm³', font: {size: 11}}}},
      },
    }),
    [distStats],
  );

  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wps.filter((w) => {
      const sp = spMap.get(normKey(w.distrik, w.sump));
      const st = sp ? sp.status : 'AMAN';
      if (filterEgi !== 'ALL' && w.egi !== filterEgi) return false;
      if (filterSistem !== 'ALL' && w.sistem !== filterSistem) return false;
      if (onlyProblemSump && st !== 'FLOOD' && st !== 'TIDAK AMAN') return false;
      if (q) {
        const hay = `${w.distrik} ${w.pit} ${w.sump} ${w.sn} ${w.egi} ${w.sistem} ${w.problem}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [wps, spMap, filterEgi, filterSistem, onlyProblemSump, search]);

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Distrik',
        'PIT',
        'Nama Sump',
        'Status Sump',
        'Sistem',
        'Line',
        'SN',
        'EGI',
        'PA Line Plan/Act',
        'UA Line Plan/Act',
        'Debit Plan/Act',
        'Vol Plan (m3)',
        'Vol Act (m3)',
        '% Ach',
        'Problem',
      ],
      tableRows.map((w) => {
        const sp = spMap.get(normKey(w.distrik, w.sump));
        const ach = w.volPlan > 0 ? (w.volAct / w.volPlan) * 100 : 0;
        return [
          w.distrik,
          w.pit || '-',
          w.sump,
          sp ? sp.status : '-',
          w.sistem || '-',
          w.line || '-',
          w.sn || '-',
          w.egi || '-',
          `${w.paPlan.toFixed(0)}% / ${w.paAct.toFixed(1)}%`,
          `${w.uaPlan.toFixed(0)}% / ${w.uaAct.toFixed(1)}%`,
          `${fmtNum(w.debitPlan)} / ${fmtNum(w.debitAct)}`,
          fmtNum(w.volPlan),
          fmtNum(w.volAct),
          `${ach.toFixed(1)}%`,
          w.problem || '-',
        ];
      }),
      'Water_Pump_Performance.csv',
    );
    onToast('Berhasil mengunduh Water_Pump_Performance.csv');
  };

  return (
    <div className="space-y-4">
      {/* Top 3 & Bottom 3 UA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold text-tealcorp flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              Top 3 Rata-rata UA per Distrik
            </h3>
            <span className="text-[11px] text-slate-400">Ketuk untuk rincian sump</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {top3.map((d, i) => (
              <button
                key={d.distrik}
                type="button"
                onClick={() => onOpenDistrictHydro(d.distrik)}
                className="rounded-xl border border-teal-200 bg-teal-50/50 hover:bg-teal-50 p-3 text-left transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-tealcorp">#{i + 1} {d.distrik}</span>
                  <span className="text-[11px] text-slate-500">{d.count} line</span>
                </div>
                <div className="text-xl font-extrabold text-navy font-mono tabular-nums mt-1">
                  {fmtPct(d.avgUa)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">PA {fmtPct(d.avgPa)}</div>
                <div className="mt-2 pt-2 border-t border-teal-200/70 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vol. Air</span>
                    <strong className="font-mono text-navy">{fmtNum(d.totalVolAir)} m³</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">CH Avg</span>
                    <strong className="font-mono text-sky-700">{fmtNum(d.avgCh, 1)} mm</strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold text-warnamber flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4" />
              Bottom 3 Rata-rata UA per Distrik
            </h3>
            <span className="text-[11px] text-slate-400">Ketuk untuk rincian sump</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {bot3.map((d, i) => (
              <button
                key={d.distrik}
                type="button"
                onClick={() => onOpenDistrictHydro(d.distrik)}
                className="rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 p-3 text-left transition"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-800">#{i + 1} {d.distrik}</span>
                  <span className="text-[11px] text-slate-500">{d.count} line</span>
                </div>
                <div className="text-xl font-extrabold text-floodred font-mono tabular-nums mt-1">
                  {fmtPct(d.avgUa)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">PA {fmtPct(d.avgPa)}</div>
                <div className="mt-2 pt-2 border-t border-amber-200/70 text-[11px] space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vol. Air</span>
                    <strong className="font-mono text-navy">{fmtNum(d.totalVolAir)} m³</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">CH Avg</span>
                    <strong className="font-mono text-sky-700">{fmtNum(d.avgCh, 1)} mm</strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-sm font-bold text-navy">Rata-rata PA &amp; UA Water Pump per Distrik (%)</h3>
              <p className="text-xs text-slate-500 mt-0.5">Garis target: PA = 85% &amp; UA = 50%</p>
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-xl text-xs font-semibold no-print">
              {(['BOTH', 'UA', 'PA'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetricMode(m)}
                  className={`min-h-[36px] px-3 rounded-lg transition whitespace-nowrap ${
                    metricMode === m ? 'bg-navy text-white shadow-2xs' : 'text-slate-600 hover:text-navy'
                  }`}
                >
                  {m === 'BOTH' ? 'PA & UA' : m}
                </button>
              ))}
            </div>
          </div>
          <ChartCanvas config={paUaConfig} heightClass="h-[300px]" />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">Volume Pemompaan Actual vs Plan per Distrik (m³)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">Akumulasi volume seluruh line pompa aktif</p>
          <ChartCanvas config={volConfig} heightClass="h-[300px]" />
        </div>
      </div>

      {/* Detail Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-navy">Detail Performa Water Pump per Line ({tableRows.length})</h3>
          <div className="flex flex-wrap items-center gap-2 no-print w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari sump, SN, pit..."
                className="w-full md:w-48 min-h-[40px] text-xs border border-slate-300 rounded-xl pl-8 pr-3 focus:outline-none focus:border-tealcorp"
              />
            </div>
            <select
              value={filterEgi}
              onChange={(e) => setFilterEgi(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-2.5 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua EGI</option>
              {egis.map((e) => (
                <option key={e} value={e}>{e}</option>
              ))}
            </select>
            <select
              value={filterSistem}
              onChange={(e) => setFilterSistem(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-2.5 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua Sistem</option>
              {sistems.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-floodred cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyProblemSump}
                onChange={(e) => setOnlyProblemSump(e.target.checked)}
                className="rounded text-red-700 focus:ring-0"
              />
              Sump Bermasalah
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
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada unit Water Pump sesuai filter.</div>
          ) : (
            tableRows.map((w, i) => {
              const sp = spMap.get(normKey(w.distrik, w.sump));
              const st = sp ? sp.status : '-';
              const ach = w.volPlan > 0 ? (w.volAct / w.volPlan) * 100 : 0;
              return (
                <div
                  key={`${w.sn}-${i}`}
                  onClick={() => onOpenSump(w.distrik, w.sump)}
                  className={`py-3.5 space-y-1.5 cursor-pointer active:bg-slate-50 ${
                    st === 'FLOOD' ? 'bg-red-50/35 -mx-4 px-4' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-navy">{w.sn}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-bold text-slate-700">{w.distrik}</span>
                        <span className="text-[11px] text-slate-500">Line {w.line || '-'} ({w.egi})</span>
                      </div>
                      <div className="text-xs font-semibold text-navy truncate mt-0.5">{w.sump}</div>
                    </div>
                    <SumpStatusLabel status={st} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums pt-0.5">
                    <div>
                      <span className="text-[10px] text-slate-400 block">PA Plan/Act</span>
                      <span className="font-mono">
                        {w.paPlan.toFixed(0)}/
                        <strong className={w.paAct < w.paPlan ? 'text-floodred' : 'text-tealcorp'}>
                          {w.paAct.toFixed(1)}%
                        </strong>
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">UA Plan/Act</span>
                      <span className="font-mono">
                        {w.uaPlan.toFixed(0)}/
                        <strong className={w.uaAct < w.uaPlan ? 'text-warnamber' : 'text-tealcorp'}>
                          {w.uaAct.toFixed(1)}%
                        </strong>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Vol Act (%Ach)</span>
                      <strong className={`font-mono ${ach < 100 ? 'text-warnamber' : 'text-tealcorp'}`}>
                        {fmtNum(w.volAct)} ({ach.toFixed(0)}%)
                      </strong>
                    </div>
                  </div>
                  {w.problem && <div className="text-[11px] text-floodred">Problem: {w.problem}</div>}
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
                <th>Status Sump</th>
                <th>Sistem</th>
                <th className="text-center">Line</th>
                <th>SN</th>
                <th>EGI</th>
                <th className="text-right">PA Line Plan/Act</th>
                <th className="text-right">UA Line Plan/Act</th>
                <th className="text-right">Debit Plan/Act</th>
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
                    Tidak ada unit Water Pump sesuai filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((w, i) => {
                  const sp = spMap.get(normKey(w.distrik, w.sump));
                  const st = sp ? sp.status : '-';
                  const ach = w.volPlan > 0 ? (w.volAct / w.volPlan) * 100 : 0;
                  return (
                    <tr
                      key={`${w.sn}-${i}`}
                      className={
                        st === 'FLOOD' ? 'bg-red-50/35' : st === 'TIDAK AMAN' ? 'bg-amber-50/25' : ''
                      }
                    >
                      <td className="font-bold text-navy">{w.distrik}</td>
                      <td>{w.pit || '-'}</td>
                      <td
                        onClick={() => onOpenSump(w.distrik, w.sump)}
                        className="font-semibold text-navy cursor-pointer underline decoration-dotted underline-offset-2"
                      >
                        {w.sump}
                      </td>
                      <td><SumpStatusLabel status={st} /></td>
                      <td className="text-[11px]">{w.sistem || '-'}</td>
                      <td className="text-center font-mono tabular-nums">{w.line || '-'}</td>
                      <td className="font-mono font-semibold">{w.sn || '-'}</td>
                      <td className="font-mono text-[11px]">{w.egi || '-'}</td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {w.paPlan.toFixed(0)}% /{' '}
                        <strong className={w.paAct < w.paPlan ? 'text-floodred' : 'text-tealcorp'}>
                          {w.paAct.toFixed(1)}%
                        </strong>
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {w.uaPlan.toFixed(0)}% /{' '}
                        <strong className={w.uaAct < w.uaPlan ? 'text-warnamber' : 'text-tealcorp'}>
                          {w.uaAct.toFixed(1)}%
                        </strong>
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        {fmtNum(w.debitPlan)} / <strong>{fmtNum(w.debitAct)}</strong>
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(w.volPlan)}</td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          w.volAct < w.volPlan ? 'text-warnamber' : 'text-tealcorp'
                        }`}
                      >
                        {fmtNum(w.volAct)}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums font-bold ${
                          ach < 100 ? 'text-warnamber' : 'text-tealcorp'
                        }`}
                      >
                        {ach.toFixed(1)}%
                      </td>
                      <td className="text-[11px] text-slate-600">{w.problem || '-'}</td>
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
