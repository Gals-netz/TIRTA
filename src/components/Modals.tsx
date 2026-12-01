import {useEffect} from 'react';
import {Check, Download, Gauge, MapPin, RotateCcw, Truck, X} from 'lucide-react';
import type {DashboardData} from '../types/dewatering';
import {
  fmtNum,
  fmtPct,
  getDistrictHydroStats,
  getEnrichedMudHandling,
  getSumpLookup,
  isInvalidKetahanan,
  normKey,
} from '../utils/dewatering';
import {SumpStatusLabel} from './StatusText';

function useEscapeClose(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);
}

interface SumpDetailModalProps {
  target: {distrik: string; sump: string} | null;
  appData: DashboardData;
  onClose: () => void;
}

export function SumpDetailModal({target, appData, onClose}: SumpDetailModalProps) {
  useEscapeClose(!!target, onClose);
  if (!target) return null;

  const key = normKey(target.distrik, target.sump);
  const sp = getSumpLookup(appData).get(key);
  const wps = (appData.waterPump || []).filter((w) => normKey(w.distrik, w.sump) === key);
  const mhs = getEnrichedMudHandling(appData.mudHandling || [], appData).filter(
    (m) => normKey(m.distrik, m.sump) === key,
  );

  const ketTxt = sp
    ? isInvalidKetahanan(sp)
      ? 'Data Tidak Valid (< -100 mm)'
      : sp.ketahanan === null
        ? '-'
        : `${fmtNum(sp.ketahanan, 1)} mm`
    : '-';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] md:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full md:max-w-4xl max-h-[88vh] rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        <div className="md:hidden pt-2.5 pb-1 bg-navy flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/30" />
        </div>

        <div className="bg-navy text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-teal-300">{target.distrik}</span>
              <span className="text-white/40">·</span>
              <SumpStatusLabel status={sp ? sp.status : 'NON-SP'} />
            </div>
            <h3 className="text-base md:text-lg font-bold tracking-tight mt-1 truncate">
              {target.sump}
            </h3>
            {sp ? (
              <p className="text-xs text-slate-300 mt-1 tabular-nums leading-relaxed">
                Kaps Konst <strong className="text-white font-mono">{fmtNum(sp.kapsKonst)} m³</strong> ·
                Lumpur <strong className="text-white font-mono">{fmtNum(sp.volMud)} m³</strong> ·
                Air <strong className="text-white font-mono">{fmtNum(sp.volAir)} m³</strong> ·
                Sisa <strong className="text-white font-mono">{fmtNum(sp.sisaKaps)} m³ ({fmtPct(sp.achSisa)})</strong> ·
                Ketahanan <strong className="text-white font-mono">{ketTxt}</strong>
              </p>
            ) : (
              <p className="text-xs text-slate-300 mt-1">
                Sump tidak terdaftar di sheet Sump Performance (data dari sheet operasional).
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup detail sump"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 text-slate-200 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 md:p-5 overflow-y-auto space-y-5 text-xs">
          {/* Water Pump Section */}
          <div>
            <h4 className="text-xs font-bold text-navy mb-2.5 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-tealcorp" />
              Unit Water Pump Terpasang ({wps.length} Line)
            </h4>
            {wps.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="pama-table">
                  <thead>
                    <tr>
                      <th>Line</th>
                      <th>SN</th>
                      <th>EGI</th>
                      <th>Sistem</th>
                      <th className="text-right">PA Plan/Act</th>
                      <th className="text-right">UA Plan/Act</th>
                      <th className="text-right">Debit</th>
                      <th className="text-right">Vol Plan</th>
                      <th className="text-right">Vol Act</th>
                      <th className="text-right">% Ach</th>
                      <th>Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wps.map((w, i) => {
                      const ach = w.volPlan > 0 ? (w.volAct / w.volPlan) * 100 : 0;
                      return (
                        <tr key={`${w.sn}-${i}`}>
                          <td className="font-mono tabular-nums">{w.line || '-'}</td>
                          <td className="font-mono font-bold text-navy">{w.sn || '-'}</td>
                          <td className="font-mono">{w.egi || '-'}</td>
                          <td>{w.sistem || '-'}</td>
                          <td className="text-right font-mono tabular-nums">
                            {w.paPlan.toFixed(0)}% /{' '}
                            <strong className={w.paAct < w.paPlan ? 'text-floodred' : 'text-tealcorp'}>
                              {w.paAct.toFixed(1)}%
                            </strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">
                            {w.uaPlan.toFixed(0)}% /{' '}
                            <strong className={w.uaAct < w.uaPlan ? 'text-warnamber' : 'text-tealcorp'}>
                              {w.uaAct.toFixed(1)}%
                            </strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">
                            {fmtNum(w.debitPlan)} / <strong>{fmtNum(w.debitAct)}</strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">{fmtNum(w.volPlan)}</td>
                          <td
                            className={`text-right font-mono tabular-nums font-bold ${w.volAct < w.volPlan ? 'text-warnamber' : 'text-tealcorp'}`}
                          >
                            {fmtNum(w.volAct)}
                          </td>
                          <td className="text-right font-mono tabular-nums font-bold">{ach.toFixed(1)}%</td>
                          <td className="text-slate-600">{w.problem || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-500">
                Tidak ada unit Water Pump tercatat pada sump ini.
              </div>
            )}
          </div>

          {/* Mud Handling Section */}
          <div>
            <h4 className="text-xs font-bold text-navy mb-2.5 flex items-center gap-2">
              <Truck className="w-4 h-4 text-warnamber" />
              Unit Mud Handling Terpasang ({mhs.length} Unit)
            </h4>
            {mhs.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="pama-table">
                  <thead>
                    <tr>
                      <th>Metode</th>
                      <th>SN</th>
                      <th>EGI</th>
                      <th className="text-right">PA Plan/Act</th>
                      <th className="text-right">UA Plan/Act</th>
                      <th className="text-right">Prodty</th>
                      <th className="text-right">SG</th>
                      <th className="text-right">Vol Plan</th>
                      <th className="text-right">Vol Act</th>
                      <th className="text-right">% Ach</th>
                      <th>Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mhs.map((m, i) => {
                      const ach = m.volPlan > 0 ? (m.volAct / m.volPlan) * 100 : 0;
                      const under = m.volAct < m.volPlan;
                      return (
                        <tr key={`${m.sn}-${i}`} className={under ? 'bg-amber-50/50' : ''}>
                          <td className="font-semibold text-navy whitespace-nowrap">{m.metode}</td>
                          <td className="font-mono font-bold text-navy">{m.sn || '-'}</td>
                          <td className="font-mono">{m.egi || '-'}</td>
                          <td className="text-right font-mono tabular-nums">
                            {m.paPlan.toFixed(0)}% /{' '}
                            <strong className={m.paAct < m.paPlan ? 'text-floodred' : 'text-tealcorp'}>
                              {m.paAct.toFixed(1)}%
                            </strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">
                            {m.uaPlan.toFixed(0)}% /{' '}
                            <strong className={m.uaAct < m.uaPlan ? 'text-warnamber' : 'text-tealcorp'}>
                              {m.uaAct.toFixed(1)}%
                            </strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">
                            {fmtNum(m.prodPlan)} / <strong>{fmtNum(m.prodAct)}</strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">
                            {m.sgPlan.toFixed(2)} / <strong>{m.sgAct.toFixed(2)}</strong>
                          </td>
                          <td className="text-right font-mono tabular-nums">{fmtNum(m.volPlan)}</td>
                          <td
                            className={`text-right font-mono tabular-nums font-bold ${under ? 'text-floodred' : 'text-tealcorp'}`}
                          >
                            {fmtNum(m.volAct)}
                          </td>
                          <td
                            className={`text-right font-mono tabular-nums font-bold ${under ? 'text-floodred' : 'text-tealcorp'}`}
                          >
                            {ach.toFixed(1)}%
                          </td>
                          <td className="text-slate-600">{m.problem || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-500">
                Tidak ada unit Mud Handling tercatat pada sump ini.
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 pb-safe flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-semibold transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

interface DistrictHydroModalProps {
  distrik: string | null;
  appData: DashboardData;
  onClose: () => void;
  onOpenSump: (distrik: string, sump: string) => void;
}

export function DistrictHydroModal({
  distrik,
  appData,
  onClose,
  onOpenSump,
}: DistrictHydroModalProps) {
  useEscapeClose(!!distrik, onClose);
  if (!distrik) return null;

  const hydro = getDistrictHydroStats(appData)[distrik] || {
    totalVolAir: 0,
    avgCh: 0,
    sumps: [],
  };
  const wps = (appData.waterPump || []).filter((w) => w.distrik === distrik);
  const avgUa = wps.length ? wps.reduce((a, b) => a + b.uaAct, 0) / wps.length : 0;
  const avgPa = wps.length ? wps.reduce((a, b) => a + b.paAct, 0) / wps.length : 0;

  const wpCountBySump: Record<string, number> = {};
  wps.forEach((w) => {
    const k = normKey(w.distrik, w.sump);
    wpCountBySump[k] = (wpCountBySump[k] || 0) + 1;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] md:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full md:max-w-3xl max-h-[86vh] rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        <div className="md:hidden pt-2.5 pb-1 bg-navy flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/30" />
        </div>

        <div className="bg-navy text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-teal-300">Rincian Hidrologi Distrik · {distrik}</div>
            <h3 className="text-base md:text-lg font-bold tracking-tight mt-0.5">
              Volume Air &amp; Curah Hujan per Sump
            </h3>
            <p className="text-xs text-slate-300 mt-1 tabular-nums">
              Vol. Air Existing <strong className="text-white font-mono">{fmtNum(hydro.totalVolAir)} m³</strong> ·
              CH Aktual <strong className="text-white font-mono">{fmtNum(hydro.avgCh, 1)} mm</strong> ·
              WP UA <strong className="text-white font-mono">{fmtPct(avgUa)}</strong> (PA {fmtPct(avgPa)})
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup rincian distrik"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-white/10 text-slate-200 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 md:p-5 overflow-y-auto text-xs">
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="pama-table">
              <thead>
                <tr>
                  <th>Nama Sump</th>
                  <th>Status</th>
                  <th className="text-right">Vol. Air (m³)</th>
                  <th className="text-right">CH Aktual (mm)</th>
                  <th className="text-right">Sisa (%)</th>
                  <th className="text-center">Unit WP</th>
                </tr>
              </thead>
              <tbody>
                {hydro.sumps.map((s) => {
                  const wC = wpCountBySump[normKey(s.distrik, s.sump)] || 0;
                  return (
                    <tr
                      key={s.sump}
                      className="cursor-pointer"
                      onClick={() => {
                        onClose();
                        onOpenSump(s.distrik, s.sump);
                      }}
                    >
                      <td className="font-bold text-navy underline decoration-dotted underline-offset-2">
                        {s.sump}
                      </td>
                      <td>
                        <SumpStatusLabel status={s.status} />
                      </td>
                      <td className="text-right font-mono tabular-nums font-bold text-navy">
                        {fmtNum(s.volAirClean)}
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-sky-700">
                        {fmtNum(s.ch, 1)}
                      </td>
                      <td className="text-right font-mono tabular-nums">{fmtPct(s.achSisa)}</td>
                      <td className="text-center font-mono tabular-nums font-semibold">{wC} line</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold text-navy">
                  <td colSpan={2} className="px-3 py-2.5">
                    Total / Rata-rata ({hydro.sumps.length} Sump)
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {fmtNum(hydro.totalVolAir)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-700">
                    {fmtNum(hydro.avgCh, 1)}
                  </td>
                  <td colSpan={2} className="px-3 py-2.5 text-right text-[11px] font-medium text-slate-500">
                    Ketuk baris untuk detail unit
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 pb-safe flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-semibold transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

interface SitePickerSheetProps {
  isOpen: boolean;
  selectedSite: string;
  operationalSites: string[];
  rainOnlySites: string[];
  onSelect: (site: string) => void;
  onClose: () => void;
}

export function SitePickerSheet({
  isOpen,
  selectedSite,
  operationalSites,
  rainOnlySites,
  onSelect,
  onClose,
}: SitePickerSheetProps) {
  useEscapeClose(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] md:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full md:max-w-md max-h-[82vh] rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        <div className="pt-2.5 pb-1 flex justify-center md:hidden">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-tealcorp" />
            <h3 className="text-sm font-bold text-navy">Pilih Site Operasional</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup pemilih site"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          <button
            onClick={() => {
              onSelect('ALL');
              onClose();
            }}
            className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition ${
              selectedSite === 'ALL'
                ? 'bg-navy text-white border-navy font-bold'
                : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 font-semibold'
            }`}
          >
            <span className="text-sm">Semua Site ({operationalSites.length})</span>
            {selectedSite === 'ALL' ? (
              <Check className="w-4 h-4 text-teal-300" />
            ) : (
              <RotateCcw className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div>
            <div className="text-xs font-semibold text-slate-500 mb-2">Site Operasional</div>
            <div className="grid grid-cols-3 gap-2">
              {operationalSites.map((site) => {
                const active = selectedSite === site;
                return (
                  <button
                    key={site}
                    onClick={() => {
                      onSelect(site);
                      onClose();
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition ${
                      active
                        ? 'bg-tealcorp text-white border-tealcorp shadow-xs'
                        : 'bg-white text-navy border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {site}
                  </button>
                );
              })}
            </div>
          </div>

          {rainOnlySites.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">Site BMKG Tambahan</div>
              <div className="grid grid-cols-3 gap-2">
                {rainOnlySites.map((site) => {
                  const active = selectedSite === site;
                  return (
                    <button
                      key={site}
                      onClick={() => {
                        onSelect(site);
                        onClose();
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition ${
                        active
                          ? 'bg-tealcorp text-white border-tealcorp'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {site}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface InstallGuideModalProps {
  isOpen: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  onNativeInstall: () => void;
  onClose: () => void;
}

export function InstallGuideModal({
  isOpen,
  isInstallable,
  isIOS,
  onNativeInstall,
  onClose,
}: InstallGuideModalProps) {
  useEscapeClose(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] md:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full md:max-w-md rounded-t-3xl md:rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="pt-2.5 pb-1 flex justify-center md:hidden">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="TIRTA"
              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200"
            />
            <div>
              <h3 className="text-sm font-bold text-navy">Install TIRTA di Android / HP</h3>
              <p className="text-xs text-slate-500">Mode aplikasi penuh &amp; jalan 100% offline</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup panduan install"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-slate-700">
          {isInstallable ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Perangkat kamu mendukung instalasi langsung. Ketuk tombol di bawah untuk memasang{' '}
                <strong className="text-navy">TIRTA</strong> ke layar utama Android
                sebagai aplikasi mandiri (tanpa bar browser).
              </p>
              <button
                onClick={async () => {
                  await onNativeInstall();
                  onClose();
                }}
                className="w-full min-h-[48px] rounded-xl bg-tealcorp hover:bg-teal-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
              >
                <Download className="w-4 h-4" />
                Install Sekarang
              </button>
            </div>
          ) : isIOS ? (
            <ol className="space-y-2.5 text-xs text-slate-600 list-decimal pl-4">
              <li>
                Buka aplikasi ini di <strong>Safari</strong> iPhone/iPad.
              </li>
              <li>
                Ketuk tombol <strong>Bagikan (Share)</strong> di toolbar bawah.
              </li>
              <li>
                Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>, lalu ketuk{' '}
                <strong>Tambah</strong>.
              </li>
            </ol>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600">
                Untuk memasang sebagai aplikasi Android di HP kamu:
              </p>
              <ol className="space-y-2 text-xs text-slate-700 list-decimal pl-4">
                <li>
                  Buka URL aplikasi ini di <strong>Google Chrome</strong> Android.
                </li>
                <li>
                  Ketuk menu titik tiga <strong>(⋮)</strong> di pojok kanan atas Chrome.
                </li>
                <li>
                  Pilih <strong>Install aplikasi</strong> atau{' '}
                  <strong>Tambahkan ke layar utama</strong>.
                </li>
              </ol>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                Setelah terpasang, seluruh 8 modul dashboard, grafik, dan impor file Excel (.xlsx)
                tetap berjalan <strong>100% offline</strong> di area tambang tanpa sinyal.
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 pb-safe bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-navy text-white text-xs font-semibold"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
