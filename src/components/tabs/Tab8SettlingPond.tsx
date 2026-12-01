import {useMemo, useState} from 'react';
import {CheckCircle2, ClipboardList, FileDown, Search} from 'lucide-react';
import type {ChartConfiguration, TooltipItem} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {exportRowsToCSV, filterBySite, fmtNum, fmtPct} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';

interface Tab8Props {
  appData: DashboardData;
  selectedSite: string;
  onToast: (msg: string) => void;
}

export function Tab8SettlingPond({appData, selectedSite, onToast}: Tab8Props) {
  const [search, setSearch] = useState('');
  const [onlyMaint, setOnlyMaint] = useState(false);

  const allSp = appData.settlingPond || [];
  const rows = useMemo(() => filterBySite(allSp, selectedSite), [allSp, selectedSite]);

  const opSites = useMemo(
    () => Array.from(new Set((appData.sump || []).map((s) => s.distrik))).sort(),
    [appData.sump],
  );
  const spSitesSet = useMemo(() => new Set(allSp.map((x) => x.distrik)), [allSp]);
  const submitted = opSites.filter((s) => spSitesSet.has(s));
  const missing = opSites.filter((s) => !spSitesSet.has(s));
  const compPct = opSites.length ? Math.round((submitted.length / opSites.length) * 100) : 0;

  const totKap = rows.reduce((a, b) => a + (b.kapasitas || 0), 0);
  const totMud = rows.reduce((a, b) => a + (b.volMud || 0), 0);
  const totSisa = rows.reduce((a, b) => a + (b.sisaKaps || 0), 0);
  const avgSisaPct = rows.length ? rows.reduce((a, b) => a + (b.sisaPct || 0), 0) / rows.length : 0;
  const maintList = rows.filter((r) => (r.catatan && r.catatan.trim() !== '') || r.sisaPct < 50);

  const isSingle = selectedSite !== 'ALL';

  const buckets = useMemo(() => {
    if (isSingle) {
      return rows.map((r) => ({
        label: r.lokasi,
        minPct: r.sisaPct,
        volMud: r.volMud,
        sisaKaps: r.sisaKaps,
      }));
    }
    const sites = Array.from(new Set(rows.map((r) => r.distrik))).sort();
    return sites.map((st) => {
      const ss = rows.filter((x) => x.distrik === st);
      return {
        label: st,
        minPct: Math.min(...ss.map((x) => x.sisaPct)),
        volMud: ss.reduce((a, b) => a + b.volMud, 0),
        sisaKaps: ss.reduce((a, b) => a + b.sisaKaps, 0),
      };
    });
  }, [isSingle, rows]);

  const sisaPctConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            label: 'Sisa Kapasitas (%)',
            data: buckets.map((b) => Number(b.minPct.toFixed(1))),
            backgroundColor: buckets.map((b) =>
              b.minPct < 30 ? '#991b1b' : b.minPct < 50 ? '#d97706' : '#0f766e',
            ),
            borderRadius: 4,
            maxBarThickness: 54,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          refLines: {
            lines: [
              {value: 50, color: '#d97706', label: 'Perhatian 50%'},
              {value: 30, color: '#991b1b', label: 'Kritis 30%'},
            ],
          },
          barValueLabels: {
            enabled: true,
            labels: buckets.map((b) => `${b.minPct.toFixed(1).replace('.', ',')}%`),
          },
          tooltip: {callbacks: {label: (ctx: TooltipItem<'bar'>) => `Sisa Kapasitas: ${fmtPct(ctx.raw as number)}`}},
        } as Record<string, unknown>,
        scales: {
          x: {grid: {display: false}, ticks: {font: {size: 10, weight: 'bold'}}},
          y: {
            beginAtZero: true,
            max: 112,
            ticks: {callback: (v) => (Number(v) <= 100 ? `${v}%` : ''), font: {size: 9.5}},
          },
        },
      },
    }),
    [buckets],
  );

  const volConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            label: 'Volume Lumpur (m³)',
            data: buckets.map((b) => Math.round(b.volMud)),
            backgroundColor: '#b45309',
            borderRadius: 2,
          },
          {
            label: 'Sisa Kapasitas (m³)',
            data: buckets.map((b) => Math.round(b.sisaKaps)),
            backgroundColor: '#0f766e',
            borderRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {legend: {position: 'top', labels: {boxWidth: 11, font: {size: 10.5}}}},
        scales: {
          x: {stacked: true, grid: {display: false}, ticks: {font: {size: 10, weight: 'bold'}}},
          y: {stacked: true, beginAtZero: true, title: {display: true, text: 'm³', font: {size: 10.5}}},
        },
      },
    }),
    [buckets],
  );

  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const isMaint = (r.catatan && r.catatan.trim() !== '') || r.sisaPct < 50;
      if (onlyMaint && !isMaint) return false;
      if (q) {
        const hay = `${r.distrik} ${r.lokasi} ${r.catatan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, onlyMaint]);

  const handleExport = () => {
    exportRowsToCSV(
      ['Distrik', 'Lokasi (PIT)', 'Kapasitas (m3)', 'Volume Lumpur (m3)', 'Sisa Kapasitas (m3)', 'Sisa (%)', 'Status', 'Catatan'],
      tableRows.map((r) => {
        const isCrit = r.sisaPct < 30;
        const isWarn = r.sisaPct >= 30 && r.sisaPct < 50;
        const hasNote = r.catatan && r.catatan.trim() !== '';
        const status = isCrit ? 'KRITIS' : isWarn || hasNote ? 'PERHATIAN' : 'AMAN';
        return [
          r.distrik,
          r.lokasi,
          fmtNum(r.kapasitas),
          fmtNum(r.volMud),
          fmtNum(r.sisaKaps),
          fmtPct(r.sisaPct),
          status,
          r.catatan || '-',
        ];
      }),
      'Settling_Pond.csv',
    );
    onToast('Berhasil mengunduh Settling_Pond.csv');
  };

  return (
    <div className="space-y-4">
      {/* Compliance Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          missing.length ? 'border-amber-200 bg-amber-50/70' : 'border-teal-200 bg-teal-50/70'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`p-2 rounded-xl shrink-0 ${
              missing.length ? 'bg-amber-200/70 text-amber-800' : 'bg-teal-200/70 text-tealcorp'
            }`}
          >
            {missing.length ? <ClipboardList className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div>
            <div className={`text-sm font-bold ${missing.length ? 'text-amber-950' : 'text-teal-950'}`}>
              Kepatuhan Input Settling Pond: {submitted.length} dari {opSites.length} Site ({compPct}%)
            </div>
            <div className="text-xs text-slate-700 mt-1">
              <strong className="text-tealcorp">Sudah Input ({submitted.length}):</strong> {submitted.join(', ') || '-'}
            </div>
            {missing.length > 0 && (
              <div className="text-xs text-floodred mt-0.5">
                <strong>Belum Input ({missing.length}):</strong> {missing.join(', ')}
              </div>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500 font-medium">Total Pond</div>
          <div className="text-2xl font-extrabold text-navy font-mono tabular-nums">
            {rows.length} <span className="text-xs font-sans font-normal text-slate-500">Pond</span>
          </div>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-navy p-4">
          <div className="text-xs font-semibold text-slate-500">Total Kapasitas Pond</div>
          <div className="text-2xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {fmtNum(totKap)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {rows.length} pond di {new Set(rows.map((r) => r.distrik)).size} site
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="text-xs font-semibold text-slate-500">Total Volume Lumpur</div>
          <div className="text-2xl font-extrabold text-warnamber mt-1 font-mono tabular-nums">
            {fmtNum(totMud)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {totKap > 0 ? ((totMud / totKap) * 100).toFixed(1) : '0.0'}% dari kapasitas
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="text-xs font-semibold text-slate-500">Total Sisa Kapasitas</div>
          <div className="text-2xl font-extrabold text-tealcorp mt-1 font-mono tabular-nums">
            {fmtNum(totSisa)} <span className="text-xs font-sans font-medium text-slate-500">m³</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            Rata-rata sisa <strong className="font-mono text-navy">{fmtPct(avgSisaPct)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-floodred p-4">
          <div className="text-xs font-semibold text-slate-500">Perlu Maintenance / &lt;50%</div>
          <div className={`text-2xl font-extrabold mt-1 font-mono tabular-nums ${maintList.length ? 'text-floodred' : 'text-tealcorp'}`}>
            {maintList.length} <span className="text-xs font-sans font-medium text-slate-500">Pond</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {maintList.length
              ? maintList.map((m) => `${m.distrik}-${m.lokasi}`).slice(0, 3).join(', ')
              : 'Seluruh pond aman'}
          </div>
        </div>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">
            {isSingle ? `Sisa Kapasitas Settling Pond — ${selectedSite} (%)` : 'Sisa Kapasitas Minimal Settling Pond per Site (%)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Garis batas perhatian 50% &amp; kritis 30%
          </p>
          <ChartCanvas config={sisaPctConfig} heightClass="h-[295px]" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">
            {isSingle ? `Komposisi Sisa vs Lumpur — ${selectedSite} (m³)` : 'Komposisi Sisa Kapasitas vs Volume Lumpur (m³)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Perbandingan total volume lumpur dan sisa kapasitas settling pond
          </p>
          <ChartCanvas config={volConfig} heightClass="h-[295px]" />
        </div>
      </div>

      {/* Detail Table & Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-navy">Detail Settling Pond ({tableRows.length})</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitoring kapasitas, lumpur, sisa kapasitas, dan catatan maintenance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari site, lokasi..."
                className="w-full md:w-44 min-h-[40px] text-xs border border-slate-300 rounded-xl pl-8 pr-3 focus:outline-none focus:border-tealcorp"
              />
            </div>
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-floodred cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyMaint}
                onChange={(e) => setOnlyMaint(e.target.checked)}
                className="rounded text-red-700 focus:ring-0"
              />
              Maintenance / &lt;50%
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
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada data Settling Pond sesuai filter.</div>
          ) : (
            tableRows.map((r, i) => {
              const isCrit = r.sisaPct < 30;
              const isWarn = r.sisaPct >= 30 && r.sisaPct < 50;
              const hasNote = r.catatan && r.catatan.trim() !== '';
              const statusTxt = isCrit ? 'KRITIS' : isWarn || hasNote ? 'PERHATIAN' : 'AMAN';
              return (
                <div
                  key={`${r.distrik}-${r.lokasi}-${i}`}
                  className={`py-3.5 space-y-1.5 ${
                    isCrit ? 'bg-red-50/40 -mx-4 px-4' : isWarn || hasNote ? 'bg-amber-50/35 -mx-4 px-4' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold text-navy">{r.distrik}</span>
                      <span className="text-slate-300 mx-1.5">·</span>
                      <span className="text-sm font-bold text-slate-900">{r.lokasi}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        isCrit
                          ? 'bg-floodred text-white'
                          : isWarn || hasNote
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-tealcorp'
                      }`}
                    >
                      {statusTxt}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Kapasitas</span>
                      <strong className="font-mono text-navy">{fmtNum(r.kapasitas)}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Lumpur</span>
                      <strong className="font-mono text-amber-800">{fmtNum(r.volMud)}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Sisa ({fmtPct(r.sisaPct)})</span>
                      <strong className={`font-mono ${isCrit ? 'text-floodred' : isWarn ? 'text-warnamber' : 'text-tealcorp'}`}>
                        {fmtNum(r.sisaKaps)}
                      </strong>
                    </div>
                  </div>
                  {hasNote && <div className="text-xs font-bold text-floodred">Catatan: {r.catatan}</div>}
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
                <th>Lokasi (PIT)</th>
                <th className="text-right">Kapasitas (m³)</th>
                <th className="text-right">Volume Lumpur (m³)</th>
                <th className="text-right">Sisa Kapasitas (m³)</th>
                <th className="text-right">Sisa (%)</th>
                <th>Status</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-6 text-slate-400">
                    Tidak ada data Settling Pond sesuai filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((r, i) => {
                  const isCrit = r.sisaPct < 30;
                  const isWarn = r.sisaPct >= 30 && r.sisaPct < 50;
                  const hasNote = r.catatan && r.catatan.trim() !== '';
                  return (
                    <tr
                      key={`${r.distrik}-${r.lokasi}-${i}`}
                      className={isCrit ? 'bg-red-50/45' : isWarn || hasNote ? 'bg-amber-50/40' : ''}
                    >
                      <td className="font-bold text-navy">{r.distrik}</td>
                      <td className="font-semibold text-navy">{r.lokasi}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(r.kapasitas)}</td>
                      <td className="text-right font-mono tabular-nums font-semibold text-amber-800">
                        {fmtNum(r.volMud)}
                      </td>
                      <td className="text-right font-mono tabular-nums font-bold text-navy">
                        {fmtNum(r.sisaKaps)}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums font-extrabold ${
                          isCrit ? 'text-floodred' : isWarn ? 'text-warnamber' : 'text-tealcorp'
                        }`}
                      >
                        {fmtPct(r.sisaPct)}
                      </td>
                      <td>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            isCrit
                              ? 'bg-floodred text-white'
                              : isWarn || hasNote
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-tealcorp'
                          }`}
                        >
                          {isCrit ? 'KRITIS' : isWarn || hasNote ? 'PERHATIAN' : 'AMAN'}
                        </span>
                      </td>
                      <td className={`text-xs ${hasNote ? 'text-floodred font-bold' : 'text-slate-400'}`}>
                        {r.catatan || '-'}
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
