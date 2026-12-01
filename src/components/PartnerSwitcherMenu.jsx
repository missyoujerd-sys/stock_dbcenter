import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, LayoutGrid, LogOut, Menu } from 'lucide-react';
import { PARTNER_COMPANIES } from '../data/partnerCompanies';
import CompanyEmblem from './CompanyEmblem';

/**
 * Luxury partner company dropdown selector anchored in the top-right header bar.
 */
export default function PartnerSwitcherMenu({
  partnerCompany,
  onSelectCompany,
  onOpenFullModal,
  onOpenDrawer,
  onLogout,
  compactMobileLabel = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  if (!partnerCompany) return null;

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={`เปลี่ยนบริษัทคู่ค้า (${partnerCompany.name})`}
        className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-gradient-to-r from-[#0b2545] via-[#123868] to-[#0b3d2e] hover:brightness-110 text-white border border-amber-300/80 shadow-[0_6px_18px_-4px_rgba(11,37,69,0.5)] inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
      >
        <span className="w-7 h-7 rounded-lg overflow-hidden border border-white/85 shadow-2xs shrink-0 flex items-center justify-center p-0">
          <CompanyEmblem company={partnerCompany} size="xs" />
        </span>
        <span
          className={`text-[11px] sm:text-xs font-black tracking-wide whitespace-nowrap ${
            compactMobileLabel ? 'max-w-[95px] sm:max-w-none truncate' : ''
          }`}
        >
          เปลี่ยนบริษัท
        </span>
        <ChevronDown
          size={14}
          className={`text-amber-300 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <>
          {/* Click-outside backdrop */}
          <div
            className="fixed inset-0 z-[1590] bg-slate-950/35 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />

          {/* Floating Luxury Selector Panel */}
          <div
            role="listbox"
            aria-label="เลือกบริษัทคู่ค้า"
            className="fixed top-[60px] lg:top-[64px] right-2.5 sm:right-5 z-[1600] w-[min(350px,calc(100vw-20px))] rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border-2 border-amber-300/80 dark:border-slate-700 shadow-[0_24px_60px_-12px_rgba(11,37,69,0.55)] animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header Strip */}
            <div className="bg-gradient-to-r from-[#091e3a] via-[#123868] to-[#0b3d2e] px-3.5 py-2.5 border-b-2 border-amber-400 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white p-0.5 border-[1.5px] border-amber-300/90 shadow-md flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src="/โลโก้ ร.พ.png"
                    alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                    className="w-full h-full object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-black tracking-wide truncate">
                    เลือกบริษัทคู่ค้า
                  </div>
                  <div className="text-[10px] font-semibold text-amber-200/95 truncate">
                    ปัจจุบัน: {partnerCompany.name}
                  </div>
                </div>
              </div>
              {onOpenFullModal && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenFullModal();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-extrabold border border-white/25 cursor-pointer shrink-0 transition-colors"
                  title="เปิดหน้าต่างเลือกแบบเต็มจอ"
                >
                  <LayoutGrid size={12} />
                  <span>ดูทั้งหมด</span>
                </button>
              )}
            </div>

            {/* Scrollable Company Options */}
            <div className="p-2 max-h-[56dvh] overflow-y-auto space-y-1.5 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900 dark:to-slate-950">
              {PARTNER_COMPANIES.map((company) => {
                const isSelected = company.id === partnerCompany.id;
                return (
                  <button
                    key={company.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelectCompany(company);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-gradient-to-r from-amber-50 via-amber-50/60 to-emerald-50 dark:from-amber-500/15 dark:to-emerald-500/15 border-amber-400 shadow-xs ring-1 ring-amber-300/60'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div
                      style={{
                        background: company.gradient,
                        boxShadow: `0 4px 10px -4px ${company.shadow}`,
                      }}
                      className="w-11 h-11 rounded-xl overflow-hidden border border-white/90 shrink-0 flex items-center justify-center p-0"
                    >
                      <CompanyEmblem company={company} size="sm" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {company.name}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {company.shortTag} • {company.subTag}
                      </div>
                    </div>

                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black shrink-0 shadow-2xs">
                        <Check size={11} strokeWidth={3} />
                        เลือกอยู่
                      </span>
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/70 shadow-2xs"
                        style={{ background: company.gradient }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Bottom Utility Row (Mobile Drawer + Sign Out) */}
            {(onOpenDrawer || onLogout) && (
              <div className="p-2 bg-slate-100/90 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                {onOpenDrawer && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenDrawer();
                    }}
                    className="lg:hidden flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-200/70 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold border border-slate-300/80 dark:border-slate-700 cursor-pointer"
                  >
                    <Menu size={13} />
                    <span>แถบข้อมูล ร.พ.</span>
                  </button>
                )}
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onLogout();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-[11px] font-black border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                  >
                    <LogOut size={13} />
                    <span>ออกจากระบบ</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
