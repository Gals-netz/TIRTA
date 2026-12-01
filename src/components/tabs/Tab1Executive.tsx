import {useMemo} from 'react';
import {AlertTriangle, ChevronRight} from 'lucide-react';
import type {ChartConfiguration, TooltipItem} from 'chart.js';
import type {DashboardData, MudHandlingItem, WaterPumpItem} from '../../types/dewatering';
import {
  filterBySite,
  fmtNum,
  fmtPct,
  fmtRp,
  getEnrichedMudHandling,
  isIncompleteSump,
  isInvalidKetahanan,
  normKey,
} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';
import {SumpStatusLabel} from '../StatusText';

interface Tab1Props {
  appData: DashboardData;
  selectedSite: string;
  onOpenSump: (distrik: string, sump: string) => void;
}

export function Tab1Executive({appData, selectedSite, onOpenSump}: Tab1Props) {
  const sumps = useMemo(() => filterBySite(appData.sump || [], selectedSite), [appData.sump, selectedSite]);
  const cas = useMemo(() => filterBySite(appData.catchment || [], selectedSite), [appData.catchment, selectedSite]);
  const ocis = useMemo(() => filterBySite(appData.oci || [], selectedSite), [appData.oci, selectedSite]);
  const wps = useMemo(() => filterBySite(appData.waterPump || [], selectedSite), [appData.waterPump, selectedSite]);
  const mhs = useMemo(
    () => getEnrichedMudHandling(filterBySite(appData.mudHandling || [], selectedSite), appData),
    [appData, selectedSite],
  );

  const cntAman = sumps.filter((s) => s.status === 'AMAN').length;
  const cntTidakAman = sumps.filter((s) => s.status === 'TIDAK AMAN').length;
  const cntFlood = sumps.filter((s) => s.status === 'FLOOD').length;
  const cntAttn = cntTidakAman + cntFlood;

  const incompleteCount = sumps.filter((s) => isIncompleteSump(s)).length;
  const nonFloodValid = sumps.filter((s) => s.status !== 'FLOOD' && !isIncompleteSump(s));
  const avgSisaNonFlood = nonFloodValid.length
    ? nonFloodValid.reduce((a, b) => a + b.achSisa, 0) / nonFloodValid.length
    : 0;

  const overCaPits = cas.filter((c) => c.ratioPct > 105);
  const totalOverRp = cas.reduce((a, c) => a + (c.overRp || 0), 0);

  const ociAvg = ocis.length ? ocis.reduce((a, o) => a + o.score, 0) / ocis.length : null;
  const ociTemuan = ocis.filter((o) => o.score < 100).length;
  const spSitesAll = useMemo(() => new Set((appData.sump || []).map((s) => s.distrik)), [appData.sump]);
  const ociSitesSet = useMemo(() => new Set((appData.oci || []).map((o) => o.distrik)), [appData.oci]);
  const compliantSites = [...spSitesAll].filter((s) => ociSitesSet.has(s)).length;

  const wpAvgPa = wps.length ? wps.reduce((a, w) => a + w.paAct, 0) / wps.length : 0;
  const wpAvgUa = wps.length ? wps.reduce((a, w) => a + w.uaAct, 0) / wps.length : 0;
  const mhVolAct = mhs.reduce((a, m) => a + m.volAct, 0);
  const mhVolPlan = mhs.reduce((a, m) => a + m.volPlan, 0);
  const mhAch = mhVolPlan > 0 ? (mhVolAct / mhVolPlan) * 100 : 0;

  const watchlist = useMemo(
    () =>
      sumps
        .filter((s) => s.status === 'FLOOD' || s.status === 'TIDAK AMAN')
        .sort(
          (a, b) =>
            (a.status === 'FLOOD' ? 0 : 1) - (b.status === 'FLOOD' ? 0 : 1) || a.achSisa - b.achSisa,
        ),
    [sumps],
  );

  const wpBySump = useMemo(() => {
    const map: Record<string, WaterPumpItem[]> = {};
    (appData.waterPump || []).forEach((w) => {
      const k = normKey(w.distrik, w.sump);
      if (!map[k]) map[k] = [];
      map[k].push(w);
    });
    return map;
  }, [appData.waterPump]);

  const mhBySump = useMemo(() => {
    const map: Record<string, MudHandlingItem[]> = {};
    (appData.mudHandling || []).forEach((m) => {
      const k = normKey(m.distrik, m.sump);
      if (!map[k]) map[k] = [];
      map[k].push(m);
    });
    return map;
  }, [appData.mudHandling]);

  const sites = useMemo(() => Array.from(new Set(sumps.map((s) => s.distrik))).sort(), [sumps]);

  const ketahananConfig: ChartConfiguration = useMemo(() => {
    const c1Data: Array<number | null> = [];
    const c1Colors: string[] = [];
    const c1Labels: string[] = [];
    const c1Badges: Array<{badgeText: string; badgeType: 'invalid' | 'incomplete'; badgeY: number} | null> = [];
    const ku5Line: Array<number | null> = [];

    sites.forEach((st) => {
      const ss = sumps.filter((x) => x.distrik === st);
      const ku5s = ss.filter((x) => x.ku5 > 0).map((x) => x.ku5);
      const ku5 = ku5s.length ? Math.max(...ku5s) : null;
      ku5Line.push(ku5);

      const comp = ss.filter((x) => !isIncompleteSump(x));
      const kets = comp.filter((x) => x.ketahanan !== null).map((x) => x.ketahanan as number);
      if (!comp.length || !kets.length) {
        c1Data.push(null);
        c1Colors.push('transparent');
        c1Labels.push('');
        c1Badges.push({badgeText: 'Data Belum\nLengkap', badgeType: 'incomplete', badgeY: 35});
      } else {
        const minK = Math.min(...kets);
        if (minK < -100) {
          c1Data.push(null);
          c1Colors.push('transparent');
          c1Labels.push('');
          c1Badges.push({badgeText: 'Data Tidak\nValid', badgeType: 'invalid', badgeY: 35});
        } else {
          c1Data.push(minK);
          c1Colors.push(minK < 0 ? '#991b1b' : ku5 !== null && minK < ku5 ? '#f59e0b' : '#0f766e');
          c1Labels.push(String(Math.round(minK)));
          c1Badges.push(null);
        }
      }
    });

    return {
      type: 'bar',
      data: {
        labels: sites,
        datasets: [
          {
            type: 'bar',
            label: 'Ketahanan Sump Min (mm)',
            data: c1Data,
            backgroundColor: c1Colors,
            borderRadius: 4,
            order: 2,
          },
          {
            type: 'line',
            label: 'Design CH KU 5 Tahun (mm)',
            data: ku5Line,
            borderColor: '#1e293b',
            borderDash: [4, 3],
            borderWidth: 1.8,
            pointRadius: 3.5,
            pointBackgroundColor: '#0f2942',
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1,
            tension: 0.1,
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          barValueLabels: {enabled: true, labels: c1Labels},
          barBadges: {items: c1Badges},
          tooltip: {
            callbacks: {
              label: (ctx: TooltipItem<'bar' | 'line'>) => {
                if (ctx.dataset.type === 'line') {
                  return `Design CH KU 5 Thn: ${ctx.raw === null ? '-' : `${fmtNum(ctx.raw as number, 1)} mm`}`;
                }
                const b = c1Badges[ctx.dataIndex];
                if (b) return b.badgeText.replace('\n', ' ');
                return `Ketahanan Min: ${ctx.raw === null ? '-' : `${fmtNum(ctx.raw as number, 1)} mm`}`;
              },
            },
          },
        } as Record<string, unknown>,
        scales: {
          x: {grid: {display: false}, ticks: {font: {size: 10, weight: 'bold'}}},
          y: {
            min: -55,
            max: 265,
            ticks: {stepSize: 50, font: {size: 10}},
            title: {display: true, text: 'mm', font: {size: 10}},
          },
        },
      },
    };
  }, [sites, sumps]);

  const statusDistConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: sites,
        datasets: [
          {
            label: 'AMAN',
            data: sites.map((st) => sumps.filter((x) => x.distrik === st && x.status === 'AMAN').length),
            backgroundColor: '#0f766e',
            borderRadius: 2,
          },
          {
            label: 'TIDAK AMAN',
            data: sites.map((st) => sumps.filter((x) => x.distrik === st && x.status === 'TIDAK AMAN').length),
            backgroundColor: '#f59e0b',
            borderRadius: 2,
          },
          {
            label: 'FLOOD',
            data: sites.map((st) => sumps.filter((x) => x.distrik === st && x.status === 'FLOOD').length),
            backgroundColor: '#991b1b',
            borderRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {position: 'bottom', labels: {boxWidth: 10, font: {size: 11}}},
        },
        scales: {
          x: {stacked: true, grid: {display: false}, ticks: {font: {size: 10, weight: 'bold'}}},
          y: {stacked: true, beginAtZero: true, ticks: {stepSize: 1, font: {size: 10}}},
        },
      },
    }),
    [sites, sumps],
  );

  return (
    <div className="space-y-4">
      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-navy p-4">
          <div className="text-xs font-semibold text-slate-500">Total Sump Aktif</div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-navy font-mono tabular-nums">{sumps.length}</span>
            <span className="text-xs text-slate-500 font-medium">Sump</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="font-semibold text-tealcorp">{cntAman} Aman</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-warnamber">{cntTidakAman} Tdk Aman</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-floodred">{cntFlood} Flood</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-floodred p-4">
          <div className="text-xs font-semibold text-slate-500">Sump Perlu Perhatian</div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-floodred font-mono tabular-nums">{cntAttn}</span>
            <span className="text-xs text-slate-500 font-medium">Sump</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            Avg Sisa Non-Flood <strong className="text-navy font-mono">{fmtPct(avgSisaNonFlood)}</strong>
            <span className="text-slate-400"> ({incompleteCount} blm lengkap)</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="text-xs font-semibold text-slate-500">Over-Catchment (&gt;105%)</div>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-extrabold text-warnamber font-mono tabular-nums">{overCaPits.length}</span>
            <span className="text-xs text-slate-500 font-medium">/ {cas.length} Pit</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums truncate" title={fmtRp(totalOverRp)}>
            Over Cost <strong className="text-navy font-mono">{fmtRp(totalOverRp)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-sky-600 p-4">
          <div className="text-xs font-semibold text-slate-500">Outer Drainage (OCI)</div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-sky-700 font-mono tabular-nums">
              {ociAvg !== null ? ociAvg.toFixed(1).replace('.', ',') : '-'}
            </span>
            <span className="text-xs text-slate-500 font-medium">Avg Skor</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            Input <strong className="text-navy">{compliantSites}/{spSitesAll.size} Site</strong> ·{' '}
            <span className="text-warnamber font-semibold">{ociTemuan} Temuan</span>
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="text-xs font-semibold text-slate-500">Water Pump &amp; Mud Handling</div>
          <div className="flex items-baseline gap-2 mt-1 font-mono tabular-nums">
            <span>
              <strong className="text-2xl font-extrabold text-tealcorp">{wps.length}</strong>
              <span className="text-xs font-sans font-medium text-slate-500 ml-1">WP</span>
            </span>
            <span className="text-slate-300">/</span>
            <span>
              <strong className="text-2xl font-extrabold text-navy">{mhs.length}</strong>
              <span className="text-xs font-sans font-medium text-slate-500 ml-1">MH</span>
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            PA <strong className="font-mono">{fmtPct(wpAvgPa)}</strong> · UA{' '}
            <strong className="font-mono">{fmtPct(wpAvgUa)}</strong> · MH{' '}
            <strong className="font-mono">{fmtPct(mhAch)}</strong>
          </div>
        </div>
      </div>

      {/* Main 2-column executive layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Priority Watchlist */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 flex flex-col lg:h-[650px] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-navy flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-floodred shrink-0" />
                Priority Watchlist — FLOOD &amp; TIDAK AMAN
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ketuk sump untuk melihat Water Pump &amp; Mud Handling terpasang
              </p>
            </div>
            <span className="text-xs font-bold text-floodred font-mono tabular-nums shrink-0">
              {watchlist.length} Sump
            </span>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {watchlist.length === 0 ? (
              <div className="p-6 text-center text-tealcorp font-semibold text-xs">
                Tidak ada sump berstatus FLOOD atau TIDAK AMAN pada filter saat ini.
              </div>
            ) : (
              watchlist.map((s) => {
                const k = normKey(s.distrik, s.sump);
                const swp = wpBySump[k] || [];
                const smh = mhBySump[k] || [];
                const isFlood = s.status === 'FLOOD';

                const pa = swp.length ? swp.reduce((a, b) => a + b.paAct, 0) / swp.length : 0;
                const ua = swp.length ? swp.reduce((a, b) => a + b.uaAct, 0) / swp.length : 0;
                const deb = swp.length ? Math.round(swp.reduce((a, b) => a + b.debitAct, 0) / swp.length) : 0;

                const mAct = smh.reduce((a, b) => a + b.volAct, 0);
                const mPlan = smh.reduce((a, b) => a + b.volPlan, 0);
                const mAch = mPlan > 0 ? (mAct / mPlan) * 100 : 0;

                return (
                  <button
                    key={`${s.distrik}-${s.sump}`}
                    type="button"
                    onClick={() => onOpenSump(s.distrik, s.sump)}
                    className={`w-full text-left px-4 py-3.5 hover:bg-slate-50 active:bg-slate-100 transition flex items-start justify-between gap-3 ${
                      isFlood ? 'bg-red-50/30' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-navy">{s.distrik}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-sm font-bold text-slate-900 truncate">{s.sump}</span>
                        <SumpStatusLabel status={s.status} />
                      </div>
                      <div className="text-xs text-slate-600 mt-1.5 tabular-nums">
                        Sisa{' '}
                        <strong className={`font-mono ${isFlood ? 'text-floodred' : 'text-slate-800'}`}>
                          {fmtPct(s.achSisa)} ({fmtNum(s.sisaKaps)} m³)
                        </strong>{' '}
                        ·{' '}
                        {isInvalidKetahanan(s) ? (
                          <span className="text-floodred font-bold">Ketahanan Tidak Valid</span>
                        ) : s.ketahanan === null ? (
                          'Ketahanan -'
                        ) : (
                          <span>
                            Ketahanan <strong className="font-mono text-slate-800">{fmtNum(s.ketahanan, 1)} mm</strong>{' '}
                            <span className="text-slate-400">(KU5 {fmtNum(s.ku5, 0)})</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">
                        {swp.length > 0 ? (
                          <span>
                            <strong className="text-tealcorp">{swp.length} WP</strong> PA {fmtPct(pa)} · UA {fmtPct(ua)} · {fmtNum(deb)} m³/j
                          </span>
                        ) : (
                          <span>0 WP</span>
                        )}
                        <span className="text-slate-300">|</span>
                        {smh.length > 0 ? (
                          <span>
                            <strong className="text-warnamber">{smh.length} MH</strong> {fmtNum(mAct)} m³ ({fmtPct(mAch, 0)})
                          </span>
                        ) : (
                          <span>MH -</span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Charts */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
              <div>
                <h3 className="text-sm font-bold text-navy">
                  Ketahanan Sump Minimal vs Design CH KU 5 Tahun (mm)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ketahanan &lt; -100 mm ditandai <span className="text-floodred font-semibold">Data Tidak Valid</span>; tanpa CA/Kapasitas ditandai <strong>Data Belum Lengkap</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-tealcorp inline-block" />
                  Aman (&ge;KU5)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" />
                  Di Bawah KU5
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-floodred inline-block" />
                  FLOOD (&lt;0)
                </span>
              </div>
            </div>
            <ChartCanvas config={ketahananConfig} heightClass="h-[245px]" />
            <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] font-medium text-slate-600 mt-1.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-navy inline-block" />
                Design CH KU 5 Tahun (mm)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-tealcorp inline-block" />
                Ketahanan Sump Min (mm)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="mb-2">
              <h3 className="text-sm font-bold text-navy">Distribusi Status Sump per Site</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemisahan status AMAN, TIDAK AMAN, dan FLOOD per site aktif
              </p>
            </div>
            <ChartCanvas config={statusDistConfig} heightClass="h-[245px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
