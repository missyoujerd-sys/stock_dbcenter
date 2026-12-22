import React from 'react';
import {
  ArrowUp,
  Building2,
  Check,
  Globe,
  Grid2x2,
  Radio,
  ShieldCheck,
  Star,
  Wrench,
  Zap,
} from 'lucide-react';

const SIZE_SCALE = {
  xs: 'scale-[0.45]',
  sm: 'scale-[0.70]',
  md: 'scale-[0.76] sm:scale-[0.88]',
  lg: 'scale-100',
};

/**
 * Renders a crisp, full-bleed logo badge on a canonical 64x64px canvas
 * and scales cleanly inside xs/sm/md/lg rounded tiles without clipping text.
 */
export default function CompanyEmblem({ company, size, large = false }) {
  if (!company) return null;

  const resolvedSize = size || (large ? 'lg' : 'lg');
  const scaleClass = SIZE_SCALE[resolvedSize] || SIZE_SCALE.lg;

  const renderBadge = () => {
    switch (company.emblemType) {
      case 'chichang':
        return (
          <div className="w-full h-full bg-gradient-to-br from-[#18181b] via-[#09090b] to-black text-white flex flex-col items-center justify-center px-1 select-none">
            <span className="text-[11px] font-black tracking-[0.1em] leading-tight text-white text-center drop-shadow-xs">
              CHI
            </span>
            <span className="text-[10px] font-black tracking-[0.08em] leading-tight text-white text-center drop-shadow-xs">
              CHANG
            </span>
          </div>
        );
      case 'canon':
        return (
          <div className="w-full h-full bg-gradient-to-b from-white via-[#fff5f5] to-rose-100 flex flex-col items-center justify-center px-1 border-b-[3px] border-red-600 select-none">
            <span className="text-[14.5px] font-black tracking-tight text-red-600 leading-none drop-shadow-2xs">
              Canon
            </span>
            <span className="text-[5.8px] font-extrabold text-red-800/85 tracking-[0.08em] mt-1 leading-none">
              AUTHORIZED
            </span>
          </div>
        );
      case 'medica':
        return (
          <div className="w-full h-full bg-gradient-to-br from-amber-100 via-[#fffbeb] to-amber-300 flex flex-col items-center justify-center px-1 select-none">
            <div className="w-7 h-7 rounded-full border-2 border-amber-600 bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-sm">
              <span className="text-[15px] font-black text-white leading-none">M</span>
            </div>
            <span className="text-[7px] font-black text-amber-950 mt-0.5 tracking-tight leading-none">
              MEDICA
            </span>
            <span className="text-[5.5px] font-bold text-amber-900 tracking-tight leading-none">
              PACKING
            </span>
          </div>
        );
      case 'others':
        return (
          <div className="w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 text-white flex flex-col items-center justify-center px-1 select-none">
            <Grid2x2 size={18} className="text-sky-300 mb-1" />
            <span className="text-[8.5px] font-black tracking-wide leading-none">OTHERS</span>
            <span className="text-[6px] font-semibold text-slate-300 mt-0.5 leading-none">
              คู่ค้ารายย่อย
            </span>
          </div>
        );
      case 'goodspeed':
        return (
          <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-blue-700 to-indigo-950 text-white flex flex-col items-center justify-center px-1 select-none">
            <Zap size={18} fill="#fde047" className="text-amber-300 mb-1 drop-shadow-sm" />
            <span className="text-[7.5px] font-black tracking-tight leading-none">GOODSPEED</span>
            <span className="text-[5.8px] font-bold text-indigo-200 mt-0.5 leading-none">
              COMPUTER
            </span>
          </div>
        );
      case 'northern':
        return (
          <div className="w-full h-full bg-gradient-to-br from-purple-700 via-fuchsia-600 to-purple-950 text-white flex flex-col items-center justify-center px-1 select-none">
            <div className="w-5 h-5 rotate-45 rounded-md bg-white/25 border border-white/60 flex items-center justify-center mb-1.5 shadow-xs">
              <div className="w-2 h-2 bg-white rounded-xs" />
            </div>
            <span className="text-[7.8px] font-black tracking-tight leading-none">NORTHERN</span>
            <span className="text-[5.8px] font-bold text-fuchsia-200 mt-0.5 leading-none">
              SYSTEMS
            </span>
          </div>
        );
      case 'simmaster':
        return (
          <div className="w-full h-full bg-gradient-to-br from-cyan-500 via-sky-600 to-cyan-900 text-white flex flex-col items-center justify-center px-1 select-none">
            <span className="text-[14px] font-black tracking-widest leading-none text-white drop-shadow-xs mb-1">
              II
            </span>
            <span className="text-[7.5px] font-black tracking-tight leading-none">SIM MASTER</span>
          </div>
        );
      case 'isan':
        return (
          <div className="w-full h-full bg-gradient-to-br from-amber-500 via-orange-500 to-amber-700 text-white flex flex-col items-center justify-center px-1 select-none">
            <ArrowUp size={18} strokeWidth={3} className="mb-0.5 drop-shadow-xs" />
            <span className="text-[10px] font-black tracking-wide leading-none">ISAN</span>
            <span className="text-[6px] font-bold text-amber-100 mt-0.5 leading-none">
              COMPUTER
            </span>
          </div>
        );
      case 'atp':
        return (
          <div className="w-full h-full bg-gradient-to-br from-teal-500 via-emerald-600 to-teal-900 text-white flex flex-col items-center justify-center px-1 select-none">
            <ShieldCheck size={19} className="mb-0.5 drop-shadow-xs" />
            <span className="text-[10px] font-black tracking-wide leading-none">ATP</span>
            <span className="text-[5.5px] font-bold text-teal-100 mt-0.5 leading-none">
              TECHNOLOGY
            </span>
          </div>
        );
      case 'supatchar':
        return (
          <div className="w-full h-full bg-gradient-to-br from-orange-500 via-amber-600 to-red-700 text-white flex flex-col items-center justify-center px-1 select-none">
            <Wrench size={18} className="mb-1 drop-shadow-xs" />
            <span className="text-[7.5px] font-black tracking-tight leading-none">SUPATCHAR</span>
            <span className="text-[5.8px] font-bold text-orange-100 mt-0.5 leading-none">
              SERVICE
            </span>
          </div>
        );
      case 'tns':
        return (
          <div className="w-full h-full bg-gradient-to-br from-sky-600 via-blue-800 to-slate-950 text-white flex flex-col items-center justify-center px-1 select-none">
            <Radio size={18} className="mb-1 text-sky-200 drop-shadow-xs" />
            <span className="text-[10px] font-black tracking-wide leading-none">TNS</span>
            <span className="text-[5.2px] font-bold text-sky-200 mt-0.5 leading-none">
              TELECOM NET
            </span>
          </div>
        );
      case 'gnet':
        return (
          <div className="w-full h-full bg-gradient-to-br from-emerald-500 via-green-600 to-teal-900 text-white flex flex-col items-center justify-center px-1 select-none">
            <Globe size={18} className="mb-1 drop-shadow-xs" />
            <span className="text-[9.5px] font-black tracking-wide leading-none">G-NET</span>
            <span className="text-[5.2px] font-bold text-emerald-100 mt-0.5 leading-none">
              SYSTEMS &amp; NET
            </span>
          </div>
        );
      case 'denchai':
        return (
          <div className="w-full h-full bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 text-white flex flex-col items-center justify-center px-1 select-none">
            <Star size={18} fill="#fde047" className="text-amber-300 mb-1 drop-shadow-xs" />
            <span className="text-[8.8px] font-black tracking-tight leading-none">DENCHAI</span>
            <span className="text-[5.8px] font-bold text-rose-100 mt-0.5 leading-none">
              TRADING
            </span>
          </div>
        );
      case 'gotit':
        return (
          <div className="w-full h-full bg-gradient-to-br from-purple-600 via-violet-700 to-indigo-950 text-white flex flex-col items-center justify-center px-1 select-none">
            <Check size={19} strokeWidth={3} className="mb-0.5 text-amber-300 drop-shadow-xs" />
            <span className="text-[9px] font-black tracking-wide leading-none">GOT IT</span>
            <span className="text-[5.8px] font-bold text-purple-200 mt-0.5 leading-none">
              SOLUTIONS
            </span>
          </div>
        );
      default: {
        const badgeTag = String(company.shortTag || company.name || 'PARTNER').trim().slice(0, 11);
        const badgeSub = String(company.subTag || 'PARTNER').trim().slice(0, 14);
        return (
          <div
            style={{
              background:
                company.gradient ||
                'linear-gradient(160deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
            }}
            className="w-full h-full text-white flex flex-col items-center justify-center px-1 select-none text-center"
          >
            <Building2 size={17} strokeWidth={2.4} className="mb-0.5 text-amber-200 drop-shadow-xs shrink-0" />
            <span className="text-[8px] font-black tracking-tight leading-tight max-w-full truncate">
              {badgeTag}
            </span>
            <span className="text-[5.5px] font-bold text-white/80 mt-0.5 leading-none max-w-full truncate">
              {badgeSub}
            </span>
          </div>
        );
      }
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center overflow-hidden">
      <div className={`w-16 h-16 shrink-0 origin-center transition-transform ${scaleClass}`}>
        {renderBadge()}
      </div>
    </div>
  );
}
