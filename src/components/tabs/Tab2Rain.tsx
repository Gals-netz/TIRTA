import {useMemo, useState} from 'react';
import {FileDown} from 'lucide-react';
import type {ChartConfiguration} from 'chart.js';
import type {DashboardData} from '../../types/dewatering';
import {exportRowsToCSV, filterBySite, fmtNum} from '../../utils/dewatering';
import {ChartCanvas} from '../ChartCanvas';
import {RainAchLabel, RainKatLabel} from '../StatusText';

interface Tab2Props {
  appData: DashboardData;
  selectedSite: string;
  onToast: (msg: string) => void;
}

export function Tab2Rain({appData, selectedSite, onToast}: Tab2Props) {
  const [filterKat, setFilterKat] = useState('ALL');
  const [filterAch, setFilterAch] = useState('ALL');

  const hdr = appData.rainHeaders;
  const allRain = useMemo(
    () => filterBySite(appData.rain || [], selectedSite, 'site'),
    [appData.rain, selectedSite],
  );

  const actVals = allRain.map((r) => r.actDasarian).filter((v): v is number => v !== null && !Number.isNaN(v));
  const avgDas = actVals.length ? actVals.reduce((a, b) => a + b, 0) / actVals.length : 0;
  const cntOver = allRain.filter((r) => r.ach.toLowerCase() === 'over').length;
  const cntAsPlan = allRain.filter((r) => r.ach.toLowerCase() === 'as plan').length;
  const cntUnder = allRain.filter((r) => r.ach.toLowerCase() === 'under').length;
  const countKat = (field: 'nextKat' | 'm1Kat' | 'm2Kat' | 'm3Kat', label: string) =>
    allRain.filter((r) => (r[field] || '').toLowerCase() === label.toLowerCase()).length;

  const filtered = useMemo(
    () =>
      allRain.filter((r) => {
        if (filterKat !== 'ALL') {
          const matchKat = [r.actKat, r.nextKat, r.m1Kat].some(
            (k) => (k || '').toLowerCase() === filterKat.toLowerCase(),
          );
          if (!matchKat) return false;
        }
        if (filterAch !== 'ALL' && (r.ach || '').toLowerCase() !== filterAch.toLowerCase()) {
          return false;
        }
        return true;
      }),
    [allRain, filterKat, filterAch],
  );

  const rainChartConfig: ChartConfiguration = useMemo(
    () => ({
      type: 'bar',
      data: {
        labels: allRain.map((r) => r.site),
        datasets: [
          {
            label: `Actual ${hdr.dasarianCurrLabel || 'Dasarian'} (mm)`,
            data: allRain.map((r) => r.actDasarian),
            backgroundColor: '#0f766e',
            borderRadius: 4,
          },
          {
            label: `Actual ${hdr.mtdLabel || 'MTD'} (mm)`,
            data: allRain.map((r) => r.mtdAct),
            backgroundColor: '#0f2942',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {legend: {position: 'top', labels: {font: {size: 11}}}},
        scales: {
          y: {beginAtZero: true, title: {display: true, text: 'Curah Hujan (mm)', font: {size: 11}}},
        },
      },
    }),
    [allRain, hdr.dasarianCurrLabel, hdr.mtdLabel],
  );

  const handleExport = () => {
    exportRowsToCSV(
      [
        'Site',
        'Plan Dasarian (mm)',
        'Kat. Plan',
        'Actual Dasarian (mm)',
        'Kat. Aktual',
        'Ach',
        `${hdr.mtdLabel || 'MTD'} Actual (mm)`,
        hdr.dasarianNextTitle || 'Next Dasarian',
        'Kat. Next',
        hdr.m1Label || 'Bulan 1',
        hdr.m2Label || 'Bulan 2',
        hdr.m3Label || 'Bulan 3',
      ],
      filtered.map((r) => [
        r.site,
        r.planDasarian || '-',
        r.planKat || '-',
        r.actDasarian !== null ? fmtNum(r.actDasarian, 1) : '-',
        r.actKat || '-',
        r.ach || '-',
        r.mtdAct !== null ? fmtNum(r.mtdAct, 1) : '-',
        r.nextPlan || '-',
        r.nextKat || '-',
        `${r.m1Plan || '-'} (${r.m1Kat || '-'})`,
        `${r.m2Plan || '-'} (${r.m2Kat || '-'})`,
        `${r.m3Plan || '-'} (${r.m3Kat || '-'})`,
      ]),
      'Prediksi_Curah_Hujan_BMKG.csv',
    );
    onToast('Berhasil mengunduh Prediksi_Curah_Hujan_BMKG.csv');
  };

  return (
    <div className="space-y-4">
      {/* 4 Highlight Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-navy p-4">
          <div className="text-xs font-semibold text-slate-500">{hdr.dasarianCurrLabel || 'Dasarian Berjalan'}</div>
          <div className="text-xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {avgDas.toFixed(1)} mm <span className="text-xs font-sans font-normal text-slate-500">rata-rata</span>
          </div>
          <div className="text-xs text-slate-600 mt-1.5 flex items-center gap-1.5 flex-wrap">
            <span className="text-floodred font-semibold">Over {cntOver}</span>
            <span className="text-slate-300">·</span>
            <span className="text-tealcorp font-semibold">As Plan {cntAsPlan}</span>
            <span className="text-slate-300">·</span>
            <span className="text-sky-700 font-semibold">Under {cntUnder}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-tealcorp p-4">
          <div className="text-xs font-semibold text-slate-500">
            {hdr.dasarianNextTitle || 'Dasarian Berikutnya'}{' '}
            <span className="font-normal text-slate-400">{hdr.dasarianNextSub}</span>
          </div>
          <div className="text-xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {countKat('nextKat', 'Tinggi')} Site Tinggi
          </div>
          <div className="text-xs text-slate-600 mt-1.5">
            Menengah <strong>{countKat('nextKat', 'Menengah')}</strong> · Rendah{' '}
            <strong>{countKat('nextKat', 'Rendah')}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-warnamber p-4">
          <div className="text-xs font-semibold text-slate-500">Prediksi Bulanan {hdr.m1Label}</div>
          <div className="text-xl font-extrabold text-warnamber mt-1 font-mono tabular-nums">
            {countKat('m1Kat', 'Tinggi')} Site Tinggi
          </div>
          <div className="text-xs text-slate-600 mt-1.5">
            Menengah <strong>{countKat('m1Kat', 'Menengah')}</strong> · Rendah{' '}
            <strong>{countKat('m1Kat', 'Rendah')}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-[3px] border-t-sky-600 p-4">
          <div className="text-xs font-semibold text-slate-500">
            Outlook {hdr.m2Label} &amp; {hdr.m3Label}
          </div>
          <div className="text-xl font-extrabold text-navy mt-1 font-mono tabular-nums">
            {countKat('m2Kat', 'Tinggi')} / {countKat('m3Kat', 'Tinggi')} Tinggi
          </div>
          <div className="text-xs text-slate-600 mt-1.5">
            Menengah ({hdr.m2Label}) <strong>{countKat('m2Kat', 'Menengah')}</strong> · ({hdr.m3Label}){' '}
            <strong>{countKat('m3Kat', 'Menengah')}</strong>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="mb-2">
          <h3 className="text-sm font-bold text-navy">Actual Curah Hujan Dasarian vs MTD per Site (mm)</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Menampilkan seluruh site visible pada sheet Rain Prediction (termasuk site BMKG tambahan)
          </p>
        </div>
        <ChartCanvas config={rainChartConfig} heightClass="h-[290px]" />
      </div>

      {/* Data Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-bold text-navy">Tabel Prediksi &amp; Aktual Curah Hujan BMKG</h3>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              value={filterKat}
              onChange={(e) => setFilterKat(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-3 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua Kategori</option>
              <option value="Tinggi">Kategori: Tinggi</option>
              <option value="Menengah">Kategori: Menengah</option>
              <option value="Rendah">Kategori: Rendah</option>
            </select>
            <select
              value={filterAch}
              onChange={(e) => setFilterAch(e.target.value)}
              className="min-h-[40px] text-xs border border-slate-300 rounded-xl px-3 bg-white font-medium text-slate-700"
            >
              <option value="ALL">Semua Achievement</option>
              <option value="Over">Over</option>
              <option value="As Plan">As Plan</option>
              <option value="Under">Under</option>
            </select>
            <button
              onClick={handleExport}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-tealcorp" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 -mx-4 px-4">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">Tidak ada data sesuai filter.</div>
          ) : (
            filtered.map((r) => (
              <div key={r.site} className="py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-navy">{r.site}</span>
                    <RainAchLabel ach={r.ach} />
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-sm font-bold text-navy">
                      {r.actDasarian !== null ? `${fmtNum(r.actDasarian, 1)} mm` : '-'}
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      MTD {r.mtdAct !== null ? `${fmtNum(r.mtdAct, 1)} mm` : '-'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div>
                    Plan: <span className="font-mono">{r.planDasarian || '-'}</span> (<RainKatLabel kat={r.planKat} />)
                  </div>
                  <div>
                    Next: <span className="font-mono">{r.nextPlan || '-'}</span> (<RainKatLabel kat={r.nextKat} />)
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                  <span>{hdr.m1Label}: <strong className="font-mono text-slate-700">{r.m1Plan || '-'}</strong> <RainKatLabel kat={r.m1Kat} /></span>
                  <span>{hdr.m2Label}: <strong className="font-mono text-slate-700">{r.m2Plan || '-'}</strong> <RainKatLabel kat={r.m2Kat} /></span>
                  <span>{hdr.m3Label}: <strong className="font-mono text-slate-700">{r.m3Plan || '-'}</strong> <RainKatLabel kat={r.m3Kat} /></span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block table-scroll">
          <table className="pama-table">
            <thead>
              <tr>
                <th>Site</th>
                <th>Plan Dasarian (mm)</th>
                <th>Kat. Plan</th>
                <th className="text-right">Actual Dasarian (mm)</th>
                <th>Kat. Aktual</th>
                <th>Ach</th>
                <th className="text-right">{hdr.mtdLabel || 'MTD'} Actual (mm)</th>
                <th>{hdr.dasarianNextTitle || 'Next Dasarian'}</th>
                <th>Kat. Next</th>
                <th>{hdr.m1Label || 'Bulan 1'}</th>
                <th>{hdr.m2Label || 'Bulan 2'}</th>
                <th>{hdr.m3Label || 'Bulan 3'}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="text-center py-6 text-slate-400">
                    Tidak ada data sesuai filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.site}>
                    <td className="font-bold text-navy">{r.site}</td>
                    <td className="font-mono tabular-nums">{r.planDasarian || '-'}</td>
                    <td><RainKatLabel kat={r.planKat} /></td>
                    <td className="text-right font-mono tabular-nums font-semibold">
                      {r.actDasarian !== null ? fmtNum(r.actDasarian, 1) : '-'}
                    </td>
                    <td><RainKatLabel kat={r.actKat} /></td>
                    <td><RainAchLabel ach={r.ach} /></td>
                    <td className="text-right font-mono tabular-nums font-bold text-navy">
                      {r.mtdAct !== null ? fmtNum(r.mtdAct, 1) : '-'}
                    </td>
                    <td className="font-mono tabular-nums">{r.nextPlan || '-'}</td>
                    <td><RainKatLabel kat={r.nextKat} /></td>
                    <td>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="font-mono text-[11px]">{r.m1Plan || '-'}</span>
                        <RainKatLabel kat={r.m1Kat} />
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="font-mono text-[11px]">{r.m2Plan || '-'}</span>
                        <RainKatLabel kat={r.m2Kat} />
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="font-mono text-[11px]">{r.m3Plan || '-'}</span>
                        <RainKatLabel kat={r.m3Kat} />
                      </div>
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
