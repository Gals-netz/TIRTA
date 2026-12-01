import type {SumpStatus} from '../types/dewatering';

export function SumpStatusLabel({status}: {status: SumpStatus | string}) {
  if (status === 'FLOOD') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-floodred text-white whitespace-nowrap shrink-0">
        FLOOD
      </span>
    );
  }
  if (status === 'TIDAK AMAN') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 whitespace-nowrap shrink-0">
        TIDAK AMAN
      </span>
    );
  }
  if (status === 'AMAN') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-tealcorp whitespace-nowrap shrink-0">
        AMAN
      </span>
    );
  }
  return <span className="text-xs font-semibold text-slate-400">{status || '-'}</span>;
}

export function RainKatLabel({kat}: {kat: string}) {
  if (!kat) return <span className="text-slate-400">-</span>;
  const k = kat.toLowerCase();
  if (k.includes('tinggi')) {
    return <span className="font-bold text-floodred text-xs whitespace-nowrap">{kat}</span>;
  }
  if (k.includes('menengah')) {
    return <span className="font-bold text-warnamber text-xs whitespace-nowrap">{kat}</span>;
  }
  return <span className="font-bold text-tealcorp text-xs whitespace-nowrap">{kat}</span>;
}

export function RainAchLabel({ach}: {ach: string}) {
  if (!ach) return <span className="text-slate-400">-</span>;
  const a = ach.toLowerCase();
  if (a.includes('over')) {
    return <span className="px-1.5 py-0.5 rounded bg-red-100 text-floodred font-bold text-[11px] whitespace-nowrap">{ach}</span>;
  }
  if (a.includes('as plan')) {
    return <span className="px-1.5 py-0.5 rounded bg-teal-100 text-tealcorp font-bold text-[11px] whitespace-nowrap">{ach}</span>;
  }
  return <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-[11px] whitespace-nowrap">{ach}</span>;
}

export function OciMiniBar({val, label}: {val: number; label?: string}) {
  const v = Number(val || 0);
  const pct = Math.max(0, Math.min(100, (v / 5) * 100));
  const color = v >= 4.5 ? 'bg-tealcorp' : v >= 3 ? 'bg-warnamber' : 'bg-floodred';
  return (
    <div className="min-w-[68px]">
      <div className="flex justify-between items-center text-[11px] font-semibold mb-0.5 gap-1">
        {label ? <span className="text-slate-500 truncate">{label}</span> : null}
        <span className={`font-mono tabular-nums ${v < 5 ? 'text-floodred font-bold' : 'text-slate-700'}`}>
          {v.toFixed(v % 1 === 0 ? 0 : 1)}
          <span className="text-slate-400 font-normal">/5</span>
        </span>
      </div>
      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div className={`${color} h-full rounded-full`} style={{width: `${pct}%`}} />
      </div>
    </div>
  );
}
