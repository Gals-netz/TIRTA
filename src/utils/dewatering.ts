import * as XLSX from 'xlsx';
import type {
  CatchmentItem,
  DashboardData,
  EnrichedMudHandlingItem,
  MudHandlingItem,
  OciItem,
  RainHeaders,
  RainItem,
  SettlingPondItem,
  SumpItem,
  SumpStatus,
  WaterPumpItem,
} from '../types/dewatering';

export const EXCLUDED_SITES = new Set(['BAYA', 'ABKL', 'KPCB', 'TOPB']);
export const STORAGE_KEY = 'pama_dewatering_dashboard_data_v1';

export function fmtNum(n: number | null | undefined, dec = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  return Number(n).toLocaleString('id-ID', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

export function fmtRp(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

export function fmtRpShort(n: number | null | undefined): string {
  if (!n) return 'Rp 0';
  if (Math.abs(n) >= 1e9) return 'Rp ' + (n / 1e9).toFixed(2).replace('.', ',') + ' M';
  if (Math.abs(n) >= 1e6) return 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' Jt';
  return fmtRp(n);
}

export function fmtPct(n: number | null | undefined, dec = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  return Number(n).toFixed(dec) + '%';
}

export function normKey(dist: string, sump: string): string {
  return `${String(dist || '').trim().toUpperCase()}||${String(sump || '').trim().toUpperCase()}`;
}

export function isIncompleteSump(s: SumpItem): boolean {
  return Number(s.ca) === 0 || Number(s.kapsKonst) <= 1;
}

export function isInvalidKetahanan(s: SumpItem): boolean {
  return s.ketahanan !== null && s.ketahanan !== undefined && Number(s.ketahanan) < -100;
}

export function getExcelInvalidRemarks(s: SumpItem): string[] {
  const out: string[] = [];
  if (String(s.val1 || '').toUpperCase() === 'TIDAK VALID') {
    out.push('Sisa kapasitas sump = Volume sump terkonstruksi');
  }
  if (String(s.val2 || '').toUpperCase() === 'TIDAK VALID') {
    out.push('Perhitungan kebutuhan kapasitas tidak sesuai CH dan CA');
  }
  if (String(s.val3 || '').toUpperCase() === 'TIDAK VALID') {
    out.push('Perhitungan volume air, lumpur, dan sisa kapasitas TIDAK VALID');
  }
  if (String(s.val4 || '').toUpperCase() === 'TIDAK VALID') {
    out.push('Elevasi lumpur di atas elevasi air');
  }
  return out;
}

export function getSumpRemarks(s: SumpItem): string[] {
  const notes = getExcelInvalidRemarks(s);
  if (isIncompleteSump(s)) notes.push('Data belum lengkap (CA=0 / Kap≤1 m³)');
  if (Number(s.kapsKonst) > 1 && Number(s.volMud) > Number(s.kapsKonst)) {
    notes.push('Lumpur over-capacity');
  }
  if (Number(s.volMud) < 0) notes.push('Volume lumpur negatif');
  if (Number(s.elvAir) < Number(s.elvMud) || Number(s.selisihElv) < 0) {
    notes.push('Elevasi air < elevasi lumpur');
  }
  if (isInvalidKetahanan(s)) notes.push('Ketahanan < -100 mm (Data Tidak Valid)');
  return Array.from(new Set(notes));
}

export function getActiveOperationalSites(appData: DashboardData): string[] {
  const set = new Set<string>();
  (appData.sump || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  (appData.catchment || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  (appData.waterPump || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  (appData.mudHandling || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  (appData.oci || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  (appData.settlingPond || []).forEach((x) => {
    if (x.distrik && !EXCLUDED_SITES.has(x.distrik)) set.add(x.distrik);
  });
  return Array.from(set).sort();
}

export function getSumpLookup(appData: DashboardData): Map<string, SumpItem> {
  const map = new Map<string, SumpItem>();
  (appData.sump || []).forEach((s) => map.set(normKey(s.distrik, s.sump), s));
  return map;
}

export function getEnrichedMudHandling(
  rows: MudHandlingItem[],
  appData: DashboardData,
): EnrichedMudHandlingItem[] {
  const spMap = getSumpLookup(appData);
  const seenKeys = new Set<string>();
  return rows.map((row) => {
    const key = normKey(row.distrik, row.sump);
    const sp = spMap.get(key);
    const synced = !!sp;
    const mudVolExisting = synced ? Number(sp.volMud || 0) : Number(row.mudVolManual || 0);
    const isFirstForSump = !seenKeys.has(key);
    seenKeys.add(key);
    return {
      ...row,
      mudVolExisting,
      mudVolSource: synced ? 'Sump Performance' : 'Input Manual',
      isFirstForSump,
      dedupKey: key,
      sumpStatus: sp ? sp.status : '-',
    };
  });
}

export interface DistrictHydroStat {
  totalVolAir: number;
  chSum: number;
  chCount: number;
  avgCh: number;
  sumps: Array<SumpItem & {volAirClean: number}>;
}

export function getDistrictHydroStats(appData: DashboardData): Record<string, DistrictHydroStat> {
  const map: Record<string, DistrictHydroStat> = {};
  (appData.sump || []).forEach((s) => {
    const d = s.distrik;
    if (!map[d]) map[d] = {totalVolAir: 0, chSum: 0, chCount: 0, avgCh: 0, sumps: []};
    const vAir = Math.max(0, Number(s.volAir || 0));
    map[d].totalVolAir += vAir;
    map[d].chSum += Number(s.ch || 0);
    map[d].chCount += 1;
    map[d].sumps.push({...s, volAirClean: vAir});
  });
  Object.keys(map).forEach((d) => {
    map[d].avgCh = map[d].chCount ? map[d].chSum / map[d].chCount : 0;
  });
  return map;
}

export function filterBySite<T extends object>(
  arr: T[],
  selectedSite: string,
  field: keyof T = 'distrik' as keyof T,
): T[] {
  if (selectedSite === 'ALL') return arr;
  return arr.filter((x) => String((x as Record<string, unknown>)[field as string] || '').toUpperCase() === selectedSite);
}

export function exportRowsToCSV(headers: string[], rows: Array<Array<string | number>>, filename: string): void {
  const escape = (val: string | number) => {
    const txt = String(val ?? '').replace(/\s+/g, ' ').trim();
    return `"${txt.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ===================== EXCEL PARSER (SHEETJS OFFLINE) =====================
function excelDateToStr(val: unknown): string {
  if (!val) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  let dt: Date | null = null;
  if (val instanceof Date) dt = val;
  else if (typeof val === 'number' && val > 20000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) dt = new Date(d.y, d.m - 1, d.d);
  }
  if (dt && !Number.isNaN(dt.getTime())) {
    return `${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}`;
  }
  return String(val).trim();
}

function cellVal(ws: XLSX.WorkSheet, r0: number, c0: number): unknown {
  const addr = XLSX.utils.encode_cell({r: r0, c: c0});
  const cell = ws[addr];
  return cell ? cell.v : null;
}

function numVal(v: unknown, def: number | null = null): number | null {
  if (v === null || v === undefined || v === '') return def;
  if (typeof v === 'number') return Number.isNaN(v) ? def : v;
  const s = String(v).trim();
  if (!s || s.startsWith('#')) return def;
  const n = Number(s.replace(/,/g, ''));
  return Number.isNaN(n) ? def : n;
}

function strVal(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

export function parseExcelWorkbook(wb: XLSX.WorkBook, filename: string): DashboardData {
  const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

  let periode = '-';
  let mingguKe = '-';
  if (wb.Sheets['Periode']) {
    const ws = wb.Sheets['Periode'];
    const sVal = cellVal(ws, 1, 2);
    const eVal = cellVal(ws, 1, 4);
    mingguKe = strVal(cellVal(ws, 2, 2)) || '-';
    if (typeof sVal === 'number' && typeof eVal === 'number') {
      const sd = XLSX.SSF.parse_date_code(sVal);
      const ed = XLSX.SSF.parse_date_code(eVal);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      if (sd && ed && sd.m === ed.m && sd.y === ed.y) {
        periode = `${sd.d} - ${ed.d} ${months[ed.m - 1]} ${ed.y}`;
      } else {
        periode = `${excelDateToStr(sVal)} - ${excelDateToStr(eVal)}`;
      }
    } else {
      periode = `${excelDateToStr(sVal)} - ${excelDateToStr(eVal)}`.replace(/^ - $/, '-');
    }
  }

  const rainHeaders: RainHeaders = {
    dasarianCurrLabel: 'Dasarian Berjalan',
    mtdLabel: 'MTD',
    dasarianNextTitle: 'Dasarian Berikutnya',
    dasarianNextSub: '',
    m1Label: 'Bulan +1',
    m2Label: 'Bulan +2',
    m3Label: 'Bulan +3',
  };
  const rain: RainItem[] = [];
  if (wb.Sheets['Rain Prediction']) {
    const ws = wb.Sheets['Rain Prediction'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:Q30');
    const rowMeta = ws['!rows'] || [];
    const colMeta = ws['!cols'] || [];
    const isRowHidden = (r: number) => !!(rowMeta[r] && rowMeta[r].hidden);
    const isColHidden = (c: number) => !!(colMeta[c] && colMeta[c].hidden);
    const getVis = (r: number, c: number) => (isColHidden(c) ? null : cellVal(ws, r, c));

    rainHeaders.dasarianCurrLabel = strVal(getVis(2, 2)) || rainHeaders.dasarianCurrLabel;
    rainHeaders.mtdLabel = strVal(getVis(2, 7)) || rainHeaders.mtdLabel;
    rainHeaders.dasarianNextTitle = strVal(getVis(1, 8)) || rainHeaders.dasarianNextTitle;
    rainHeaders.dasarianNextSub = strVal(getVis(2, 8)) || '';
    rainHeaders.m1Label = strVal(getVis(1, 10)) || rainHeaders.m1Label;
    rainHeaders.m2Label = strVal(getVis(1, 12)) || rainHeaders.m2Label;
    rainHeaders.m3Label = strVal(getVis(1, 14)) || rainHeaders.m3Label;

    for (let r = 4; r <= range.e.r; r++) {
      if (isRowHidden(r)) continue;
      const site = strVal(getVis(r, 1)).toUpperCase();
      if (!site || EXCLUDED_SITES.has(site)) continue;
      rain.push({
        site,
        planDasarian: strVal(getVis(r, 2)),
        planKat: strVal(getVis(r, 3)),
        actDasarian: numVal(getVis(r, 4), null),
        actKat: strVal(getVis(r, 5)),
        ach: strVal(getVis(r, 6)),
        mtdAct: numVal(getVis(r, 7), null),
        nextPlan: strVal(getVis(r, 8)),
        nextKat: strVal(getVis(r, 9)),
        m1Plan: strVal(getVis(r, 10)),
        m1Kat: strVal(getVis(r, 11)),
        m2Plan: strVal(getVis(r, 12)),
        m2Kat: strVal(getVis(r, 13)),
        m3Plan: strVal(getVis(r, 14)),
        m3Kat: strVal(getVis(r, 15)),
      });
    }
  }

  const oci: OciItem[] = [];
  if (wb.Sheets['OCI']) {
    const ws = wb.Sheets['OCI'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:N50');
    const mergeMap = new Map<string, unknown>();
    (ws['!merges'] || []).forEach((m) => {
      const top = cellVal(ws, m.s.r, m.s.c);
      for (let rr = m.s.r; rr <= m.e.r; rr++) {
        for (let cc = m.s.c; cc <= m.e.c; cc++) mergeMap.set(`${rr},${cc}`, top);
      }
    });
    const getOci = (r: number, c: number) => {
      const v = cellVal(ws, r, c);
      return v !== null && v !== undefined && v !== '' ? v : (mergeMap.get(`${r},${c}`) ?? null);
    };
    let lastDist = '';
    let lastPeriod = '';
    let lastWeek = '';
    let lastDrain = '';
    for (let r = 1; r <= range.e.r; r++) {
      let dist = strVal(getOci(r, 0)).toUpperCase();
      let period = strVal(getOci(r, 1));
      let week = strVal(getOci(r, 2));
      let drain = strVal(getOci(r, 3));
      const loc = strVal(getOci(r, 4));
      const remarks = strVal(getOci(r, 5));
      const score = numVal(getOci(r, 13), null);
      if (!loc && !drain && score === null) continue;
      if (dist) {
        lastDist = dist;
        lastDrain = '';
      } else {
        dist = lastDist;
      }
      if (period) lastPeriod = period;
      else period = lastPeriod;
      if (week) lastWeek = week;
      else week = lastWeek;
      if (drain) lastDrain = drain;
      else drain = lastDrain;
      if (!dist || EXCLUDED_SITES.has(dist)) continue;
      oci.push({
        distrik: dist,
        period,
        weekNo: week,
        drainageName: drain,
        locationName: loc,
        remarks,
        aliranAir: round2(numVal(getOci(r, 6), 0) ?? 0),
        dimensiParitan: round2(numVal(getOci(r, 7), 0) ?? 0),
        kebocoranTanggul: round2(numVal(getOci(r, 8), 0) ?? 0),
        geometriParitan: round2(numVal(getOci(r, 9), 0) ?? 0),
        sedimentasi: round2(numVal(getOci(r, 10), 0) ?? 0),
        planVsActual: round2(numVal(getOci(r, 11), 0) ?? 0),
        inletOutlet: round2(numVal(getOci(r, 12), 0) ?? 0),
        score: round2(score ?? 0),
      });
    }
  }

  const sump: SumpItem[] = [];
  if (wb.Sheets['Sump Performance']) {
    const ws = wb.Sheets['Sump Performance'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:Y250');
    for (let r = 5; r <= range.e.r; r++) {
      const dist = strVal(cellVal(ws, r, 1)).toUpperCase();
      const sName = strVal(cellVal(ws, r, 2));
      if (!dist || EXCLUDED_SITES.has(dist)) continue;
      if (!sName || sName === '0' || sName.toLowerCase() === 'tidak ditemukan') continue;

      const val1 = strVal(cellVal(ws, r, 8));
      const statusRaw = strVal(cellVal(ws, r, 9)).toUpperCase();
      const val2 = strVal(cellVal(ws, r, 12));
      const val3 = strVal(cellVal(ws, r, 17));
      const val4 = strVal(cellVal(ws, r, 21));
      const invCols: string[] = [];
      if (val1.toUpperCase() === 'TIDAK VALID') invCols.push('TIDAK VALID 1');
      if (val2.toUpperCase() === 'TIDAK VALID') invCols.push('TIDAK VALID 2');
      if (val3.toUpperCase() === 'TIDAK VALID') invCols.push('TIDAK VALID 3');
      if (val4.toUpperCase() === 'TIDAK VALID') invCols.push('TIDAK VALID 4');

      const ket = numVal(cellVal(ws, r, 10), null);
      const validStatus: SumpStatus =
        statusRaw === 'FLOOD' || statusRaw === 'TIDAK AMAN' || statusRaw === 'AMAN'
          ? statusRaw
          : 'AMAN';

      sump.push({
        distrik: dist,
        sump: sName,
        ca: round2(numVal(cellVal(ws, r, 3), 0) ?? 0),
        ku5: round2(numVal(cellVal(ws, r, 4), 0) ?? 0),
        achKaps: round2((numVal(cellVal(ws, r, 5), 0) ?? 0) * 100),
        achSisa: round2((numVal(cellVal(ws, r, 7), 0) ?? 0) * 100),
        status: validStatus,
        ketahanan: ket !== null ? round2(ket) : null,
        kebKaps: round2(numVal(cellVal(ws, r, 11), 0) ?? 0),
        kapsKonst: round2(numVal(cellVal(ws, r, 13), 0) ?? 0),
        volMud: round2(numVal(cellVal(ws, r, 14), 0) ?? 0),
        volAir: round2(numVal(cellVal(ws, r, 15), 0) ?? 0),
        sisaKaps: round2(numVal(cellVal(ws, r, 16), 0) ?? 0),
        elvMud: round2(numVal(cellVal(ws, r, 18), 0) ?? 0),
        elvAir: round2(numVal(cellVal(ws, r, 19), 0) ?? 0),
        selisihElv: round2(numVal(cellVal(ws, r, 20), 0) ?? 0),
        ch: round2(numVal(cellVal(ws, r, 22), 0) ?? 0),
        val1,
        val2,
        val3,
        val4,
        isExcelInvalid: invCols.length > 0,
        excelInvalidCols: invCols,
      });
    }
  }

  let costDewatering = 0.105;
  let kurs = 18000;
  const catchment: CatchmentItem[] = [];
  if (wb.Sheets['Catchment Area']) {
    const ws = wb.Sheets['Catchment Area'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:P240');
    costDewatering = numVal(cellVal(ws, 2, 14), 0.105) ?? 0.105;
    kurs = numVal(cellVal(ws, 3, 14), 18000) ?? 18000;
    for (let r = 3; r <= range.e.r; r++) {
      const dist = strVal(cellVal(ws, r, 1)).toUpperCase();
      const pit = strVal(cellVal(ws, r, 2));
      if (!dist || EXCLUDED_SITES.has(dist) || !pit || pit.toUpperCase() === 'TOTAL') continue;
      const caVal = numVal(cellVal(ws, r, 3), null);
      const bdyVal = numVal(cellVal(ws, r, 4), null);
      if (caVal === null && bdyVal === null) continue;
      catchment.push({
        distrik: dist,
        pit,
        ca: round2(caVal || 0),
        bdy: round2(bdyVal || 0),
        ratioPct: round2((numVal(cellVal(ws, r, 5), 0) ?? 0) * 100),
        overCa: round2(numVal(cellVal(ws, r, 6), 0) ?? 0),
        ch: round2(numVal(cellVal(ws, r, 7), 0) ?? 0),
        overVol: round2(numVal(cellVal(ws, r, 8), 0) ?? 0),
        overUsd: round2(numVal(cellVal(ws, r, 9), 0) ?? 0),
        overRp: round2(numVal(cellVal(ws, r, 10), 0) ?? 0),
      });
    }
  }

  const waterPump: WaterPumpItem[] = [];
  if (wb.Sheets['Water Pump Performance']) {
    const ws = wb.Sheets['Water Pump Performance'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:R250');
    let lastDist = '';
    let lastSump = '';
    let lastPit = '';
    for (let r = 4; r <= range.e.r; r++) {
      const dist = strVal(cellVal(ws, r, 1)).toUpperCase();
      let pit = strVal(cellVal(ws, r, 2));
      let sName = strVal(cellVal(ws, r, 3));
      const sistem = strVal(cellVal(ws, r, 4));
      const line = strVal(cellVal(ws, r, 5));
      const sn = strVal(cellVal(ws, r, 6));
      const egi = strVal(cellVal(ws, r, 7));
      if (!dist || EXCLUDED_SITES.has(dist) || (!sn && !egi && !sistem) || sName.toLowerCase() === 'tidak ditemukan') {
        continue;
      }
      if (dist !== lastDist) {
        lastDist = dist;
        lastSump = '';
        lastPit = '';
      }
      if (sName) lastSump = sName;
      else sName = lastSump;
      if (pit) lastPit = pit;
      else pit = lastPit;
      waterPump.push({
        distrik: dist,
        pit,
        sump: sName,
        sistem,
        line,
        sn,
        egi,
        paPlan: round2((numVal(cellVal(ws, r, 8), 0) ?? 0) * 100),
        paAct: round2((numVal(cellVal(ws, r, 9), 0) ?? 0) * 100),
        uaPlan: round2((numVal(cellVal(ws, r, 10), 0) ?? 0) * 100),
        uaAct: round2((numVal(cellVal(ws, r, 11), 0) ?? 0) * 100),
        debitPlan: round2(numVal(cellVal(ws, r, 12), 0) ?? 0),
        debitAct: round2(numVal(cellVal(ws, r, 13), 0) ?? 0),
        volPlan: round2(numVal(cellVal(ws, r, 14), 0) ?? 0),
        volAct: round2(numVal(cellVal(ws, r, 15), 0) ?? 0),
        problem: strVal(cellVal(ws, r, 16)),
      });
    }
  }

  const mudHandling: MudHandlingItem[] = [];
  if (wb.Sheets['Mud Handling Performance']) {
    const ws = wb.Sheets['Mud Handling Performance'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:T250');
    let lastDist = '';
    let lastSump = '';
    let lastPit = '';
    let lastVol = 0;
    for (let r = 4; r <= range.e.r; r++) {
      const dist = strVal(cellVal(ws, r, 1)).toUpperCase();
      let pit = strVal(cellVal(ws, r, 2));
      let sName = strVal(cellVal(ws, r, 3));
      let mudVolManual = numVal(cellVal(ws, r, 4), null);
      const metode = strVal(cellVal(ws, r, 5));
      const sn = strVal(cellVal(ws, r, 6));
      const egi = strVal(cellVal(ws, r, 7));
      if (!dist || EXCLUDED_SITES.has(dist) || (!sn && !egi && !metode) || sName.toLowerCase() === 'tidak ditemukan') {
        continue;
      }
      if (dist !== lastDist) {
        lastDist = dist;
        lastSump = '';
        lastPit = '';
        lastVol = 0;
      }
      if (sName) {
        lastSump = sName;
        lastVol = mudVolManual ?? 0;
      } else {
        sName = lastSump;
        if (mudVolManual === null) mudVolManual = lastVol;
      }
      if (pit) lastPit = pit;
      else pit = lastPit;
      mudHandling.push({
        distrik: dist,
        pit,
        sump: sName,
        mudVolManual: round2(mudVolManual || 0),
        metode,
        sn,
        egi,
        paPlan: round2((numVal(cellVal(ws, r, 8), 0) ?? 0) * 100),
        paAct: round2((numVal(cellVal(ws, r, 9), 0) ?? 0) * 100),
        uaPlan: round2((numVal(cellVal(ws, r, 10), 0) ?? 0) * 100),
        uaAct: round2((numVal(cellVal(ws, r, 11), 0) ?? 0) * 100),
        prodPlan: round2(numVal(cellVal(ws, r, 12), 0) ?? 0),
        prodAct: round2(numVal(cellVal(ws, r, 13), 0) ?? 0),
        sgPlan: round2(numVal(cellVal(ws, r, 14), 0) ?? 0),
        sgAct: round2(numVal(cellVal(ws, r, 15), 0) ?? 0),
        volPlan: round2(numVal(cellVal(ws, r, 16), 0) ?? 0),
        volAct: round2(numVal(cellVal(ws, r, 17), 0) ?? 0),
        problem: strVal(cellVal(ws, r, 18)),
      });
    }
  }

  const settlingPond: SettlingPondItem[] = [];
  if (wb.Sheets['Settling Pond']) {
    const ws = wb.Sheets['Settling Pond'];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:H240');
    for (let r = 3; r <= range.e.r; r++) {
      const dist = strVal(cellVal(ws, r, 1)).toUpperCase();
      const lokasi = strVal(cellVal(ws, r, 2));
      if (!dist || EXCLUDED_SITES.has(dist) || !lokasi || lokasi.toUpperCase() === 'TOTAL') continue;
      const kap = numVal(cellVal(ws, r, 3), null);
      const mud = numVal(cellVal(ws, r, 4), null);
      if (kap === null && mud === null) continue;
      const kVal = kap || 0;
      const mVal = mud || 0;
      const sisa = numVal(cellVal(ws, r, 5), kVal - mVal) ?? kVal - mVal;
      const pctRaw = numVal(cellVal(ws, r, 6), null);
      let sisaPct = 0;
      if (pctRaw === null) sisaPct = kVal > 0 ? (sisa / kVal) * 100 : 0;
      else sisaPct = Math.abs(pctRaw) <= 2 ? pctRaw * 100 : pctRaw;
      settlingPond.push({
        distrik: dist,
        lokasi,
        kapasitas: round2(kVal),
        volMud: round2(mVal),
        sisaKaps: round2(sisa),
        sisaPct: round2(sisaPct),
        catatan: strVal(cellVal(ws, r, 7)),
      });
    }
  }

  return {
    meta: {periode, mingguKe, costDewatering, kurs, sourceFile: filename},
    rainHeaders,
    rain,
    oci,
    sump,
    catchment,
    waterPump,
    mudHandling,
    settlingPond,
  };
}
