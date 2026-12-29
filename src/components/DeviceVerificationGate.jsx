import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  Laptop,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  autoFormatThaiFullName,
  clearOperatorBlock,
  detectAccurateDeviceInfo,
  formatCountdownMs,
  getAccessTimestampInfo,
  getAutoFallbackComputerName,
  getFriendlyDeviceLabel,
  getOperatorBlockState,
  isGenericDeviceLabel,
  isPrivateLanIp,
  MOBILE_PHONE_BRANDS,
  normalizeIpAddress,
  normalizeMacAddress,
  saveIpAddress,
  recordInvalidOperatorAttempt,
  validateThaiFullNameSingle,
  validateThaiOperatorName,
} from '../utils/deviceHelper';
import { ref, get } from 'firebase/database';
import { db } from '../firebase';
import { usePartnerCompanies } from '../data/partnerCompanies';
import { OFFICER_NAMES } from '../data/officerNames';

/**
 * Compact locked-spec route guard shown when an authenticated user opens the app from an unverified device.
 */
export function DeviceVerificationGate() {
  const { currentUser, isAdmin_2, partnerCompany, selectPartnerCompany, deviceInfo, trustCurrentDevice, deviceError, logout } = useAuth();
  const partnerCompanies = usePartnerCompanies();
  const navigate = useNavigate();
  const [accurateInfo, setAccurateInfo] = useState(deviceInfo);
  const [signoutNotice, setSignoutNotice] = useState(() => {
    try {
      return sessionStorage.getItem('nkp_signout_notice') || '';
    } catch {
      return '';
    }
  });
  const [nameFirstAlert, setNameFirstAlert] = useState('');
  const initialFormatted =
    !signoutNotice && deviceInfo?.userName && validateThaiOperatorName(deviceInfo.userName).valid
      ? autoFormatThaiFullName(deviceInfo.userName)
      : '';
  const [fullNameInput, setFullNameInput] = useState(initialFormatted);
  const [selectedOfficerName, setSelectedOfficerName] = useState(() => {
    const saved = (deviceInfo?.userName || '').trim();
    return OFFICER_NAMES.includes(saved) ? saved : '';
  });
  const [selectedPartnerId, setSelectedPartnerId] = useState(partnerCompany?.id || '');
  const [computerNameInput, setComputerNameInput] = useState(deviceInfo?.computerName || '');
  const [mobileBrandInput, setMobileBrandInput] = useState(
    deviceInfo?.deviceType !== 'desktop' ? (deviceInfo?.deviceBrand || '') : ''
  );
  const [macAddressInput, setMacAddressInput] = useState(deviceInfo?.macAddress || '');
  const [detecting, setDetecting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [operatorBlock, setOperatorBlock] = useState(() => getOperatorBlockState());
  const [accessClock, setAccessClock] = useState(() => getAccessTimestampInfo());
  const fullNameInputRef = useRef(null);
  const officerSelectRef = useRef(null);
  const partnerSelectRef = useRef(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  useEffect(() => {
    const timer = setInterval(() => {
      setAccessClock(getAccessTimestampInfo());
      setOperatorBlock(getOperatorBlockState());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-return to QR Login screen immediately after 30 seconds of inactivity
  useEffect(() => {
    const IDLE_LIMIT_MS = 30000;
    let lastActivityAt = Date.now();
    let idleTimer = null;

    const returnToQrImmediately = () => {
      if (submittingRef.current) return;
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      logout()
        .catch(() => {})
        .finally(() => {
          navigate('/login', { replace: true });
        });
    };

    const resetIdleTimer = () => {
      lastActivityAt = Date.now();
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(returnToQrImmediately, IDLE_LIMIT_MS);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && Date.now() - lastActivityAt >= IDLE_LIMIT_MS) {
        returnToQrImmediately();
      }
    };

    const activityEvents = [
      'mousemove',
      'mousedown',
      'keydown',
      'input',
      'change',
      'scroll',
      'click',
      'touchstart',
      'pointerdown',
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, resetIdleTimer, { passive: true, capture: true })
    );
    document.addEventListener('visibilitychange', handleVisibilityChange);
    resetIdleTimer();

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, resetIdleTimer, { capture: true })
      );
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [logout, navigate]);

  useEffect(() => {
    let active = true;
    detectAccurateDeviceInfo()
      .then(async (info) => {
        if (!active || !info) return;
        let resolvedComputer = info.computerName || '';
        let resolvedIp = normalizeIpAddress(info.ipAddress || '');
        if (info.deviceId && ((!resolvedComputer && info.deviceType === 'desktop') || !isPrivateLanIp(resolvedIp))) {
          try {
            const snap = await get(ref(db, `hospital_trusted_devices/${info.deviceId}`));
            const savedData = snap.val() || {};
            const fbComputer = String(savedData.computerName || '').trim();
            if (!resolvedComputer && fbComputer && !isGenericDeviceLabel(fbComputer)) {
              resolvedComputer = fbComputer;
            }
            const fbIp = normalizeIpAddress(savedData.ipAddress || '');
            if (!isPrivateLanIp(resolvedIp) && isPrivateLanIp(fbIp)) {
              resolvedIp = fbIp;
              saveIpAddress(fbIp);
            }
          } catch {
            // Ignore RTDB fallback
          }
        }
        if (info.deviceType === 'desktop' && !resolvedComputer) {
          resolvedComputer = getAutoFallbackComputerName(info.deviceId);
        }
        if (!active) return;
        setAccurateInfo(
          resolvedIp && resolvedIp !== info.ipAddress ? { ...info, ipAddress: resolvedIp } : info
        );
        const validFormatted =
          !signoutNotice && info.userName && validateThaiOperatorName(info.userName).valid
            ? autoFormatThaiFullName(info.userName)
            : '';
        setFullNameInput(validFormatted);
        const detectedOfficer = (info.userName || '').trim();
        if (OFFICER_NAMES.includes(detectedOfficer)) {
          setSelectedOfficerName((prev) => prev || detectedOfficer);
        }
        setComputerNameInput(resolvedComputer);
        setMobileBrandInput(info.deviceType !== 'desktop' ? (info.deviceBrand || '') : '');
        setMacAddressInput(info.macAddress || '');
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
    ? (isAdmin_2
        ? (selectedOfficerName || accurateInfo?.userName || 'ผู้ดูแลระบบ')
        : (autoFormatThaiFullName(fullNameInput) || accurateInfo?.userName || 'ผู้ใช้งานระบบ'))
    : (accurateInfo?.accurateDeviceName || deviceInfo.friendlyName);

  const handleTrustDevice = async (e) => {
    e.preventDefault();
    if (submitting || detecting) return;

    const cleanBrand = isMobileOrTablet
      ? (accurateInfo?.deviceBrandAuto ? accurateInfo?.deviceBrand : (mobileBrandInput || accurateInfo?.deviceBrand || '').trim())
      : (accurateInfo?.deviceBrand || '');

    let resolvedOperatorName = '';
    if (isAdmin_2) {
      const cleanOfficer = selectedOfficerName.trim();
      if (!cleanOfficer) {
        setLocalError('กรุณาเลือกชื่อเจ้าหน้าที่ผู้เข้าใช้งาน *');
        officerSelectRef.current?.focus();
        return;
      }
      resolvedOperatorName = cleanOfficer;
    } else {
      const currentBlock = getOperatorBlockState();
      if (currentBlock.blocked) {
        setOperatorBlock(currentBlock);
        setLocalError(`กรอกชื่อผู้ใช้งานไม่ถูกต้องหลายครั้ง กรุณารออีก ${formatCountdownMs(currentBlock.remainingMs)} นาที`);
        return;
      }

      const nameCheck = validateThaiFullNameSingle(fullNameInput);
      if (nameCheck.formatted && nameCheck.formatted !== fullNameInput) {
        setFullNameInput(nameCheck.formatted);
      }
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
        fullNameInputRef.current?.focus();
        return;
      }
      resolvedOperatorName = nameCheck.cleanName;
    }

    const activeCompany =
      partnerCompany ||
      partnerCompanies.find((c) => c.id === selectedPartnerId) ||
      null;
    if (!isAdmin_2 && !activeCompany) {
      setLocalError('กรุณาเลือกบริษัทคู่ค้า ร.พ.นครพิงค์ *');
      partnerSelectRef.current?.focus();
      return;
    }

    const cleanComputerName = isDesktop
      ? (computerNameInput || accurateInfo?.computerName || getAutoFallbackComputerName(accurateInfo?.deviceId)).trim()
      : '';

    const cleanMac = normalizeMacAddress(macAddressInput || accurateInfo?.macAddress || '');
    clearOperatorBlock();
    setOperatorBlock({ blocked: false, until: 0, remainingMs: 0, strikes: 0 });
    setLocalError('');
    setSubmitting(true);
    try {
      if (activeCompany) {
        selectPartnerCompany(activeCompany);
      }
      await trustCurrentDevice(activeCompany, {
        userName: resolvedOperatorName,
        computerName: cleanComputerName,
        macAddress: cleanMac,
        ipAddress: accurateInfo?.ipAddress || '',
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
      <div className="w-full max-w-md rounded-[26px] p-[2.5px] bg-gradient-to-br from-amber-400 via-orange-500 to-orange-600 shadow-[0_28px_70px_-12px_rgba(234,88,12,0.45),0_0_26px_rgba(251,146,60,0.35)]">
        <form
          onSubmit={handleTrustDevice}
          style={{
            background: 'linear-gradient(170deg, #b8d3ec 0%, #d4e6f6 50%, #c2dfea 100%)',
          }}
          className="rounded-[24px] overflow-hidden text-[#0b2545] p-5 sm:p-6 relative text-center"
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: "url('/nkp-it-bg.jpg')",
              backgroundSize: '90% auto',
              backgroundPosition: 'center 48%',
              backgroundRepeat: 'no-repeat',
              mixBlendMode: 'multiply',
              opacity: 0.92,
              WebkitMaskImage: 'radial-gradient(43% 31% at 50% 48%, #000 55%, transparent 98%)',
              maskImage: 'radial-gradient(43% 31% at 50% 48%, #000 55%, transparent 98%)',
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />
          <div className="relative z-10 space-y-4">
          {/* Prominent Nakornping Hospital Logo Seal (Unclipped, High-Contrast Ice-White Backdrop + Rotating Orange Rim) */}
          <div className="flex flex-col items-center">
            <div className="logo-orange-ring-wrap">
              <span className="logo-orange-ring-spinner" aria-hidden="true" />
              <div className="relative z-10 w-full h-full rounded-[25px] bg-gradient-to-br from-white via-sky-50 to-emerald-50 p-2 sm:p-3 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(255,255,255,0.95)]">
                <img
                  src="/โลโก้ ร.พ.png"
                  alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                  className="w-full h-full object-contain drop-shadow-xs"
                />
              </div>
            </div>

            <h3 className="text-lg font-black text-[#0b2545] m-0 leading-snug break-words drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
              {detecting ? 'กำลังอ่านข้อมูลเครื่อง...' : lockedDeviceName}
            </h3>
          </div>

          {/* Device Spec + Operator Info Card */}
          <div className="rounded-2xl bg-white/80 backdrop-blur-xs border-2 border-orange-500 shadow-md p-3.5 space-y-2.5 text-xs text-left">
            {(() => {
              const previewCompany =
                partnerCompany ||
                partnerCompanies.find((c) => c.id === selectedPartnerId) ||
                null;
              return (
                <div className="text-center text-[#0b3d5c] font-black text-[13px] pb-0.5">
                  {previewCompany?.name
                    ? `${previewCompany.partnerId ? `${previewCompany.partnerId} • ` : ''}${previewCompany.name}`
                    : isAdmin_2
                    ? 'กรุณาเลือกชื่อเจ้าหน้าที่ผู้เข้าใช้งาน'
                    : 'กรุณายืนยันชื่อผู้ใช้งานและเลือกบริษัทคู่ค้า'}
                  <div
                    aria-hidden="true"
                    className="h-[3px] mt-2 rounded-full shadow-[0_1px_4px_rgba(168,85,247,0.28)]"
                    style={{
                      background: 'linear-gradient(90deg, #ef4444, #f97316, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7)',
                    }}
                  />
                </div>
              );
            })()}
            {/* Mark 2: Operating System (iOS / Android for mobile, Windows/macOS for PC) */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600 font-bold shrink-0">ระบบปฏิบัติการ:</span>
              <span className="text-emerald-700 font-black truncate text-right">
                {detecting ? '...' : accurateInfo?.osName || '-'}
              </span>
            </div>

            {/* Mark 2: Staff Officer Selector (Admin/Staff Only) OR Single Continuous Thai Full Name (Partners, Compact Centered) */}
            {isAdmin_2 ? (
              <div className={`w-[92%] max-w-[330px] mx-auto space-y-1.5 p-2 rounded-xl border ${
                localError && !selectedOfficerName
                  ? 'bg-rose-50/95 border-rose-500'
                  : 'bg-sky-50/90 border-sky-600/25'
              }`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="nkp-gate-officer-name"
                    className="text-[#0b2545] font-extrabold text-xs flex items-center gap-1.5 m-0 whitespace-nowrap shrink-0"
                  >
                    <User size={13} className="text-sky-600 shrink-0" />
                    <span>ชื่อเจ้าหน้าที่</span>
                    <span className="text-rose-600 font-black text-sm leading-none">*</span>
                  </label>
                  {selectedOfficerName ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-700 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                      เลือกเจ้าหน้าที่แล้ว
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-700 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                      * เลือกชื่อเจ้าหน้าที่
                    </span>
                  )}
                </div>
                <select
                  ref={officerSelectRef}
                  id="nkp-gate-officer-name"
                  required
                  disabled={submitting}
                  value={selectedOfficerName}
                  onInvalid={(e) => e.target.setCustomValidity('กรุณาเลือกชื่อเจ้าหน้าที่')}
                  onChange={(e) => {
                    e.target.setCustomValidity('');
                    setSelectedOfficerName(e.target.value);
                    if (localError) setLocalError('');
                  }}
                  style={{ textAlignLast: 'center' }}
                  className={`w-full px-2.5 py-2 rounded-lg bg-white border text-[13.5px] sm:text-sm font-bold text-center outline-none cursor-pointer disabled:cursor-not-allowed ${
                    localError && !selectedOfficerName
                      ? 'border-rose-500 text-rose-700'
                      : selectedOfficerName
                      ? 'border-sky-700/45 text-[#0b2545]'
                      : 'border-sky-700/35 text-slate-500'
                  }`}
                >
                  <option value="">-- เลือกชื่อ-สกุล เจ้าหน้าที่ * --</option>
                  {OFFICER_NAMES.map((name) => (
                    <option key={name} value={name} className="bg-white text-[#0b2545]">
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className={`w-[92%] max-w-[330px] mx-auto space-y-1.5 p-2 rounded-xl border-2 ${
                operatorBlock.blocked
                  ? 'bg-rose-50/95 border-rose-500'
                  : 'bg-sky-50/90 border-orange-500'
              }`}>
                {signoutNotice && (
                  <div
                    role="alert"
                    className="px-2 py-1 rounded-lg bg-orange-50 border border-orange-400 text-orange-700 text-[11px] font-extrabold text-center"
                  >
                    {signoutNotice}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="nkp-gate-full-name"
                    className="text-[#0b2545] font-extrabold text-xs flex items-center gap-1.5 m-0 whitespace-nowrap shrink-0"
                  >
                    <User size={13} className="text-sky-600 shrink-0" />
                    <span>ชื่อ-สกุล ผู้ใช้งาน</span>
                    <span className="text-rose-600 font-black text-sm leading-none">*</span>
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-700 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                    * ใช้ชื่อ-สกุลภาษาไทย
                  </span>
                </div>
                <input
                  ref={fullNameInputRef}
                  id="nkp-gate-full-name"
                  type="text"
                  required
                  disabled={operatorBlock.blocked || submitting}
                  value={fullNameInput}
                  onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกข้อมูลให้ครบถ้วน')}
                  onChange={(e) => {
                    e.target.setCustomValidity('');
                    const nextVal = e.target.value.replace(/^\s+/, '').replace(/ {2,}/g, ' ');
                    setFullNameInput(nextVal);
                    if (localError) setLocalError('');
                    if (nameFirstAlert) setNameFirstAlert('');
                    if (signoutNotice) {
                      setSignoutNotice('');
                      try {
                        sessionStorage.removeItem('nkp_signout_notice');
                      } catch {
                        // Ignore storage restriction
                      }
                    }
                  }}
                  onBlur={() => {
                    if (!fullNameInput.trim()) return;
                    const formatted = autoFormatThaiFullName(fullNameInput);
                    if (formatted && formatted !== fullNameInput) {
                      setFullNameInput(formatted);
                    }
                  }}
                  placeholder="พิมพ์ชื่อ-นามสกุล (ภาษาไทย) *"
                  autoComplete="name"
                  className={`w-full px-2.5 py-2 rounded-lg border-2 text-[13.5px] sm:text-sm leading-snug font-bold text-center outline-none disabled:cursor-not-allowed ${
                    operatorBlock.blocked
                      ? 'bg-rose-50 border-rose-400 text-rose-900 placeholder:text-rose-400 opacity-70'
                      : localError && !validateThaiFullNameSingle(fullNameInput).valid
                      ? 'bg-gradient-to-b from-white to-sky-50 border-rose-500 text-[#0b2545] placeholder:text-slate-500 shadow-[inset_0_1px_2px_rgba(14,116,144,0.08),0_2px_6px_rgba(249,115,22,0.10)]'
                      : 'bg-gradient-to-b from-white to-sky-50 border-orange-500 focus:border-orange-600 text-[#0b2545] placeholder:text-slate-500 shadow-[inset_0_1px_2px_rgba(14,116,144,0.08),0_2px_6px_rgba(249,115,22,0.10)]'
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
            )}

            {/* Mark 3: Required Nakornping Partner Company Selector (Compact Centered) */}
            {!isAdmin_2 && !partnerCompany && (() => {
              const selectedComp = partnerCompanies.find((c) => c.id === selectedPartnerId) || null;
              return (
                <div className={`w-[92%] max-w-[330px] mx-auto space-y-1.5 rounded-xl bg-sky-50/90 border-2 p-2 ${
                  localError && !selectedComp ? 'border-rose-500' : 'border-orange-500'
                }`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label
                      htmlFor="nkp-gate-partner-company"
                      className="inline-flex items-center gap-1.5 text-[#0b2545] font-extrabold text-xs m-0"
                    >
                      <Building2 size={13} className="text-sky-600 shrink-0" />
                      <span>บริษัทคู่ค้า ร.พ.นครพิงค์</span>
                      <span className="text-rose-600 font-black text-sm leading-none">*</span>
                    </label>
                    {selectedComp ? (
                      <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-yellow-300 to-amber-500 text-slate-950 font-mono text-[10.5px] font-black tracking-wider whitespace-nowrap shrink-0">
                        ID: {selectedComp.partnerId}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-700 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                        * เลือกบริษัทของท่าน
                      </span>
                    )}
                  </div>
                  <select
                    ref={partnerSelectRef}
                    id="nkp-gate-partner-company"
                    required
                    disabled={operatorBlock.blocked || submitting}
                    value={selectedPartnerId}
                    onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกข้อมูลให้ครบถ้วน')}
                    onMouseDown={(e) => {
                      if (operatorBlock.blocked || submitting) return;
                      if (!validateThaiFullNameSingle(fullNameInput).valid) {
                        e.preventDefault();
                        setNameFirstAlert('กรุณาลงชื่อ-สกุลก่อนใช้งาน');
                        fullNameInputRef.current?.focus();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (operatorBlock.blocked || submitting) return;
                      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key) && !validateThaiFullNameSingle(fullNameInput).valid) {
                        e.preventDefault();
                        setNameFirstAlert('กรุณาลงชื่อ-สกุลก่อนใช้งาน');
                        fullNameInputRef.current?.focus();
                      }
                    }}
                    onChange={(e) => {
                      e.target.setCustomValidity('');
                      if (!validateThaiFullNameSingle(fullNameInput).valid) {
                        setNameFirstAlert('กรุณาลงชื่อ-สกุลก่อนใช้งาน');
                        fullNameInputRef.current?.focus();
                        return;
                      }
                      setSelectedPartnerId(e.target.value);
                      if (localError) setLocalError('');
                    }}
                    style={{ textAlignLast: 'center', colorScheme: 'light' }}
                    className={`w-full px-2.5 py-2 rounded-lg bg-gradient-to-b from-white to-sky-50 border-2 text-[13.5px] sm:text-sm font-bold text-center shadow-[inset_0_1px_2px_rgba(14,116,144,0.08),0_2px_6px_rgba(249,115,22,0.10)] outline-none cursor-pointer disabled:cursor-not-allowed ${
                      localError && !selectedComp
                        ? 'border-rose-500 text-rose-700'
                        : selectedPartnerId
                        ? 'border-orange-500 text-[#0b2545]'
                        : 'border-orange-500 text-slate-600'
                    }`}
                  >
                    <option value="" className="bg-white text-slate-500">-- เลือกบริษัทคู่ค้า ร.พ.นครพิงค์ * --</option>
                    {partnerCompanies.map((comp) => (
                      <option key={comp.id} value={comp.id} className="bg-white text-[#0b2545]">
                        {comp.partnerId} • {comp.name}
                      </option>
                    ))}
                  </select>
                  {selectedComp && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-100/90 border border-emerald-400 text-[11.5px]">
                      <span className="text-emerald-900 font-extrabold truncate">{selectedComp.name}</span>
                      <code className="text-slate-950 bg-yellow-300 px-1.5 py-0.5 rounded font-mono font-black shrink-0">
                        {selectedComp.partnerId}
                      </code>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600 font-bold inline-flex items-center gap-1 shrink-0">
                <Clock size={12} className="text-sky-600" />
                <span>วันเวลาที่เข้าใช้งาน:</span>
              </span>
              <span className="text-slate-900 font-extrabold text-[11.5px] text-right">
                {accessClock.thaiDateTime}
              </span>
            </div>
          </div>

          {(localError || deviceError) && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-100 border border-rose-400 text-rose-800 text-xs font-extrabold text-center">
              {localError || deviceError}
            </div>
          )}

          {/* Confirm Button */}
          <button
            type="submit"
            disabled={submitting || detecting || (!isAdmin_2 && operatorBlock.blocked)}
            className={`w-full py-3.5 px-5 rounded-xl font-black text-sm sm:text-base border inline-flex items-center justify-center gap-2 transition-all ${
              !isAdmin_2 && operatorBlock.blocked
                ? 'bg-slate-700 text-slate-300 border-slate-500 cursor-not-allowed opacity-80'
                : 'bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 hover:brightness-105 active:scale-[0.98] text-[#0b2545] border-amber-200/80 shadow-[0_12px_28px_-6px_rgba(245,158,11,0.5)] cursor-pointer disabled:opacity-60'
            }`}
          >
            {!isAdmin_2 && operatorBlock.blocked ? (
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

          {nameFirstAlert && (
            <div
              role="dialog"
              aria-modal="true"
              onClick={() => {
                setNameFirstAlert('');
                fullNameInputRef.current?.focus();
              }}
              className="fixed inset-0 z-[10050] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[340px] rounded-3xl p-6 bg-gradient-to-b from-white to-orange-50 border-2 border-orange-400 shadow-[0_24px_60px_-12px_rgba(249,115,22,0.42)] text-center flex flex-col items-center gap-2.5"
              >
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-orange-500 to-rose-600 flex items-center justify-center shadow-[0_0_0_8px_rgba(249,115,22,0.15),0_10px_22px_rgba(225,29,72,0.32)]">
                  <ShieldAlert size={28} className="text-white" strokeWidth={2.5} />
                </div>
                <div className="text-[#0b2545] text-lg font-black leading-snug mt-1">
                  {nameFirstAlert}
                </div>
                <div className="text-slate-500 text-xs font-semibold leading-relaxed">
                  กรุณากรอกชื่อ-นามสกุล (ภาษาไทย) ในช่องที่ 1 ก่อนเลือกบริษัทคู่ค้า
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNameFirstAlert('');
                    setTimeout(() => fullNameInputRef.current?.focus(), 20);
                  }}
                  className="mt-1.5 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 text-white text-sm font-black shadow-[0_8px_18px_-4px_rgba(234,88,12,0.45)] cursor-pointer border-0"
                >
                  รับทราบ / กรอกชื่อ-สกุล
                </button>
              </div>
            </div>
          )}
          </div>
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
