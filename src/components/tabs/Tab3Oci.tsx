import {useMemo, useState} from 'react';
import {CheckCircle2, ClipboardList, FileDown} from 'lucide-react';
import type {ChartConfiguration} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {exportRowsToCSV, filterBySite} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';
import {OciMiniBar} from '../StatusText';

interface Tab3Props {
  appData: DashboardData;
  selectedSite: string;
  onToast: (msg: string) => void;
}

export function Tab3Oci({appData, selectedSite, onToast}: Tab3Props) {
  const [onlyTemuan, setOnlyTemuan] = useState(false);

  const allOci = appData.oci || [];
  const ocis = useMemo(() => filterBySite(allOci, selectedSite), [allOci, selectedSite]);

  const spSites = useMemo(
    () => Array.from(new Set((appData.sump || []).map((s) => s.distrik))).sort(),
    [appData.sump],
  );
  const ociSites = useMemo(() => new Set(allOci.map((o) => o.distrik)), [allOci]);
  const submitted = spSites.filter((s) => ociSites.has(s));
  const missing = spSites.filter((s) => !ociSites.has(s));
  const compliancePct = spSites.length ? Math.round((submitted.length / spSites.length) * 100) : 0;

  const avgScore = ocis.length ? ocis.reduce((a, b) => a + b.score, 0) / ocis.length : null;

  const ociChartConfig: ChartConfiguration = useMemo(() => {
    const dists = Array.from(new Set(ocis.map((o) => o.distrik))).sort();
    const avgs = dists.map((d) => {
      const arr = ocis.filter((o) => o.distrik === d);
      return Number((arr.reduce((a, b) => a + b.score, 0) / arr.length).toFixed(2));
    });
    return {
      type: 'bar',
      data: {
        labels: dists,
        datasets: [
          {
            label: 'Rata-rata Skor OCI',
            data: avgs,
            backgroundColor: avgs.map((v) => (v >= 100 ? '#0f766e' : v >= 95 ? '#d97706' : '#991b1b')),
            borderRadius: 5,
            maxBarThickness: 56,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          refLines: {lines: [{value: 100, color: '#0f2942', label: 'Target 100'}]},
        } as Record<string, unknown>,
        scales: {
          y: {min: 70, max: 105, title: {display: true, text: 'Skor OCI', font: {size: 11}}},
        },
      },
    };
  }, [ocis]);

  const rows = useMemo(() => (onlyTemuan ? ocis.filter((o) => o.score < 100) : ocis), [ocis, onlyTemuan]);

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Distrik',
        'Periode / Wk',
        'Drainage Name',
        'Location',
        'Aliran Air',
        'Dimensi',
        'Kebocoran',
        'Geometri',
        'Sedimentasi',
        'Plan vs Act',
        'Inlet/Outlet',
        'Skor OCI',
        'Remarks',
      ],
      rows.map((o) => [
        o.distrik,
        `${o.period} / W${o.weekNo}`,
        o.drainageName,
        o.locationName,
        o.aliranAir,
        o.dimensiParitan,
        o.kebocoranTanggul,
        o.geometriParitan,
        o.sedimentasi,
        o.planVsActual,
        o.inletOutlet,
        o.score,
        o.remarks || '-',
      ]),
      'Outer_Drainage_OCI.csv',
    );
    onToast('Berhasil mengunduh Outer_Drainage_OCI.csv');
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
              Kepatuhan Input OCI: {submitted.length} dari {spSites.length} Site ({compliancePct}%)
            </div>
            <div className="text-xs text-slate-700 mt-1">
              <strong className="text-tealcorp">Sudah Input ({submitted.length}):</strong>{' '}
              {submitted.join(', ') || '-'}
            </div>
            {missing.length > 0 && (
              <div className="text-xs text-floodred mt-0.5">
                <strong>Belum Input OCI ({missing.length}):</strong> {missing.join(', ')}
              </div>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500 font-medium">Rata-rata Skor</div>
          <div className="text-2xl font-extrabold text-navy font-mono tabular-nums">
            {avgScore !== null ? avgScore.toFixed(2) : '-'}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="mb-2">
          <h3 className="text-sm font-bold text-navy">Rata-rata Skor OCI per Distrik</h3>
          <p className="text-xs text-slate-500 mt-0.5">Target ideal inspeksi Outer Drainage = 100</p>
        </div>
        <ChartCanvas config={ociChartConfig} heightClass="h-[270px]" />
      </div>

      {/* Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-bold text-navy">Detail Inspeksi 7 Parameter Outer Drainage</h3>
            <p className="text-xs text-slate-500 mt-0.5">Skala parameter 0 – 5 per titik inspeksi</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <label className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyTemuan}
                onChange={(e) => setOnlyTemuan(e.target.checked)}
                className="rounded text-amber-600 focus:ring-0"
              />
              Hanya Temuan (&lt;100)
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
            <div className="py-6 text-center text-xs text-slate-400">
              Tidak ada data OCI pada filter saat ini.
            </div>
          ) : (
            rows.map((o, i) => (
              <div
                key={`${o.distrik}-${o.drainageName}-${o.locationName}-${i}`}
                className={`py-3.5 space-y-2.5 ${o.score < 100 ? 'bg-amber-50/40 -mx-4 px-4' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">
                      <strong className="text-navy">{o.distrik}</strong> · {o.period}/W{o.weekNo} · {o.locationName}
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{o.drainageName}</div>
                  </div>
                  <div
                    className={`text-base font-extrabold font-mono tabular-nums ${
                      o.score < 100 ? 'text-floodred' : 'text-tealcorp'
                    }`}
                  >
                    {o.score.toFixed(o.score % 1 === 0 ? 0 : 2)}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <OciMiniBar val={o.aliranAir} label="Aliran Air" />
                  <OciMiniBar val={o.dimensiParitan} label="Dimensi" />
                  <OciMiniBar val={o.kebocoranTanggul} label="Kebocoran" />
                  <OciMiniBar val={o.geometriParitan} label="Geometri" />
                  <OciMiniBar val={o.sedimentasi} label="Sedimentasi" />
                  <OciMiniBar val={o.planVsActual} label="Plan vs Act" />
                  <OciMiniBar val={o.inletOutlet} label="Inlet/Outlet" />
                </div>
                {o.remarks && (
                  <div className={`text-xs ${o.score < 100 ? 'text-amber-900 font-semibold' : 'text-slate-500'}`}>
                    Catatan: {o.remarks}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block table-scroll">
          <table className="pama-table">
            <thead>
              <tr>
                <th>Distrik</th>
                <th>Periode / Wk</th>
                <th>Drainage Name</th>
                <th>Location</th>
                <th>Aliran Air</th>
                <th>Dimensi</th>
                <th>Kebocoran</th>
                <th>Geometri</th>
                <th>Sedimentasi</th>
                <th>Plan vs Act</th>
                <th>Inlet/Outlet</th>
                <th className="text-right">Skor OCI</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="text-center py-6 text-slate-400">
                    Tidak ada data OCI pada filter saat ini.
                  </td>
                </tr>
              ) : (
                rows.map((o, i) => (
                  <tr
                    key={`${o.distrik}-${o.drainageName}-${o.locationName}-${i}`}
                    className={o.score < 100 ? 'bg-amber-50/45' : ''}
                  >
                    <td className="font-bold text-navy">{o.distrik}</td>
                    <td className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {o.period} / W{o.weekNo}
                    </td>
                    <td className="font-semibold text-slate-800">{o.drainageName}</td>
                    <td>{o.locationName}</td>
                    <td><OciMiniBar val={o.aliranAir} /></td>
                    <td><OciMiniBar val={o.dimensiParitan} /></td>
                    <td><OciMiniBar val={o.kebocoranTanggul} /></td>
                    <td><OciMiniBar val={o.geometriParitan} /></td>
                    <td><OciMiniBar val={o.sedimentasi} /></td>
                    <td><OciMiniBar val={o.planVsActual} /></td>
                    <td><OciMiniBar val={o.inletOutlet} /></td>
                    <td
                      className={`text-right font-mono tabular-nums font-extrabold ${
                        o.score < 100 ? 'text-floodred' : 'text-tealcorp'
                      }`}
                    >
                      {o.score.toFixed(o.score % 1 === 0 ? 0 : 2)}
                    </td>
                    <td className={`text-xs ${o.score < 100 ? 'text-amber-900 font-semibold' : 'text-slate-500'}`}>
                      {o.remarks || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
