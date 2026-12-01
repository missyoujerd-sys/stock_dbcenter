import React from 'react';
import {
  ArrowUp,
  Check,
  Globe,
  Grid2x2,
  Radio,
  ShieldCheck,
  Star,
  Wrench,
  Zap,
} from 'lucide-react';

/** Renders a full-bleed edge-to-edge logo badge that fills rounded tile corners cleanly. */
export default function CompanyEmblem({ company, large = false }) {
  if (!company) return null;

  const renderBadge = () => {
    switch (company.emblemType) {
    case 'chichang':
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#18181b] via-[#09090b] to-black text-white flex flex-col items-center justify-center px-1.5 select-none">
          <span className="text-[12px] font-black tracking-[0.14em] leading-tight text-white text-center drop-shadow-xs">
            CHI
          </span>
          <span className="text-[11px] font-black tracking-[0.12em] leading-tight text-white text-center drop-shadow-xs">
            CHANG
          </span>
        </div>
      );
    case 'canon':
      return (
        <div className="w-full h-full bg-gradient-to-b from-white via-[#fff5f5] to-rose-100 flex flex-col items-center justify-center px-1 border-b-[4px] border-red-600 select-none">
          <span className="text-[17px] font-black tracking-tight text-red-600 leading-none drop-shadow-2xs">
            Canon
          </span>
          <span className="text-[7px] font-extrabold text-red-800/80 tracking-[0.14em] mt-1">
            AUTHORIZED
          </span>
        </div>
      );
    case 'medica':
      return (
        <div className="w-full h-full bg-gradient-to-br from-amber-100 via-[#fffbeb] to-amber-300 flex flex-col items-center justify-center px-1 select-none">
          <div className="w-9 h-9 rounded-full border-2 border-amber-600 bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-sm">
            <span className="text-lg font-black text-white leading-none">M</span>
          </div>
          <span className="text-[6.5px] font-black text-amber-950 mt-1 tracking-tight leading-none">
            MEDICA PACKING
          </span>
        </div>
      );
    case 'others':
      return (
        <div className="w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 text-white flex flex-col items-center justify-center px-1 select-none">
          <Grid2x2 size={22} className="text-sky-300 mb-1" />
          <span className="text-[9px] font-black tracking-wider leading-none">OTHERS</span>
          <span className="text-[6.5px] font-semibold text-slate-300 mt-0.5 leading-none">คู่ค้ารายย่อย</span>
        </div>
      );
    case 'goodspeed':
      return (
        <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-blue-700 to-indigo-950 text-white flex flex-col items-center justify-center px-1 select-none">
          <Zap size={21} fill="#fde047" className="text-amber-300 mb-1 drop-shadow-sm" />
          <span className="text-[8.5px] font-black tracking-wide leading-none">GOODSPEED</span>
          <span className="text-[6.5px] font-bold text-indigo-200 mt-0.5 leading-none">COMPUTER</span>
        </div>
      );
    case 'northern':
      return (
        <div className="w-full h-full bg-gradient-to-br from-purple-700 via-fuchsia-600 to-purple-950 text-white flex flex-col items-center justify-center px-1 select-none">
          <div className="w-6 h-6 rotate-45 rounded-md bg-white/25 border border-white/60 flex items-center justify-center mb-1.5 shadow-xs">
            <div className="w-2.5 h-2.5 bg-white rounded-xs" />
          </div>
          <span className="text-[8.5px] font-black tracking-wide leading-none">NORTHERN</span>
          <span className="text-[6.5px] font-bold text-fuchsia-200 mt-0.5 leading-none">SYSTEMS</span>
        </div>
      );
    case 'simmaster':
      return (
        <div className="w-full h-full bg-gradient-to-br from-cyan-500 via-sky-600 to-cyan-900 text-white flex flex-col items-center justify-center px-1 select-none">
          <span className="text-[16px] font-black tracking-widest leading-none text-white drop-shadow-xs mb-0.5">
            II
          </span>
          <span className="text-[8.5px] font-black tracking-wider leading-none">SIM MASTER</span>
        </div>
      );
    case 'isan':
      return (
        <div className="w-full h-full bg-gradient-to-br from-amber-500 via-orange-500 to-amber-700 text-white flex flex-col items-center justify-center px-1 select-none">
          <ArrowUp size={21} strokeWidth={3} className="mb-0.5 drop-shadow-xs" />
          <span className="text-[10.5px] font-black tracking-wider leading-none">ISAN</span>
          <span className="text-[6.5px] font-bold text-amber-100 mt-0.5 leading-none">COMPUTER</span>
        </div>
      );
    case 'atp':
      return (
        <div className="w-full h-full bg-gradient-to-br from-teal-500 via-emerald-600 to-teal-900 text-white flex flex-col items-center justify-center px-1 select-none">
          <ShieldCheck size={22} className="mb-1 drop-shadow-xs" />
          <span className="text-[10.5px] font-black tracking-wider leading-none">ATP</span>
          <span className="text-[6px] font-bold text-teal-100 mt-0.5 leading-none">TECHNOLOGY</span>
        </div>
      );
    case 'supatchar':
      return (
        <div className="w-full h-full bg-gradient-to-br from-orange-500 via-amber-600 to-red-700 text-white flex flex-col items-center justify-center px-1 select-none">
          <Wrench size={20} className="mb-1 drop-shadow-xs" />
          <span className="text-[8.5px] font-black tracking-wide leading-none">SUPATCHAR</span>
          <span className="text-[6.5px] font-bold text-orange-100 mt-0.5 leading-none">SERVICE</span>
        </div>
      );
    case 'tns':
      return (
        <div className="w-full h-full bg-gradient-to-br from-sky-600 via-blue-800 to-slate-950 text-white flex flex-col items-center justify-center px-1 select-none">
          <Radio size={21} className="mb-1 text-sky-200 drop-shadow-xs" />
          <span className="text-[11px] font-black tracking-wider leading-none">TNS</span>
          <span className="text-[5.8px] font-bold text-sky-200 mt-0.5 leading-none">TELECOM NETWORK</span>
        </div>
      );
    case 'gnet':
      return (
        <div className="w-full h-full bg-gradient-to-br from-emerald-500 via-green-600 to-teal-900 text-white flex flex-col items-center justify-center px-1 select-none">
          <Globe size={21} className="mb-1 drop-shadow-xs" />
          <span className="text-[10px] font-black tracking-wider leading-none">G-NET</span>
          <span className="text-[5.5px] font-bold text-emerald-100 mt-0.5 leading-none">SYSTEMS &amp; NET</span>
        </div>
      );
    case 'denchai':
      return (
        <div className="w-full h-full bg-gradient-to-br from-rose-500 via-red-600 to-rose-900 text-white flex flex-col items-center justify-center px-1 select-none">
          <Star size={20} fill="#fde047" className="text-amber-300 mb-1 drop-shadow-xs" />
          <span className="text-[9.5px] font-black tracking-wide leading-none">DENCHAI</span>
          <span className="text-[6.5px] font-bold text-rose-100 mt-0.5 leading-none">TRADING</span>
        </div>
      );
    case 'gotit':
    default:
      return (
        <div className="w-full h-full bg-gradient-to-br from-purple-600 via-violet-700 to-indigo-950 text-white flex flex-col items-center justify-center px-1 select-none">
          <Check size={22} strokeWidth={3} className="mb-0.5 text-amber-300 drop-shadow-xs" />
          <span className="text-[9.5px] font-black tracking-wider leading-none">GOT IT</span>
          <span className="text-[6.5px] font-bold text-purple-200 mt-0.5 leading-none">SOLUTIONS</span>
        </div>
      );
  }
  };

  return (
    <div className={`w-full h-full ${large ? 'scale-[1.15]' : ''} transition-transform`}>
      {renderBadge()}
    </div>
  );
}
