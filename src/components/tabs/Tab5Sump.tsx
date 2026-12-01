import {useMemo, useState} from 'react';
import {Activity, ChevronRight, FileDown, Wrench} from 'lucide-react';
import type {ChartConfiguration, TooltipItem} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {
  exportRowsToCSV,
  filterBySite,
  fmtNum,
  fmtPct,
  getSumpRemarks,
  isIncompleteSump,
  isInvalidKetahanan,
} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';
import {SumpStatusLabel} from '../StatusText';

interface Tab5Props {
  appData: DashboardData;
  selectedSite: string;
  onOpenSump: (distrik: string, sump: string) => void;
  onToast: (msg: string) => void;
}

export function Tab5Sump({appData, selectedSite, onOpenSump, onToast}: Tab5Props) {
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [onlyInvalid, setOnlyInvalid] = useState(false);

  const sumps = useMemo(() => filterBySite(appData.sump || [], selectedSite), [appData.sump, selectedSite]);

  const cntAman = sumps.filter((s) => s.status === 'AMAN').length;
  const cntTidakAman = sumps.filter((s) => s.status === 'TIDAK AMAN').length;
  const cntFlood = sumps.filter((s) => s.status === 'FLOOD').length;
  const cntIncomplete = sumps.filter((s) => isIncompleteSump(s)).length;
  const cntInvalid = sumps.filter((s) => s.isExcelInvalid).length;

  const isSingleSite = selectedSite !== 'ALL';

  const buckets = useMemo(() => {
    if (isSingleSite) {
      return sumps.map((s) => {
        const inc = isIncompleteSump(s);
        const invK = isInvalidKetahanan(s);
        return {
          label: s.sump,
          sisaVal: inc ? null : s.achSisa,
          sisaOrig: inc ? null : s.achSisa,
          sisaStatus: inc ? 'INCOMPLETE' : s.status,
          ketVal: inc || invK || s.ketahanan === null ? null : s.ketahanan,
          ketKind: inc
            ? ('INCOMPLETE' as const)
            : invK
              ? ('INVALID' as const)
              : s.ketahanan === null
                ? ('INCOMPLETE' as const)
                : ('VALID' as const),
          ku5: s.ku5 > 0 ? s.ku5 : null,
        };
      });
    }
    const sites = Array.from(new Set(sumps.map((s) => s.distrik))).sort();
    return sites.map((st) => {
      const ss = sumps.filter((x) => x.distrik === st);
      const ku5s = ss.filter((x) => x.ku5 > 0).map((x) => x.ku5);
      const ku5 = ku5s.length ? Math.max(...ku5s) : null;
      const comp = ss.filter((x) => !isIncompleteSump(x));
      if (!comp.length) {
        return {
          label: st,
          sisaVal: null,
          sisaOrig: null,
          sisaStatus: 'INCOMPLETE',
          ketVal: null,
          ketKind: 'INCOMPLETE' as const,
          ku5,
        };
      }
      let minS = comp[0].achSisa;
      let minSt: string = comp[0].status;
      comp.forEach((x) => {
        if (x.achSisa < minS) {
          minS = x.achSisa;
          minSt = x.status;
        }
      });
      const kets = comp.filter((x) => x.ketahanan !== null).map((x) => x.ketahanan as number);
      let ketVal: number | null = null;
      let ketKind: 'INCOMPLETE' | 'INVALID' | 'VALID' = 'INCOMPLETE';
      if (kets.length) {
        const mk = Math.min(...kets);
        if (mk < -100) ketKind = 'INVALID';
        else {
          ketVal = mk;
          ketKind = 'VALID';
        }
      }
      return {label: st, sisaVal: minS, sisaOrig: minS, sisaStatus: minSt, ketVal, ketKind, ku5};
    });
  }, [isSingleSite, sumps]);

  const sisaConfig: ChartConfiguration = useMemo(() => {
    const CAP_NEG = -22;
    const sisaPlotData = buckets.map((b) =>
      b.sisaVal === null ? null : b.sisaVal < 0 ? Math.max(b.sisaVal, CAP_NEG) : b.sisaVal,
    );
    const sisaColors = buckets.map((b) => {
      if (b.sisaVal === null) return 'transparent';
      if (b.sisaVal < 0) return '#991b1b';
      if (b.sisaVal < 15) return '#ea580c';
      if (b.sisaStatus === 'TIDAK AMAN' || b.sisaVal < 35) return '#d97706';
      return '#0f766e';
    });
    const sisaLabels = buckets.map((b) => {
      if (b.sisaVal === null || b.sisaOrig === null) return '';
      if (b.sisaVal < 0) return `FLOOD ${b.sisaOrig.toFixed(1).replace('.', ',')}%`;
      return `${b.sisaOrig.toFixed(1).replace('.', ',')}%`;
    });
    const sisaBadges = buckets.map((b) =>
      b.sisaStatus === 'INCOMPLETE'
        ? {badgeText: 'Data Belum\nLengkap', badgeType: 'incomplete', badgeY: 14}
        : null,
    );

    return {
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            label: 'Sisa Kapasitas (%)',
            data: sisaPlotData,
            backgroundColor: sisaColors,
            borderRadius: 4,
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
              {value: 0, color: '#334155', width: 1.2, dash: []},
              {value: 15, color: '#dc2626', width: 1.2, dash: [4, 4]},
            ],
          },
          barValueLabels: {enabled: true, labels: sisaLabels},
          barBadges: {items: sisaBadges},
          tooltip: {
            callbacks: {
              label: (ctx: TooltipItem<'bar'>) => {
                const b = buckets[ctx.dataIndex];
                if (b.sisaStatus === 'INCOMPLETE') return 'Data Belum Lengkap';
                return `Sisa Kapasitas: ${fmtPct(b.sisaOrig)}`;
              },
            },
          },
        } as Record<string, unknown>,
        scales: {
          x: {
            grid: {display: false},
            ticks: {font: {size: 9.5, weight: 'bold'}, maxRotation: isSingleSite ? 40 : 0},
          },
          y: {
            min: -35,
            max: 118,
            ticks: {
              stepSize: 20,
              font: {size: 9.5},
              callback: (v) => (Number(v) < 0 ? 'FLOOD' : Number(v) > 100 ? '' : `${v}%`),
            },
          },
        },
      },
    };
  }, [buckets, isSingleSite]);

  const ketConfig: ChartConfiguration = useMemo(() => {
    const ketPlotData = buckets.map((b) => (b.ketKind === 'VALID' ? b.ketVal : null));
    const ketColors = buckets.map((b) => {
      if (b.ketKind !== 'VALID' || b.ketVal === null) return 'transparent';
      if (b.ketVal < 0) return '#991b1b';
      if (b.ku5 !== null && b.ketVal < b.ku5) return '#f59e0b';
      return '#0f766e';
    });
    const ketLabels = buckets.map((b) =>
      b.ketKind === 'VALID' && b.ketVal !== null ? String(Math.round(b.ketVal)) : '',
    );
    const ketBadges = buckets.map((b) => {
      if (b.ketKind === 'INCOMPLETE')
        return {badgeText: 'Data Belum\nLengkap', badgeType: 'incomplete', badgeY: 36};
      if (b.ketKind === 'INVALID')
        return {badgeText: 'Data Tidak\nValid', badgeType: 'invalid', badgeY: 36};
      return null;
    });

    return {
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            type: 'bar',
            label: 'Ketahanan Sump Min (mm)',
            data: ketPlotData,
            backgroundColor: ketColors,
            borderRadius: 4,
            order: 2,
          },
          {
            type: 'line',
            label: 'Design CH KU 5 Tahun (mm)',
            data: buckets.map((b) => b.ku5),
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
          refLines: {lines: [{value: 0, color: '#334155', width: 1.1, dash: []}]},
          barValueLabels: {enabled: true, labels: ketLabels},
          barBadges: {items: ketBadges},
          tooltip: {
            callbacks: {
              label: (ctx: TooltipItem<'bar' | 'line'>) => {
                if (ctx.dataset.type === 'line') {
                  return `Design CH KU 5 Thn: ${ctx.raw === null ? '-' : `${fmtNum(ctx.raw as number, 1)} mm`}`;
                }
                const b = buckets[ctx.dataIndex];
                if (b.ketKind !== 'VALID') {
                  return b.ketKind === 'INVALID' ? 'Data Tidak Valid (< -100 mm)' : 'Data Belum Lengkap';
                }
                return `Ketahanan Min: ${fmtNum(b.ketVal, 1)} mm`;
              },
            },
          },
        } as Record<string, unknown>,
        scales: {
          x: {
            grid: {display: false},
            ticks: {font: {size: 9.5, weight: 'bold'}, maxRotation: isSingleSite ? 40 : 0},
          },
          y: {min: -65, max: 300, ticks: {stepSize: 50, font: {size: 9.5}}},
        },
      },
    };
  }, [buckets, isSingleSite]);

  const problemSumps = useMemo(
    () =>
      sumps
        .filter((s) => s.status === 'FLOOD' || s.status === 'TIDAK AMAN')
        .sort(
          (a, b) =>
            (a.status === 'FLOOD' ? 0 : 1) - (b.status === 'FLOOD' ? 0 : 1) || a.achSisa - b.achSisa,
        ),
    [sumps],
  );

  const tableRows = useMemo(
    () =>
      sumps.filter((s) => {
        if (filterStatus !== 'ALL' && s.status !== filterStatus) return false;
        if (onlyInvalid && !s.isExcelInvalid) return false;
        return true;
      }),
    [sumps, filterStatus, onlyInvalid],
  );

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Distrik',
        'Nama Sump',
        'Status',
        'CA (Ha)',
        'KU 5 Thn',
        'Kaps Konst (m3)',
        'Vol Lumpur (m3)',
        'Vol Air (m3)',
        'Sisa Kaps (m3)',
        'Sisa (%)',
        'Ketahanan (mm)',
        'Elv Mud / Air',
        'Validasi Excel',
        'Remarks Otomatis',
      ],
      tableRows.map((s) => [
        s.distrik,
        s.sump,
        s.status,
        fmtNum(s.ca, 1),
        fmtNum(s.ku5, 1),
        fmtNum(s.kapsKonst),
        fmtNum(s.volMud),
        fmtNum(s.volAir),
        fmtNum(s.sisaKaps),
        isIncompleteSump(s) ? 'Data Belum Lengkap' : fmtPct(s.achSisa),
        isInvalidKetahanan(s) ? 'Data Tidak Valid' : s.ketahanan === null ? '-' : fmtNum(s.ketahanan, 1),
        `${fmtNum(s.elvMud, 1)} / ${fmtNum(s.elvAir, 1)}`,
        s.isExcelInvalid ? 'TIDAK VALID' : 'VALID',
        getSumpRemarks(s).join('; ') || '-',
      ]),
      'Kapasitas_Sump_Lengkap.csv',
    );
    onToast('Berhasil mengunduh Kapasitas_Sump_Lengkap.csv');
  };

  return (
    <div className="space-y-4">
      {/* 5 Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-3.5">
          <div className="text-xs font-semibold text-slate-500">AMAN</div>
          <div className="text-2xl font-extrabold text-tealcorp mt-0.5 font-mono tabular-nums">{cntAman}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-3.5">
          <div className="text-xs font-semibold text-slate-500">TIDAK AMAN</div>
          <div className="text-2xl font-extrabold text-warnamber mt-0.5 font-mono tabular-nums">{cntTidakAman}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-floodred p-3.5">
          <div className="text-xs font-semibold text-slate-500">FLOOD</div>
          <div className="text-2xl font-extrabold text-floodred mt-0.5 font-mono tabular-nums">{cntFlood}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-slate-400 p-3.5">
          <div className="text-xs font-semibold text-slate-500">Belum Lengkap</div>
          <div className="text-2xl font-extrabold text-slate-600 mt-0.5 font-mono tabular-nums">{cntIncomplete}</div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-rose-600 p-3.5">
          <div className="text-xs font-semibold text-slate-500">Excel Tidak Valid</div>
          <div className="text-2xl font-extrabold text-rose-700 mt-0.5 font-mono tabular-nums">{cntInvalid}</div>
        </div>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">
            {isSingleSite ? `Sisa Kapasitas per Sump — ${selectedSite} (%)` : 'Sisa Kapasitas Minimal per Site (%)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Sump tanpa CA/Kap &le;1 m³ ditandai <strong>Data Belum Lengkap</strong>; FLOOD di-cap visual
          </p>
          <ChartCanvas config={sisaConfig} heightClass="h-[295px]" />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-navy">
            {isSingleSite
              ? `Ketahanan Hujan vs Design CH KU 5 Tahun — ${selectedSite} (mm)`
              : 'Ketahanan Hujan Minimal vs Design CH KU 5 Tahun (mm)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-2">
            Ketahanan &lt; -100 mm ditandai <span className="text-floodred font-semibold">Data Tidak Valid</span>
          </p>
          <ChartCanvas config={ketConfig} heightClass="h-[275px]" />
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
      </div>

      {/* Problem Sump Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-navy flex items-center gap-2">
            <Activity className="w-4 h-4 text-warnamber" />
            Analisis Sump Bermasalah (FLOOD &amp; TIDAK AMAN)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Komposisi volume Lumpur / Air / Sisa Kapasitas dan akses cepat ke unit pompa
          </p>
        </div>
        {problemSumps.length === 0 ? (
          <div className="py-6 text-center text-tealcorp font-semibold text-xs">
            Seluruh sump berstatus AMAN pada filter saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {problemSumps.map((s) => {
              const isFlood = s.status === 'FLOOD';
              const kap = Math.max(s.kapsKonst, 1);
              const totalBar = Math.max(
                kap,
                Math.max(0, s.volMud) + Math.max(0, s.volAir) + Math.max(0, s.sisaKaps),
              );
              const pMud = Math.max(0, (Math.max(0, s.volMud) / totalBar) * 100);
              const pAir = Math.max(0, (Math.max(0, s.volAir) / totalBar) * 100);
              const pSisa = Math.max(0, (Math.max(0, s.sisaKaps) / totalBar) * 100);
              return (
                <div
                  key={`${s.distrik}-${s.sump}`}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    isFlood ? 'border-red-200 bg-red-50/35' : 'border-amber-200 bg-amber-50/35'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-slate-500">{s.distrik}</span>
                        <h4 className="text-sm font-extrabold text-navy leading-snug">{s.sump}</h4>
                      </div>
                      <SumpStatusLabel status={s.status} />
                    </div>

                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1 tabular-nums">
                        <span>Komposisi Volume</span>
                        <span className={`font-mono ${isFlood ? 'text-floodred' : 'text-warnamber'}`}>
                          Sisa {fmtPct(s.achSisa)}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden flex">
                        <div className="bg-amber-800 h-full" style={{width: `${pMud.toFixed(1)}%`}} />
                        <div className="bg-sky-500 h-full" style={{width: `${pAir.toFixed(1)}%`}} />
                        <div className="bg-tealcorp h-full" style={{width: `${pSisa.toFixed(1)}%`}} />
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 mt-1.5 tabular-nums">
                        <span>Lumpur <strong className="font-mono">{fmtNum(s.volMud)}</strong></span>
                        <span>Air <strong className="font-mono">{fmtNum(s.volAir)}</strong></span>
                        <span>
                          Sisa{' '}
                          <strong className={`font-mono ${s.sisaKaps < 0 ? 'text-floodred' : ''}`}>
                            {fmtNum(s.sisaKaps)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-3 pt-2.5 border-t border-slate-200/80 text-xs tabular-nums">
                      <div>
                        <span className="text-slate-500 block text-[11px]">Kaps Konstruksi</span>
                        <strong className="text-navy font-mono">{fmtNum(s.kapsKonst)} m³</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">Ketahanan CH</span>
                        {isInvalidKetahanan(s) ? (
                          <strong className="text-floodred">Data Tidak Valid</strong>
                        ) : (
                          <strong className="font-mono text-navy">
                            {fmtNum(s.ketahanan, 1)} mm{' '}
                            <span className="text-slate-400 font-normal">/ {fmtNum(s.ku5, 0)}</span>
                          </strong>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenSump(s.distrik, s.sump)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition no-print"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Detail Pompa &amp; Mud Handling
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Complete Sump Data */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-navy">Tabel Lengkap Kapasitas &amp; Validasi Sump</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ketuk sump untuk melihat unit terpasang · Mempertahankan seluruh flag TIDAK VALID Excel
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-3 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="FLOOD">FLOOD</option>
              <option value="TIDAK AMAN">TIDAK AMAN</option>
              <option value="AMAN">AMAN</option>
            </select>
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyInvalid}
                onChange={(e) => setOnlyInvalid(e.target.checked)}
                className="rounded text-rose-700 focus:ring-0"
              />
              Hanya TIDAK VALID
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
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada sump sesuai filter.</div>
          ) : (
            tableRows.map((s) => {
              const incomplete = isIncompleteSump(s);
              const invKet = isInvalidKetahanan(s);
              const remarks = getSumpRemarks(s);
              return (
                <button
                  key={`${s.distrik}-${s.sump}`}
                  type="button"
                  onClick={() => onOpenSump(s.distrik, s.sump)}
                  className={`w-full text-left py-3.5 space-y-1.5 active:bg-slate-50 transition ${
                    s.status === 'FLOOD' ? 'bg-red-50/35 -mx-4 px-4' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-navy">{s.distrik}</span>
                        <span className="text-sm font-bold text-slate-900">{s.sump}</span>
                        <SumpStatusLabel status={s.status} />
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        CA {fmtNum(s.ca, 1)} Ha · KU5 {fmtNum(s.ku5, 0)} · Elv {fmtNum(s.elvMud, 1)}/{fmtNum(s.elvAir, 1)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 mt-1 shrink-0" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Sisa Kaps</span>
                      <strong className={`font-mono ${s.sisaKaps < 0 ? 'text-floodred' : 'text-navy'}`}>
                        {incomplete ? 'Blm Lengkap' : fmtPct(s.achSisa)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Ketahanan</span>
                      <strong className={`font-mono ${invKet ? 'text-floodred' : 'text-navy'}`}>
                        {invKet ? 'Tdk Valid' : s.ketahanan === null ? '-' : `${fmtNum(s.ketahanan, 1)} mm`}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Validasi</span>
                      <strong className={s.isExcelInvalid ? 'text-rose-700' : 'text-tealcorp'}>
                        {s.isExcelInvalid ? 'TIDAK VALID' : 'VALID'}
                      </strong>
                    </div>
                  </div>
                  {remarks.length > 0 && (
                    <div className="text-[11px] text-rose-800 bg-rose-50/70 rounded-lg px-2.5 py-1.5">
                      {remarks.join(' · ')}
                    </div>
                  )}
                </button>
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
                <th>Nama Sump</th>
                <th>Status</th>
                <th className="text-right">CA (Ha)</th>
                <th className="text-right">KU 5 Thn</th>
                <th className="text-right">Kaps Konst (m³)</th>
                <th className="text-right">Vol Lumpur (m³)</th>
                <th className="text-right">Vol Air (m³)</th>
                <th className="text-right">Sisa Kaps (m³)</th>
                <th className="text-right">Sisa (%)</th>
                <th className="text-right">Ketahanan (mm)</th>
                <th className="text-right">Elv Mud / Air</th>
                <th className="text-center">Validasi</th>
                <th>Remarks Otomatis</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="text-center py-6 text-slate-400">
                    Tidak ada sump sesuai filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((s) => {
                  const incomplete = isIncompleteSump(s);
                  const invKet = isInvalidKetahanan(s);
                  const remarks = getSumpRemarks(s);
                  return (
                    <tr
                      key={`${s.distrik}-${s.sump}`}
                      onClick={() => onOpenSump(s.distrik, s.sump)}
                      className={`cursor-pointer ${
                        s.status === 'FLOOD'
                          ? 'bg-red-50/40'
                          : s.status === 'TIDAK AMAN'
                            ? 'bg-amber-50/30'
                            : ''
                      }`}
                    >
                      <td className="font-bold text-navy">{s.distrik}</td>
                      <td className="font-semibold text-navy underline decoration-dotted underline-offset-2">
                        {s.sump}
                        {incomplete && (
                          <span className="ml-1.5 text-[10px] font-bold text-slate-500">(Belum Lengkap)</span>
                        )}
                      </td>
                      <td>
                        <SumpStatusLabel status={s.status} />
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(s.ca, 1)}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(s.ku5, 1)}</td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(s.kapsKonst)}</td>
                      <td
                        className={`text-right font-mono tabular-nums ${
                          s.volMud < 0 || (s.kapsKonst > 1 && s.volMud > s.kapsKonst)
                            ? 'text-floodred font-bold'
                            : ''
                        }`}
                      >
                        {fmtNum(s.volMud)}
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtNum(s.volAir)}</td>
                      <td
                        className={`text-right font-mono tabular-nums font-semibold ${
                          s.sisaKaps < 0 ? 'text-floodred' : ''
                        }`}
                      >
                        {fmtNum(s.sisaKaps)}
                      </td>
                      <td className="text-right font-mono tabular-nums font-bold">
                        {incomplete ? <span className="text-slate-400">Belum Lengkap</span> : fmtPct(s.achSisa)}
                      </td>
                      <td className="text-right font-mono tabular-nums">
                        {invKet ? (
                          <span className="text-floodred font-bold">Data Tidak Valid</span>
                        ) : s.ketahanan === null ? (
                          '-'
                        ) : (
                          fmtNum(s.ketahanan, 1)
                        )}
                      </td>
                      <td
                        className={`text-right font-mono tabular-nums text-[11px] whitespace-nowrap ${
                          s.elvAir < s.elvMud ? 'text-floodred font-bold' : ''
                        }`}
                      >
                        {fmtNum(s.elvMud, 1)} / {fmtNum(s.elvAir, 1)}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        {s.isExcelInvalid ? (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                            TIDAK VALID
                          </span>
                        ) : (
                          <span className="text-tealcorp text-[11px] font-semibold">VALID</span>
                        )}
                      </td>
                      <td className="text-[11px] text-slate-700 max-w-[290px]">
                        {remarks.length > 0 ? (
                          remarks.map((r, idx) => (
                            <div key={idx} className="leading-snug">
                              · {r}
                            </div>
                          ))
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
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
