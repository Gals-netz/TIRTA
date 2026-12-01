import {useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent} from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  CloudRain,
  Download,
  Droplets,
  FileSpreadsheet,
  Filter,
  Gauge,
  Grid,
  LayoutDashboard,
  Layers,
  MapPin,
  Printer,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Truck,
  Upload,
  Waves,
  WifiOff,
  X,
} from 'lucide-react';
import defaultDataJson from './data/defaultData.json';
import type {DashboardData, TabId} from './types/dewatering';
import {
  STORAGE_KEY,
  filterBySite,
  getActiveOperationalSites,
  parseExcelWorkbook,
} from './utils/dewatering';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePWAInstall} from './hooks/usePWAInstall';
import {
  DistrictHydroModal,
  InstallGuideModal,
  SitePickerSheet,
  SumpDetailModal,
} from './components/Modals';
import {Tab1Executive} from './components/tabs/Tab1Executive';
import {Tab2Rain} from './components/tabs/Tab2Rain';
import {Tab3Oci} from './components/tabs/Tab3Oci';
import {Tab4Catchment} from './components/tabs/Tab4Catchment';
import {Tab5Sump} from './components/tabs/Tab5Sump';
import {Tab6WaterPump} from './components/tabs/Tab6WaterPump';
import {Tab7MudHandling} from './components/tabs/Tab7MudHandling';
import {Tab8SettlingPond} from './components/tabs/Tab8SettlingPond';

const DEFAULT_DATA = defaultDataJson as unknown as DashboardData;

interface ModuleMeta {
  id: TabId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}

const MODULES: ModuleMeta[] = [
  {
    id: 'tab1',
    label: 'Ringkasan Eksekutif',
    shortLabel: 'Ringkasan',
    subtitle: 'Status sump, over-cost CA, OCI & performa pompa',
    icon: LayoutDashboard,
  },
  {
    id: 'tab2',
    label: 'Prediksi Curah Hujan',
    shortLabel: 'Hujan',
    subtitle: 'Outlook BMKG Dasarian & 3 Bulan',
    icon: CloudRain,
  },
  {
    id: 'tab3',
    label: 'Outer Drainage (OCI)',
    shortLabel: 'OCI',
    subtitle: 'Kepatuhan inspeksi & skor 7 parameter',
    icon: ShieldCheck,
  },
  {
    id: 'tab4',
    label: 'Catchment Area & Cost',
    shortLabel: 'Catchment',
    subtitle: 'Rasio CA/BDY & kalkulator potensi over-cost',
    icon: Layers,
  },
  {
    id: 'tab5',
    label: 'Kapasitas Sump',
    shortLabel: 'Sump',
    subtitle: 'Ketahanan hujan, kapasitas & validasi data',
    icon: Droplets,
  },
  {
    id: 'tab6',
    label: 'Performa Water Pump',
    shortLabel: 'Pompa',
    subtitle: 'Korelasi hidrologi, PA/UA & daftar unit pompa',
    icon: Gauge,
  },
  {
    id: 'tab7',
    label: 'Performa Mud Handling',
    shortLabel: 'Lumpur',
    subtitle: 'Sinkronisasi volume lumpur & capaian unit',
    icon: Truck,
  },
  {
    id: 'tab8',
    label: 'Settling Pond',
    shortLabel: 'Settling',
    subtitle: 'Sisa kapasitas, sedimentasi & perawatan kolam',
    icon: Waves,
  },
];

function loadInitialData(): {data: DashboardData; isCustom: boolean} {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DashboardData;
      if (parsed && parsed.meta && Array.isArray(parsed.sump)) {
        return {data: parsed, isCustom: true};
      }
    }
  } catch {
    // Fallback to embedded default data
  }
  return {data: DEFAULT_DATA, isCustom: false};
}

export default function App() {
  const initial = useMemo(() => loadInitialData(), []);
  const [appData, setAppData] = useState<DashboardData>(initial.data);
  const [isCustomData, setIsCustomData] = useState<boolean>(initial.isCustom);
  const [activeTab, setActiveTab] = useState<TabId>('tab1');
  const [selectedSite, setSelectedSite] = useState<string>('ALL');

  const [sumpModalTarget, setSumpModalTarget] = useState<{distrik: string; sump: string} | null>(null);
  const [districtHydroTarget, setDistrictHydroTarget] = useState<string | null>(null);
  const [sitePickerOpen, setSitePickerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreMenuOpen]);

  const operationalSites = useMemo(() => getActiveOperationalSites(appData), [appData]);
  const rainOnlySites = useMemo(() => {
    const opSet = new Set(operationalSites);
    return Array.from(
      new Set((appData.rain || []).map((r) => r.site).filter((s) => s && !opSet.has(s))),
    ).sort();
  }, [appData.rain, operationalSites]);

  // Live module alert counts respecting selectedSite
  const alertCounts = useMemo(() => {
    const sumps = filterBySite(appData.sump || [], selectedSite);
    const sumpAttn = sumps.filter((s) => s.status === 'FLOOD' || s.status === 'TIDAK AMAN').length;
    const ocis = filterBySite(appData.oci || [], selectedSite);
    const ociFindings = ocis.filter((o) => o.score < 100 || (o.remarks && o.remarks.trim() !== '')).length;
    const sps = filterBySite(appData.settlingPond || [], selectedSite);
    const spMaint = sps.filter((r) => (r.catatan && r.catatan.trim() !== '') || r.sisaPct < 50).length;
    return {sumpAttn, ociFindings, spMaint};
  }, [appData.oci, appData.settlingPond, appData.sump, selectedSite]);

  const activeModule = useMemo(
    () => MODULES.find((m) => m.id === activeTab) ?? MODULES[0],
    [activeTab],
  );

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setMoreMenuOpen(false);
    if (mainRef.current) {
      mainRef.current.scrollTo({top: 0, behavior: 'smooth'});
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleExcelFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
        showToast('Format file harus .xlsx atau .xls');
        return;
      }
      try {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, {type: 'array'});
        const parsed = parseExcelWorkbook(wb, file.name);
        const totalRows =
          parsed.sump.length +
          parsed.waterPump.length +
          parsed.catchment.length +
          parsed.rain.length +
          parsed.oci.length +
          parsed.mudHandling.length +
          parsed.settlingPond.length;
        if (totalRows === 0) {
          showToast('Sheet Excel tidak sesuai template PAMA Dewatering');
          return;
        }
        setAppData(parsed);
        setIsCustomData(true);
        setSelectedSite('ALL');
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore storage quota issues while keeping in-memory data active
        }
        showToast(
          `Excel dimuat: ${parsed.sump.length} sump, ${parsed.waterPump.length} pompa (${parsed.meta.periode})`,
        );
      } catch {
        showToast('Gagal membaca file Excel. Pastikan file tidak terenkripsi.');
      }
    },
    [showToast],
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleExcelFile(file);
    }
    e.target.value = '';
  };

  const handleResetDefault = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setAppData(DEFAULT_DATA);
    setIsCustomData(false);
    setSelectedSite('ALL');
    setMoreMenuOpen(false);
    showToast('Data dikembalikan ke laporan default PAMA');
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        showToast('Aplikasi TIRTA sedang dipasang di perangkat');
        setMoreMenuOpen(false);
        return;
      }
    }
    setMoreMenuOpen(false);
    setInstallModalOpen(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleExcelFile(file);
    }
  };

  const getModuleBadgeCount = (id: TabId): number => {
    if (id === 'tab5') return alertCounts.sumpAttn;
    if (id === 'tab3') return alertCounts.ociFindings;
    if (id === 'tab8') return alertCounts.spMaint;
    return 0;
  };

  const isMoreTabActive =
    activeTab === 'tab3' || activeTab === 'tab4' || activeTab === 'tab7' || activeTab === 'tab8';

  return (
    <div
      className="min-h-screen bg-slate-100 text-slate-900 flex flex-col lg:flex-row"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden Excel File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* ===================== DESKTOP SIDEBAR (lg+) ===================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-navy text-white border-r border-navy-dark no-print">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="TIRTA"
            className="w-10 h-10 rounded-xl object-cover shadow-sm shrink-0 border border-white/15"
          />
          <div className="min-w-0">
            <div className="text-base font-extrabold tracking-tight leading-tight truncate">
              TIRTA
            </div>
            <div className="text-[11px] text-teal-300 font-medium truncate">
              Dewatering Control
            </div>
          </div>
        </div>

        {/* Period & Data Source Meta */}
        <div className="px-4 py-3 border-b border-white/10 bg-navy-dark/40 text-[11px] space-y-1">
          <div className="flex items-center justify-between text-slate-300">
            <span>Periode</span>
            <span className="font-semibold text-white">{appData.meta.periode}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span>Minggu</span>
            <span className="font-mono font-semibold text-teal-300">{appData.meta.mingguKe}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400 pt-0.5">
            <span>Sumber</span>
            <span className="truncate max-w-[130px] text-right text-slate-200" title={appData.meta.sourceFile}>
              {isCustomData ? 'Excel Lokal' : 'Data Default'}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Modul Dashboard">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeTab === mod.id;
            const badge = getModuleBadgeCount(mod.id);
            return (
              <button
                key={mod.id}
                onClick={() => handleSelectTab(mod.id)}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition ${
                  active
                    ? 'bg-tealcorp text-white font-bold shadow-xs'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs truncate">{mod.label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : mod.id === 'tab5'
                          ? 'bg-floodred/90 text-white'
                          : 'bg-white/10 text-amber-300'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Actions */}
        <div className="p-3 border-t border-white/10 space-y-2 bg-navy-dark/30">
          {!isInstalled && (
            <button
              onClick={() => void handleInstallAction()}
              className="w-full py-2.5 px-3 rounded-xl bg-tealcorp/20 hover:bg-tealcorp/30 border border-teal-400/30 text-teal-200 text-xs font-bold flex items-center justify-center gap-2 transition"
            >
              <Smartphone className="w-4 h-4" />
              Install Aplikasi Android
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => window.print()}
              className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              onClick={handleResetDefault}
              disabled={!isCustomData}
              className="py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </aside>

      {/* ===================== MAIN CONTENT SHELL ===================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Offline Banner — rendered ONLY when offline */}
        {!isOnline && (
          <div className="bg-amber-600 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 no-print">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Mode Offline Aktif — Data tersimpan lokal &amp; impor Excel tetap berfungsi</span>
          </div>
        )}

        {/* MOBILE TOP APP BAR (< lg) — compact 56px */}
        <header className="lg:hidden sticky top-0 z-30 h-14 pt-safe bg-navy text-white px-3.5 flex items-center justify-between gap-2 shadow-sm no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="TIRTA"
              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/15"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-bold leading-tight truncate">{activeModule.shortLabel}</h1>
              <div className="text-[11px] text-slate-300 truncate leading-tight">
                TIRTA · {appData.meta.periode}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Site Filter Trigger */}
            <button
              onClick={() => setSitePickerOpen(true)}
              aria-label="Filter site operasional"
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                selectedSite === 'ALL'
                  ? 'bg-white/10 border-white/15 text-white'
                  : 'bg-tealcorp border-teal-400 text-white'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{selectedSite === 'ALL' ? 'Semua' : selectedSite}</span>
            </button>

            {/* Quick Excel Upload */}
            <button
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload file Excel"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white transition"
            >
              <Upload className="w-4 h-4" />
            </button>

            {/* Quick Install Button when not installed */}
            {!isInstalled && (
              <button
                onClick={() => void handleInstallAction()}
                aria-label="Install Aplikasi Android"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-tealcorp text-white transition"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* DESKTOP TOP BAR (lg+) */}
        <header className="hidden lg:flex sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-6 items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-navy tracking-tight leading-tight truncate">
              {activeModule.label}
            </h1>
            <p className="text-xs text-slate-500 truncate">{activeModule.subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Global Site Filter */}
            <button
              onClick={() => setSitePickerOpen(true)}
              className={`h-10 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition ${
                selectedSite === 'ALL'
                  ? 'bg-slate-50 border-slate-300 text-navy hover:bg-slate-100'
                  : 'bg-teal-50 border-tealcorp text-tealcorp'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>
                Site: {selectedSite === 'ALL' ? `Semua (${operationalSites.length})` : selectedSite}
              </span>
            </button>

            {selectedSite !== 'ALL' && (
              <button
                onClick={() => setSelectedSite('ALL')}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 flex items-center gap-1 transition"
                title="Reset filter site"
              >
                <X className="w-3.5 h-3.5" />
                Reset
              </button>
            )}

            {/* Primary Upload Excel Action */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 rounded-xl bg-navy hover:bg-navy-light text-white text-xs font-bold flex items-center gap-2 shadow-xs transition"
            >
              <FileSpreadsheet className="w-4 h-4 text-teal-300" />
              <span>Upload Excel (.xlsx)</span>
            </button>
          </div>
        </header>

        {/* Active Site Filter Bar on Mobile when filtered */}
        {selectedSite !== 'ALL' && (
          <div className="lg:hidden bg-teal-50 border-b border-teal-200 px-4 py-2 flex items-center justify-between text-xs no-print">
            <span className="font-semibold text-teal-900">
              Menampilkan data khusus site <strong className="font-mono">{selectedSite}</strong>
            </span>
            <button
              onClick={() => setSelectedSite('ALL')}
              className="px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-900 font-bold text-[11px]"
            >
              Tampilkan Semua
            </button>
          </div>
        )}

        {/* Print Header (visible only when printing) */}
        <div className="hidden print:block px-6 py-4 border-b border-slate-300">
          <div className="text-lg font-bold text-navy">
            TIRTA — Dewatering Control Dashboard · {activeModule.label}
          </div>
          <div className="text-xs text-slate-600">
            Periode: {appData.meta.periode} ({appData.meta.mingguKe}) · Site:{' '}
            {selectedSite === 'ALL' ? 'Semua Site' : selectedSite} · Sumber: {appData.meta.sourceFile}
          </div>
        </div>

        {/* MAIN CONTENT AREA */}
        <main
          ref={mainRef}
          className="flex-1 w-full max-w-[1600px] mx-auto px-3.5 py-4 lg:px-6 lg:py-5 pb-24 lg:pb-8"
        >
          {activeTab === 'tab1' && (
            <Tab1Executive
              appData={appData}
              selectedSite={selectedSite}
              onOpenSump={(distrik, sump) => setSumpModalTarget({distrik, sump})}
            />
          )}
          {activeTab === 'tab2' && (
            <Tab2Rain appData={appData} selectedSite={selectedSite} onToast={showToast} />
          )}
          {activeTab === 'tab3' && (
            <Tab3Oci appData={appData} selectedSite={selectedSite} onToast={showToast} />
          )}
          {activeTab === 'tab4' && (
            <Tab4Catchment appData={appData} selectedSite={selectedSite} onToast={showToast} />
          )}
          {activeTab === 'tab5' && (
            <Tab5Sump
              appData={appData}
              selectedSite={selectedSite}
              onOpenSump={(distrik, sump) => setSumpModalTarget({distrik, sump})}
              onToast={showToast}
            />
          )}
          {activeTab === 'tab6' && (
            <Tab6WaterPump
              appData={appData}
              selectedSite={selectedSite}
              onOpenSump={(distrik, sump) => setSumpModalTarget({distrik, sump})}
              onOpenDistrictHydro={(distrik) => setDistrictHydroTarget(distrik)}
              onToast={showToast}
            />
          )}
          {activeTab === 'tab7' && (
            <Tab7MudHandling
              appData={appData}
              selectedSite={selectedSite}
              onOpenSump={(distrik, sump) => setSumpModalTarget({distrik, sump})}
              onToast={showToast}
            />
          )}
          {activeTab === 'tab8' && (
            <Tab8SettlingPond appData={appData} selectedSite={selectedSite} onToast={showToast} />
          )}
        </main>
      </div>

      {/* ===================== MOBILE ANDROID BOTTOM NAVIGATION (< lg) ===================== */}
      <nav
        aria-label="Navigasi Utama Android"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-safe shadow-[0_-2px_12px_rgba(15,41,66,0.08)] no-print"
      >
        <div className="grid grid-cols-5 h-16">
          {[
            {id: 'tab1' as TabId, label: 'Ringkasan', icon: LayoutDashboard, badge: 0},
            {id: 'tab5' as TabId, label: 'Sump', icon: Droplets, badge: alertCounts.sumpAttn},
            {id: 'tab6' as TabId, label: 'Pompa', icon: Gauge, badge: 0},
            {id: 'tab2' as TabId, label: 'Hujan', icon: CloudRain, badge: 0},
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !moreMenuOpen;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-navy font-bold' : 'text-slate-500 font-medium'
                }`}
              >
                {active && <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-tealcorp" />}
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'text-tealcorp' : ''}`} />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-floodred text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none">{item.label}</span>
              </button>
            );
          })}

          {/* 5th Item: Menu / Semua Modul */}
          <button
            onClick={() => setMoreMenuOpen((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition ${
              moreMenuOpen || isMoreTabActive ? 'text-navy font-bold' : 'text-slate-500 font-medium'
            }`}
          >
            {(moreMenuOpen || isMoreTabActive) && (
              <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-tealcorp" />
            )}
            <Grid className={`w-5 h-5 ${moreMenuOpen || isMoreTabActive ? 'text-tealcorp' : ''}`} />
            <span className="text-[11px] leading-none">Menu</span>
          </button>
        </div>
      </nav>

      {/* ===================== MOBILE ANDROID "MENU / SEMUA MODUL" BOTTOM SHEET ===================== */}
      {moreMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px] flex items-end no-print"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreMenuOpen(false);
          }}
        >
          <div className="bg-white w-full max-h-[86vh] rounded-t-3xl shadow-2xl flex flex-col overflow-hidden border-t border-slate-200">
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-navy">Semua Modul &amp; Alat</h2>
                <p className="text-xs text-slate-500">
                  {appData.meta.periode} · {appData.meta.mingguKe}
                </p>
              </div>
              <button
                onClick={() => setMoreMenuOpen(false)}
                aria-label="Tutup menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 pb-safe">
              {/* 8 Modules Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {MODULES.map((mod) => {
                  const Icon = mod.icon;
                  const active = activeTab === mod.id;
                  const badge = getModuleBadgeCount(mod.id);
                  return (
                    <button
                      key={mod.id}
                      onClick={() => handleSelectTab(mod.id)}
                      className={`min-h-[60px] p-3 rounded-2xl border text-left flex items-start gap-2.5 transition ${
                        active
                          ? 'bg-navy text-white border-navy shadow-xs'
                          : 'bg-slate-50 text-navy border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-tealcorp text-white' : 'bg-white text-tealcorp border border-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold leading-tight line-clamp-2">
                            {mod.label}
                          </span>
                          {badge > 0 && (
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md shrink-0 tabular-nums ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : mod.id === 'tab5'
                                    ? 'bg-red-100 text-floodred'
                                    : 'bg-amber-100 text-warnamber'
                              }`}
                            >
                              {badge}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Operational Tools */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-500">Data &amp; Aplikasi</div>
                <button
                  onClick={() => {
                    setMoreMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-navy text-white text-xs font-bold flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-4 h-4 text-teal-300" />
                    Import Laporan Excel (.xlsx)
                  </span>
                  <Upload className="w-4 h-4 text-teal-300" />
                </button>

                {!isInstalled && (
                  <button
                    onClick={() => void handleInstallAction()}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-tealcorp text-white text-xs font-bold flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2.5">
                      <Smartphone className="w-4 h-4" />
                      Install ke Layar Utama Android
                    </span>
                    <Download className="w-4 h-4" />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      window.print();
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-navy text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Printer className="w-4 h-4" />
                    Cetak / PDF
                  </button>
                  <button
                    onClick={handleResetDefault}
                    disabled={!isCustomData}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-100 disabled:opacity-40 text-navy text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset Default
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== DRAG & DROP EXCEL OVERLAY ===================== */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-navy/80 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none no-print">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl border-2 border-dashed border-tealcorp">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 text-tealcorp flex items-center justify-center mb-3">
              <FileSpreadsheet className="w-7 h-7" />
            </div>
            <div className="text-base font-bold text-navy">Lepas File Excel di Sini</div>
            <p className="text-xs text-slate-500 mt-1">
              File .xlsx / .xls PAMA Dewatering akan diproses 100% lokal di perangkat kamu.
            </p>
          </div>
        </div>
      )}

      {/* ===================== MODALS & SHEETS ===================== */}
      <SumpDetailModal
        target={sumpModalTarget}
        appData={appData}
        onClose={() => setSumpModalTarget(null)}
      />

      <DistrictHydroModal
        distrik={districtHydroTarget}
        appData={appData}
        onClose={() => setDistrictHydroTarget(null)}
        onOpenSump={(distrik, sump) => setSumpModalTarget({distrik, sump})}
      />

      <SitePickerSheet
        isOpen={sitePickerOpen}
        selectedSite={selectedSite}
        operationalSites={operationalSites}
        rainOnlySites={rainOnlySites}
        onSelect={setSelectedSite}
        onClose={() => setSitePickerOpen(false)}
      />

      <InstallGuideModal
        isOpen={installModalOpen}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onNativeInstall={async () => {
          const accepted = await install();
          if (accepted) {
            showToast('Aplikasi TIRTA sedang dipasang di perangkat');
          }
        }}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* ===================== TOAST NOTIFICATION ===================== */}
      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] no-print">
          <div className="bg-navy text-white px-4 py-2.5 rounded-2xl shadow-xl border border-white/15 flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}
