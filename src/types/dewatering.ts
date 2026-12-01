export type TabId =
  | 'tab1'
  | 'tab2'
  | 'tab3'
  | 'tab4'
  | 'tab5'
  | 'tab6'
  | 'tab7'
  | 'tab8';

export interface DashboardMeta {
  periode: string;
  mingguKe: string;
  costDewatering: number;
  kurs: number;
  sourceFile: string;
}

export interface RainHeaders {
  dasarianCurrLabel: string;
  mtdLabel: string;
  dasarianNextTitle: string;
  dasarianNextSub: string;
  m1Label: string;
  m2Label: string;
  m3Label: string;
}

export interface RainItem {
  site: string;
  planDasarian: string;
  planKat: string;
  actDasarian: number | null;
  actKat: string;
  ach: string;
  mtdAct: number | null;
  nextPlan: string;
  nextKat: string;
  m1Plan: string;
  m1Kat: string;
  m2Plan: string;
  m2Kat: string;
  m3Plan: string;
  m3Kat: string;
}

export interface OciItem {
  distrik: string;
  period: string;
  weekNo: string;
  drainageName: string;
  locationName: string;
  remarks: string;
  aliranAir: number;
  dimensiParitan: number;
  kebocoranTanggul: number;
  geometriParitan: number;
  sedimentasi: number;
  planVsActual: number;
  inletOutlet: number;
  score: number;
}

export type SumpStatus = 'AMAN' | 'TIDAK AMAN' | 'FLOOD';

export interface SumpItem {
  distrik: string;
  sump: string;
  ca: number;
  ku5: number;
  achKaps: number;
  achSisa: number;
  status: SumpStatus;
  ketahanan: number | null;
  kebKaps: number;
  kapsKonst: number;
  volMud: number;
  volAir: number;
  sisaKaps: number;
  elvMud: number;
  elvAir: number;
  selisihElv: number;
  ch: number;
  val1: string;
  val2: string;
  val3: string;
  val4: string;
  isExcelInvalid: boolean;
  excelInvalidCols: string[];
}

export interface CatchmentItem {
  distrik: string;
  pit: string;
  ca: number;
  bdy: number;
  ratioPct: number;
  overCa: number;
  ch: number;
  overVol: number;
  overUsd: number;
  overRp: number;
}

export interface WaterPumpItem {
  distrik: string;
  pit: string;
  sump: string;
  sistem: string;
  line: string;
  sn: string;
  egi: string;
  paPlan: number;
  paAct: number;
  uaPlan: number;
  uaAct: number;
  debitPlan: number;
  debitAct: number;
  volPlan: number;
  volAct: number;
  problem: string;
}

export interface MudHandlingItem {
  distrik: string;
  pit: string;
  sump: string;
  mudVolManual: number;
  metode: string;
  sn: string;
  egi: string;
  paPlan: number;
  paAct: number;
  uaPlan: number;
  uaAct: number;
  prodPlan: number;
  prodAct: number;
  sgPlan: number;
  sgAct: number;
  volPlan: number;
  volAct: number;
  problem: string;
}

export interface EnrichedMudHandlingItem extends MudHandlingItem {
  mudVolExisting: number;
  mudVolSource: 'Sump Performance' | 'Input Manual';
  isFirstForSump: boolean;
  dedupKey: string;
  sumpStatus: string;
}

export interface SettlingPondItem {
  distrik: string;
  lokasi: string;
  kapasitas: number;
  volMud: number;
  sisaKaps: number;
  sisaPct: number;
  catatan: string;
}

export interface DashboardData {
  meta: DashboardMeta;
  rainHeaders: RainHeaders;
  rain: RainItem[];
  oci: OciItem[];
  sump: SumpItem[];
  catchment: CatchmentItem[];
  waterPump: WaterPumpItem[];
  mudHandling: MudHandlingItem[];
  settlingPond: SettlingPondItem[];
}
