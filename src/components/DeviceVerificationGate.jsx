import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Laptop,
  Loader2,
  Lock,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  clearOperatorBlock,
  detectAccurateDeviceInfo,
  formatCountdownMs,
  formatMacInput,
  getAccessTimestampInfo,
  getFriendlyDeviceLabel,
  getOperatorBlockState,
  MOBILE_PHONE_BRANDS,
  normalizeMacAddress,
  recordInvalidOperatorAttempt,
  validateThaiOperatorName,
} from '../utils/deviceHelper';

/**
 * Compact locked-spec route guard shown when an authenticated user opens the app from an unverified device.
 */
export function DeviceVerificationGate() {
  const { currentUser, isAdmin_2, partnerCompany, deviceInfo, trustCurrentDevice, deviceError } = useAuth();
  const [accurateInfo, setAccurateInfo] = useState(deviceInfo);
  const [userNameInput, setUserNameInput] = useState(deviceInfo?.userName || '');
  const [mobileBrandInput, setMobileBrandInput] = useState(
    deviceInfo?.deviceType !== 'desktop' ? (deviceInfo?.deviceBrand || '') : ''
  );
  const [macAddressInput, setMacAddressInput] = useState(deviceInfo?.macAddress || '');
  const [editingMacAddress, setEditingMacAddress] = useState(false);
  const [detecting, setDetecting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [operatorBlock, setOperatorBlock] = useState(() => getOperatorBlockState());
  const [accessClock, setAccessClock] = useState(() => getAccessTimestampInfo());
  const userNameInputRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setAccessClock(getAccessTimestampInfo());
      setOperatorBlock(getOperatorBlockState());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    detectAccurateDeviceInfo()
      .then((info) => {
        if (active && info) {
          setAccurateInfo(info);
          setUserNameInput(info.userName || '');
          setMobileBrandInput(info.deviceType !== 'desktop' ? (info.deviceBrand || '') : '');
          setMacAddressInput(info.macAddress || '');
        }
      })
      .finally(() => {
        if (active) setDetecting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const displayAccountId =
    partnerCompany?.partnerId ||
    (isAdmin_2
      ? `ADMIN-${(currentUser?.email || 'NKP').split('@')[0].toUpperCase()}`
      : currentUser?.email?.split('@')[0] || 'NKP-USER');

  const displayCompanySuffix = partnerCompany?.name
    ? `(${partnerCompany.name})`
    : isAdmin_2
    ? '(ผู้ดูแลระบบ ร.พ.นครพิงค์)'
    : '';

  const isDesktop = accurateInfo?.deviceType === 'desktop';
  const isMobileOrTablet = !isDesktop;
  const lockedDeviceName = isMobileOrTablet
    ? (mobileBrandInput || accurateInfo?.deviceBrand || accurateInfo?.osName || 'โทรศัพท์มือถือ')
    : (accurateInfo?.accurateDeviceName || deviceInfo.friendlyName);
  const resolvedDisplayMac = normalizeMacAddress(macAddressInput || accurateInfo?.macAddress || '');
  const isMacAutoLocked = Boolean(accurateInfo?.macAddressAuto);
  const showMacBadge = Boolean(isMacAutoLocked || (!editingMacAddress && resolvedDisplayMac));

  const handleTrustDevice = async (e) => {
    e.preventDefault();
    if (submitting || detecting) return;
    const currentBlock = getOperatorBlockState();
    if (currentBlock.blocked) {
      setOperatorBlock(currentBlock);
      setLocalError(`กรอกชื่อผู้ใช้งานไม่ถูกต้องหลายครั้ง กรุณารออีก ${formatCountdownMs(currentBlock.remainingMs)} นาที`);
      return;
    }

    const cleanBrand = isMobileOrTablet
      ? (accurateInfo?.deviceBrandAuto ? accurateInfo?.deviceBrand : (mobileBrandInput || accurateInfo?.deviceBrand || '').trim())
      : (accurateInfo?.deviceBrand || '');
    if (isMobileOrTablet && !cleanBrand) {
      setLocalError('กรุณาเลือกยี่ห้อโทรศัพท์ก่อนยืนยันเข้าสู่ระบบ');
      return;
    }

    const nameCheck = validateThaiOperatorName(userNameInput);
    if (!nameCheck.valid) {
      const strikeResult = nameCheck.isGibberish ? recordInvalidOperatorAttempt() : getOperatorBlockState();
      setOperatorBlock(strikeResult);
      if (strikeResult.blocked) {
        setLocalError(
          `ตรวจพบการกรอกชื่อไม่ถูกต้อง/ใส่มั่วครบ ${strikeResult.strikes} ครั้ง ระบบบล็อกชั่วคราว 5 นาที (${formatCountdownMs(strikeResult.remainingMs)})`
        );
      } else {
        const remainInfo =
          nameCheck.isGibberish && typeof strikeResult.remainingAttempts === 'number'
            ? ` (ผิดซ้ำอีก ${strikeResult.remainingAttempts} ครั้งจะถูกบล็อก 5 นาที)`
            : '';
        setLocalError(`${nameCheck.reason}${remainInfo}`);
      }
      userNameInputRef.current?.focus();
      return;
    }

    const cleanMac = normalizeMacAddress(macAddressInput || accurateInfo?.macAddress || '');
    if (isDesktop && !isMacAutoLocked && !cleanMac) {
      setLocalError('กรุณาระบุ MAC เครื่องให้ครบ 12 หลัก เช่น 60-45-CB-9D-20-2C');
      return;
    }
    clearOperatorBlock();
    setOperatorBlock({ blocked: false, until: 0, remainingMs: 0, strikes: 0 });
    setLocalError('');
    setSubmitting(true);
    try {
      await trustCurrentDevice(partnerCompany, {
        userName: nameCheck.cleanName,
        computerName: accurateInfo?.computerName || '',
        macAddress: cleanMac,
        deviceBrand: cleanBrand,
      });
    } catch (err) {
      setLocalError(err?.message || 'ไม่สามารถบันทึกการยืนยันอุปกรณ์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-br from-[#071426] via-[#0d2240] to-[#08241d] flex items-center justify-center p-3 sm:p-6 font-['Prompt']">
      <div className="w-full max-w-md rounded-[26px] p-[1.5px] bg-gradient-to-br from-amber-300 via-sky-400/60 to-emerald-400 shadow-[0_30px_80px_-12px_rgba(0,0,0,0.85)]">
        <form
          onSubmit={handleTrustDevice}
          className="rounded-[24px] overflow-hidden bg-gradient-to-b from-[#0f172a] via-[#142038] to-[#0b1322] text-white p-5 sm:p-6 space-y-4 relative text-center"
        >
          {/* Prominent Nakornping Hospital Logo Seal + Status Header */}
          <div className="flex flex-col items-center">
            <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[radial-gradient(circle,#ffffff_68%,#fef9c3_100%)] p-2 border-[3px] border-amber-400 shadow-[0_0_38px_rgba(251,191,36,0.48),0_16px_36px_rgba(0,0,0,0.58)] flex items-center justify-center mb-3.5">
              <img
                src="/โลโก้ ร.พ.png"
                alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                className="w-full h-full object-contain drop-shadow-xs"
              />
            </div>

            <div className="flex items-center justify-center gap-2 mb-2 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[11px] font-extrabold">
                <Lock size={11} />
                <span>เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login</span>
              </div>
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 border-2 border-amber-200 flex items-center justify-center shadow-[0_4px_12px_rgba(16,185,129,0.5)] shrink-0">
                <CheckCircle2 size={14} className="text-white" />
              </span>
            </div>

            <h3 className="text-lg font-black text-white m-0 leading-snug break-words">
              {detecting ? 'กำลังอ่านข้อมูลเครื่อง...' : lockedDeviceName}
            </h3>
          </div>

          {/* Device Spec + Operator Info Card */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/15 p-3.5 space-y-2.5 text-xs text-left">
            <div className="text-center text-amber-200 font-extrabold text-[13px] pb-2 border-b border-white/10">
              {partnerCompany?.name
                ? `${partnerCompany.partnerId ? `${partnerCompany.partnerId} • ` : ''}${partnerCompany.name}`
                : 'กรุณายืนยันชื่อผู้ใช้งานก่อนเลือกบริษัท'}
            </div>
            {/* Mark 1: Brand / Model (15 exact mobile brands for phones, OS model for PC) */}
            {isMobileOrTablet && !accurateInfo?.deviceBrandAuto ? (
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="nkp-gate-mobile-brand" className="text-slate-400 font-semibold shrink-0 m-0">
                  ยี่ห้อ / รุ่นเครื่อง <span className="text-rose-400 font-black">*</span>:
                </label>
                <select
                  id="nkp-gate-mobile-brand"
                  value={mobileBrandInput}
                  onChange={(e) => {
                    setMobileBrandInput(e.target.value);
                    if (localError) setLocalError('');
                  }}
                  className="max-w-[175px] px-2.5 py-1 rounded-lg bg-slate-900/90 border border-amber-300/55 text-white text-xs font-extrabold outline-none cursor-pointer"
                >
                  <option value="">-- เลือกยี่ห้อมือถือ --</option>
                  {MOBILE_PHONE_BRANDS.map((brand) => (
                    <option key={brand} value={brand}>{brand}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 font-semibold shrink-0">ยี่ห้อ / รุ่นเครื่อง:</span>
                <span className="text-white font-extrabold truncate text-right">
                  {detecting ? 'กำลังตรวจสอบ...' : lockedDeviceName}
                </span>
              </div>
            )}

            {/* Mark 2: Operating System (iOS / Android for mobile, Windows/macOS for PC) */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 font-semibold shrink-0">ระบบปฏิบัติการ:</span>
              <span className="text-emerald-300 font-extrabold truncate text-right">
                {detecting ? '...' : accurateInfo?.osName || '-'}
              </span>
            </div>

            {/* Mark 3: Mandatory Thai Operator Name (Mobile-Clean Layout) */}
            <div className={`space-y-2 p-2.5 rounded-xl border ${
              operatorBlock.blocked
                ? 'bg-rose-500/10 border-rose-400/45'
                : 'bg-amber-400/[0.06] border-amber-300/25'
            }`}>
              <div className="flex items-center justify-between gap-2 flex-nowrap">
                <label
                  htmlFor="nkp-gate-operator-name"
                  className="text-amber-200 font-extrabold text-xs flex items-center gap-1.5 m-0 whitespace-nowrap shrink-0"
                >
                  <User size={13} className="text-amber-300 shrink-0" />
                  <span>ชื่อผู้ใช้งาน</span>
                  <span className="text-rose-400 font-black text-sm leading-none">*</span>
                </label>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                  * ภาษาไทยเท่านั้น
                </span>
              </div>
              <input
                ref={userNameInputRef}
                id="nkp-gate-operator-name"
                type="text"
                required
                disabled={operatorBlock.blocked || submitting}
                value={userNameInput}
                onChange={(e) => {
                  setUserNameInput(e.target.value);
                  if (localError) setLocalError('');
                }}
                placeholder="ระบุชื่อ-นามสกุล ภาษาไทย *"
                autoComplete="name"
                className={`w-full px-3 py-2.5 rounded-xl border text-amber-200 text-sm leading-snug font-bold placeholder:text-slate-500 outline-none ${
                  operatorBlock.blocked
                    ? 'bg-rose-950/40 border-rose-400 opacity-70 cursor-not-allowed'
                    : localError && !validateThaiOperatorName(userNameInput).valid
                    ? 'bg-slate-900/90 border-rose-400 focus:border-rose-400'
                    : 'bg-slate-900/90 border-amber-300/60 focus:border-amber-300'
                }`}
              />
              {operatorBlock.blocked && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/55 text-rose-200 text-[11px] font-extrabold">
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert size={12} className="text-rose-400 shrink-0" />
                    <span>ถูกบล็อก 5 นาที (กรอกชื่อมั่ว)</span>
                  </span>
                  <code className="px-1.5 py-0.5 rounded bg-rose-700/70 text-white font-mono font-black">
                    {formatCountdownMs(operatorBlock.remainingMs)}
                  </code>
                </div>
              )}
            </div>

            {/* Physical MAC Address (Desktop PC only; hidden on mobile phones) */}
            {isDesktop && (
              showMacBadge ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 font-semibold shrink-0">รหัสอุปกรณ์ (MAC):</span>
                  <div className="inline-flex items-center gap-1.5 min-w-0 justify-end">
                    <code className="inline-flex items-center gap-1 text-[11px] font-mono font-extrabold text-sky-300 bg-sky-500/10 px-2 py-0.5 rounded-md border border-sky-400/35 tracking-wide">
                      <span>{detecting ? '...' : resolvedDisplayMac}</span>
                      <Lock size={10} className="text-sky-400 shrink-0" />
                    </code>
                    {!isMacAutoLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMacAddress(true);
                          setLocalError('');
                        }}
                        title="แก้ไข MAC เครื่อง"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-slate-200 text-[10.5px] font-bold cursor-pointer shrink-0"
                      >
                        <Pencil size={10} />
                        <span>แก้ไข</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="nkp-gate-mac-address" className="text-sky-300 font-bold text-[11.5px] m-0">
                      รหัสอุปกรณ์ (MAC):
                    </label>
                    {editingMacAddress && normalizeMacAddress(macAddressInput) ? (
                      <button
                        type="button"
                        onClick={() => setEditingMacAddress(false)}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold cursor-pointer"
                      >
                        ตกลง
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-semibold">Physical address</span>
                    )}
                  </div>
                  <input
                    id="nkp-gate-mac-address"
                    type="text"
                    autoFocus={editingMacAddress}
                    value={macAddressInput}
                    onChange={(e) => {
                      setMacAddressInput(formatMacInput(e.target.value));
                      if (localError) setLocalError('');
                    }}
                    placeholder="เช่น 60-45-CB-9D-20-2C"
                    maxLength={17}
                    autoComplete="off"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-sky-400/55 text-sky-300 font-mono text-xs font-bold tracking-wider placeholder:text-slate-500 outline-none focus:border-sky-300"
                  />
                </div>
              )
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 font-semibold inline-flex items-center gap-1 shrink-0">
                <Clock size={12} className="text-sky-400" />
                <span>วันเวลาที่เข้าใช้งาน:</span>
              </span>
              <span className="text-slate-100 font-extrabold text-[11.5px] text-right">
                {accessClock.thaiDateTime}
              </span>
            </div>
          </div>

          {(localError || deviceError) && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold text-center">
              {localError || deviceError}
            </div>
          )}

          {/* Confirm Button */}
          <button
            type="submit"
            disabled={submitting || detecting || operatorBlock.blocked}
            className={`w-full py-3.5 px-5 rounded-xl font-black text-sm sm:text-base border inline-flex items-center justify-center gap-2 transition-all ${
              operatorBlock.blocked
                ? 'bg-slate-700 text-slate-300 border-slate-500 cursor-not-allowed opacity-80'
                : 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 hover:brightness-105 active:scale-[0.98] text-[#0b2545] border-amber-200/80 shadow-[0_12px_28px_-6px_rgba(245,158,11,0.5)] cursor-pointer disabled:opacity-60'
            }`}
          >
            {operatorBlock.blocked ? (
              <>
                <ShieldAlert size={18} />
                <span>ถูกบล็อกชั่วคราว ({formatCountdownMs(operatorBlock.remainingMs)})</span>
              </>
            ) : submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>กำลังบันทึกเข้าฐานข้อมูล ร.พ....</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} />
                <span>ยืนยัน</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

/**
 * Modal for inspecting and revoking verified devices linked to the current Firebase account.
 */
export function TrustedDevicesModal({ isOpen, onClose }) {
  const { currentUser, deviceInfo, subscribeTrustedDevices, revokeTrustedDevice } = useAuth();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState(null);

  useEffect(() => {
    if (!isOpen || !currentUser) return;
    setLoading(true);
    const unsub = subscribeTrustedDevices((list) => {
      setDevices(list);
      setLoading(false);
    });
    return () => unsub();
  }, [isOpen, currentUser, subscribeTrustedDevices]);

  if (!isOpen || typeof document === 'undefined') return null;

  const formatDate = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2350] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5 font-['Prompt']"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full shadow-2xl border-2 border-amber-300/75 dark:border-slate-700 overflow-hidden max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#091e3a] via-[#123868] to-[#0b3d2e] px-5 py-4 border-b-2 border-amber-400 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck size={19} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black m-0 truncate">
                อุปกรณ์ที่ยืนยันสิทธิ์ Auto-Login ({devices.length})
              </h3>
              <p className="text-[11px] text-amber-200/90 m-0 truncate">
                หากยกเลิกสิทธิ์ อุปกรณ์นั้นจะต้องกดยืนยันใหม่เมื่อเข้าเว็บครั้งถัดไป
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 cursor-pointer shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-2.5">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 size={28} className="animate-spin text-blue-500" />
              <span className="text-xs font-bold">กำลังโหลดรายชื่ออุปกรณ์...</span>
            </div>
          ) : devices.length === 0 ? (
            <div className="py-10 text-center text-sm font-bold text-slate-500">
              ยังไม่มีรายการอุปกรณ์ที่บันทึกไว้
            </div>
          ) : (
            devices.map((dev) => {
              const isCurrent = dev.deviceId === deviceInfo.deviceId;
              const mobileIcon = /iphone|ipad|android/i.test(dev.userAgent || '');
              return (
                <div
                  key={dev.deviceId}
                  className={`rounded-2xl p-3.5 border flex items-start justify-between gap-3 ${
                    isCurrent
                      ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {mobileIcon ? <Smartphone size={18} /> : <Laptop size={18} />}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {dev.partnerId && (
                          <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 font-mono text-[10px] font-black">
                            {dev.partnerId}
                          </span>
                        )}
                        <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white break-words">
                          {dev.deviceName || getFriendlyDeviceLabel(dev.userAgent, dev.platform)}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                            อุปกรณ์นี้
                          </span>
                        )}
                      </div>
                      {dev.userName && (
                        <div className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 break-words">
                          ผู้ใช้งาน: {dev.userName}
                        </div>
                      )}
                      {dev.computerName && (
                        <div className="text-[10.5px] font-mono font-bold text-slate-500 dark:text-slate-400 break-all">
                          เครื่อง: {dev.computerName}
                        </div>
                      )}
                      {dev.partnerName && (
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          {dev.partnerName}
                        </div>
                      )}
                      <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                        {dev.macAddress ? (
                          <>MAC: <span className="font-mono text-sky-700 dark:text-sky-300 font-bold">{dev.macAddress}</span> • </>
                        ) : (
                          <>UUID: <span className="font-mono">{dev.deviceId?.slice(0, 8)}</span> • </>
                        )}
                        ใช้งานล่าสุด: {dev.lastLoginThai || formatDate(dev.lastLogin)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={revokingId === dev.deviceId}
                    onClick={async () => {
                      setRevokingId(dev.deviceId);
                      try {
                        await revokeTrustedDevice(dev.deviceId, dev.uid);
                      } finally {
                        setRevokingId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-[11px] font-black cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {revokingId === dev.deviceId ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Trash2 size={13} />
                    )}
                    <span>ยกเลิก</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
