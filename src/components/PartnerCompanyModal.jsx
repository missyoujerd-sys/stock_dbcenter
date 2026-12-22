import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Loader2, ShieldAlert } from 'lucide-react';
import { usePartnerCompanies } from '../data/partnerCompanies';
import CompanyEmblem from './CompanyEmblem';

export default function PartnerCompanyModal({
  isOpen,
  onSelectCompany,
  onCancel,
  loadingCompanyId = null,
  errorText = '',
}) {
  const partnerCompanies = usePartnerCompanies();
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center p-2 sm:p-5 bg-slate-950/85 backdrop-blur-md font-['Prompt']"
      style={{
        overflowY: 'auto',
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="relative w-full max-w-6xl rounded-[22px] sm:rounded-[30px] p-[1.5px] sm:p-[2px] bg-gradient-to-br from-amber-300 via-blue-500/60 to-emerald-400 shadow-[0_35px_90px_-15px_rgba(0,0,0,0.85)] my-auto overflow-hidden">
        <div className="rounded-[20.5px] sm:rounded-[28px] overflow-hidden bg-gradient-to-b from-[#f8fbff] via-white to-[#eef4f8] dark:from-[#0b1324] dark:via-[#0f1a30] dark:to-[#0a1420] flex flex-col max-h-[94dvh] sm:max-h-[90dvh] w-full min-w-0">

          {/* Top Official Hospital Notification Header */}
          <div className="relative bg-gradient-to-r from-[#091e3a] via-[#123868] to-[#0b3b2c] px-3.5 sm:px-7 py-3 sm:py-4.5 border-b-[3px] border-amber-400 shrink-0 overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(251,191,36,0.22),transparent_55%)] pointer-events-none" />

            <div className="relative z-10 flex items-center gap-3 sm:gap-4 min-w-0">
              {/* Official Hospital Crest Seal */}
              <div className="relative shrink-0">
                <div className="absolute -inset-1.5 rounded-full bg-amber-400/25 blur-md animate-pulse" />
                <div className="relative w-14 h-14 sm:w-[74px] sm:h-[74px] rounded-2xl bg-white p-1 sm:p-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.45)] border-2 border-amber-300 flex items-center justify-center">
                  <img
                    src="/โลโก้ ร.พ.png"
                    alt="ตราโรงพยาบาลนครพิงค์"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              {/* Structured Key Information Block (Mobile-Safe, Zero Clipping) */}
              <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[10px] sm:text-[11px] font-extrabold leading-tight">
                    <ShieldAlert size={11} className="text-amber-300 shrink-0" />
                    <span>โรงพยาบาลนครพิงค์ • คู่ค้า</span>
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/55 text-emerald-200 text-[10px] sm:text-[11px] font-black leading-tight">
                    {partnerCompanies.length} บริษัท
                  </span>
                </div>

                <h2 className="text-[15.5px] sm:text-[22px] font-[900] text-white m-0 tracking-tight drop-shadow-sm leading-snug break-words">
                  เลือกบริษัทคู่ค้าก่อนเข้าสู่ระบบ
                </h2>

                <p className="text-[11px] sm:text-[13px] text-blue-100/95 m-0 leading-relaxed font-medium break-words">
                  แตะเลือกชื่อบริษัทด้านล่าง เพื่อเปิด{' '}
                  <span className="font-extrabold text-amber-300">ระบบค้นหาเลข Jop</span>
                </p>
              </div>
            </div>
          </div>

          {/* Error Banner if any */}
          {errorText && (
            <div className="mx-3 sm:mx-6 mt-3 sm:mt-4 p-2.5 sm:p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center break-words">
              {errorText}
            </div>
          )}

          {/* 14 Partner Companies Luxury Grid */}
          <div className="p-2.5 sm:p-6 overflow-y-auto overflow-x-hidden overscroll-contain flex-1 min-h-0 relative">
            {/* Subtle Hospital Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04] select-none">
              <img src="/โลโก้ ร.พ ข้างขวา.png" alt="" className="w-[220px] sm:w-[320px] object-contain" />
            </div>

            <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3.5">
              {partnerCompanies.map((company) => {
                const isBusy = loadingCompanyId === company.id;
                const isDisabled = Boolean(loadingCompanyId);

                return (
                  <button
                    key={company.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onSelectCompany(company)}
                    style={{
                      background: company.gradient,
                      boxShadow: `0 12px 24px -8px ${company.shadow}`,
                    }}
                    className="group relative flex flex-col items-center justify-between rounded-2xl p-2.5 sm:p-3.5 text-white border border-white/25 hover:-translate-y-1.5 hover:ring-2 hover:ring-amber-300 active:scale-[0.97] transition-all duration-200 cursor-pointer min-h-[164px] sm:min-h-[188px] overflow-hidden text-center min-w-0"
                  >
                    {/* Top Gloss Shine */}
                    <div className="absolute inset-0 bg-gradient-to-b from-white/20 via-transparent to-black/20 pointer-events-none" />

                    {/* Official Partner ID Pill */}
                    {company.partnerId && (
                      <span className="relative z-10 px-2 py-0.5 mb-1.5 rounded-full bg-slate-950/55 border border-amber-300/70 text-amber-200 font-mono text-[10px] font-black tracking-wider shadow-2xs">
                        {company.partnerId}
                      </span>
                    )}

                    {/* Full-Bleed Rounded Logo Tile */}
                    <div className="relative z-10 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shadow-lg border-2 border-white/90 flex items-center justify-center p-0 group-hover:scale-105 transition-transform shrink-0">
                      <CompanyEmblem company={company} />
                    </div>

                    {/* Company Name (Full Text Visible, Never Clipped) */}
                    <div className="relative z-10 my-2 px-0.5 flex-1 flex items-center justify-center w-full min-w-0">
                      <span className="text-[12px] sm:text-[13px] font-[800] leading-snug drop-shadow-xs break-words">
                        {company.name}
                      </span>
                    </div>

                    {/* Action Pill */}
                    <div className="relative z-10 w-full flex items-center justify-center gap-1 sm:gap-1.5 min-w-0">
                      <div className="flex-1 min-w-0 py-1.5 px-1.5 sm:px-2 rounded-xl bg-gradient-to-r from-amber-300 to-amber-400 text-slate-950 font-black text-[10.5px] sm:text-[11px] shadow-sm flex items-center justify-center gap-1 whitespace-nowrap group-hover:from-amber-200 group-hover:to-amber-300 transition-colors">
                        {isBusy ? (
                          <>
                            <Loader2 size={12} className="animate-spin shrink-0" />
                            <span>กำลังเข้า...</span>
                          </>
                        ) : (
                          <span>เลือกบริษัท</span>
                        )}
                      </div>
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/25 border border-white/40 flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                        <ArrowRight size={12} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer (Balanced for Mobile & Desktop) */}
          <div className="px-3.5 py-2.5 sm:px-6 sm:py-3.5 bg-slate-100/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <img src="/cnkp-logo-horizontal.png" alt="โรงพยาบาลนครพิงค์" className="h-5 sm:h-6 object-contain shrink-0" />
              <span className="text-[10.5px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-snug break-words">
                • บังคับเลือกบริษัทคู่ค้าก่อนเข้าใช้งาน
              </span>
            </div>

            {onCancel && (
              <button
                type="button"
                disabled={Boolean(loadingCompanyId)}
                onClick={onCancel}
                className="w-full sm:w-auto px-4 py-2 sm:py-1.5 rounded-xl bg-slate-200/85 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer border-0 transition-colors"
              >
                กลับหน้า Login
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
