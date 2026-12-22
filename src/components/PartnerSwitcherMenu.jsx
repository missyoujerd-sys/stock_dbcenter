import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, LayoutGrid, LogOut, Menu, ShieldCheck } from 'lucide-react';
import { usePartnerCompanies } from '../data/partnerCompanies';
import CompanyEmblem from './CompanyEmblem';

/**
 * Luxury partner company dropdown selector anchored next to its trigger button.
 */
export default function PartnerSwitcherMenu({
  partnerCompany,
  onSelectCompany,
  onOpenFullModal,
  onOpenDevices,
  onOpenDrawer,
  onLogout,
  compactMobileLabel = false,
  fullWidth = false,
  iconOnly = false,
  hideTriggerEmblem = false,
}) {
  const partnerCompanies = usePartnerCompanies();
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 64, left: 16, openUp: false, bottom: 0, maxH: 420 });
  const containerRef = useRef(null);

  const updateMenuPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const menuWidth = Math.min(350, window.innerWidth - 20);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    const isLeftSide = rect.left + rect.width / 2 < window.innerWidth / 2;
    const rawLeft = isLeftSide ? rect.left : rect.right - menuWidth;
    const left = Math.max(10, Math.min(rawLeft, window.innerWidth - menuWidth - 10));
    const maxH = Math.max(200, Math.min(480, openUp ? spaceAbove : spaceBelow));
    setMenuPos({
      top: rect.bottom + 8,
      bottom: window.innerHeight - rect.top + 8,
      left,
      openUp,
      maxH,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => updateMenuPosition();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updateMenuPosition]);

  if (!partnerCompany) return null;

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${fullWidth ? 'w-full' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={`เปลี่ยนบริษัทคู่ค้า (${partnerCompany.name})`}
        className={`${
          iconOnly
            ? 'w-11 h-11 p-1.5 justify-center rounded-[1.1rem]'
            : fullWidth
            ? hideTriggerEmblem
              ? 'w-full py-3 px-4 rounded-[1.2rem] justify-center gap-2'
              : 'w-full py-3 px-4 rounded-[1.2rem] justify-between gap-2.5'
            : compactMobileLabel
            ? 'h-9 sm:h-10 px-2 sm:px-3.5 rounded-xl gap-1.5 sm:gap-2'
            : 'h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl gap-1.5 sm:gap-2'
        } bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:brightness-105 text-[#0b2545] border border-amber-500/90 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.75),inset_0_-2.5px_5px_rgba(180,83,9,0.3),0_6px_16px_-4px_rgba(245,158,11,0.5)] inline-flex items-center cursor-pointer transition-all active:scale-[0.98] shrink-0`}
      >
        {!hideTriggerEmblem || iconOnly ? (
          <>
            <span className={`flex items-center ${fullWidth ? 'gap-3 min-w-0' : 'gap-1.5 sm:gap-2'}`}>
              <span className={`${fullWidth ? 'w-8 h-8' : compactMobileLabel ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7'} rounded-lg overflow-hidden border border-white/95 shadow-sm shrink-0 flex items-center justify-center p-0`}>
                <CompanyEmblem company={partnerCompany} size="xs" />
              </span>
              {!iconOnly && (
                <span
                  className={`${
                    fullWidth ? 'text-[13px]' : compactMobileLabel ? 'text-[10.5px] sm:text-xs' : 'text-[11px] sm:text-xs'
                  } font-black tracking-wide whitespace-nowrap inline-flex items-center gap-1.5`}
                >
                  <span>เปลี่ยนบริษัทคู่ค้า</span>
                  {partnerCompany.partnerId && (
                    <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[9.5px] font-black tracking-wider leading-none shadow-xs">
                      {partnerCompany.partnerId}
                    </span>
                  )}
                </span>
              )}
            </span>
            {!iconOnly && (
              <ChevronDown
                size={fullWidth ? 16 : 14}
                className={`text-[#0b2545] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
              />
            )}
          </>
        ) : (
          <span className="inline-flex items-center justify-center gap-2">
            <span className="text-[13.5px] font-black tracking-wide whitespace-nowrap">
              เปลี่ยนบริษัทคู่ค้า
            </span>
            {partnerCompany.partnerId && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[10px] font-black tracking-wider leading-none shadow-xs">
                {partnerCompany.partnerId}
              </span>
            )}
            <ChevronDown
              size={16}
              className={`text-[#0b2545] shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </span>
        )}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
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
            style={{
              left: `${menuPos.left}px`,
              ...(menuPos.openUp ? { bottom: `${menuPos.bottom}px` } : { top: `${menuPos.top}px` }),
              maxHeight: `${menuPos.maxH}px`,
            }}
            className="fixed z-[1600] w-[min(350px,calc(100vw-20px))] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border-2 border-amber-300/80 dark:border-slate-700 shadow-[0_24px_60px_-12px_rgba(11,37,69,0.55)] animate-in fade-in zoom-in-95 duration-150 font-['Prompt']"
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
                    ปัจจุบัน: {partnerCompany.partnerId ? `${partnerCompany.partnerId} • ` : ''}{partnerCompany.name}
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
            <div className="p-2 flex-1 min-h-0 overflow-y-auto space-y-1.5 bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900 dark:to-slate-950">
              {partnerCompanies.map((company) => {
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
                        {company.partnerId ? `${company.partnerId} • ` : ''}{company.shortTag} • {company.subTag}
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

            {/* Bottom Utility Row (Devices + Mobile Drawer + Sign Out) */}
            {(onOpenDevices || onOpenDrawer || onLogout) && (
              <div className="p-2 bg-slate-100/90 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                {onOpenDevices && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenDevices();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-[11px] font-black border border-emerald-200 dark:border-emerald-500/30 cursor-pointer"
                  >
                    <ShieldCheck size={13} />
                    <span>จัดการอุปกรณ์ Auto-Login</span>
                  </button>
                )}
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
        </>,
        document.body
      )}
    </div>
  );
}
