import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Database,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Smartphone,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  PARTNER_THEME_PRESETS,
  addFirebasePartnerCompany,
  deleteFirebasePartnerCompany,
  deriveShortTagFromName,
  getNextPartnerId,
  usePartnerCompanies,
} from '../data/partnerCompanies';
import CompanyEmblem from './CompanyEmblem';

function playAdminAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
  } catch {
    // Ignore autoplay restrictions
  }
}

function formatThaiDateTime(iso) {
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
}

/**
 * Hospital Admin Real-Time Device Registration Notification Center & Central Registry Modal.
 */
export default function HospitalDeviceNotifications({
  enableToast = false,
  standalone = false,
  initialTab = 'alerts',
}) {
  const {
    currentUser,
    isAdmin_2,
    isDeviceCenterOnly,
    deviceInfo,
    logout,
    subscribeDeviceNotifications,
    subscribeHospitalDevices,
    subscribeDeviceAccessLogs,
    markDeviceNotificationRead,
    markAllDeviceNotificationsRead,
    deleteDeviceNotifications,
    clearAllDeviceNotifications,
    deleteDeviceAccessLogs,
    clearAllDeviceAccessLogs,
    revokeTrustedDevice,
  } = useAuth();
  const navigate = useNavigate();

  const canViewCenter = Boolean(currentUser && (isAdmin_2 || isDeviceCenterOnly));
  const canClearMessages = Boolean(currentUser && isAdmin_2);

  const partnerCompanies = usePartnerCompanies();
  const nextSuggestedPartnerId = useMemo(
    () => getNextPartnerId(partnerCompanies),
    [partnerCompanies]
  );

  const [notifications, setNotifications] = useState([]);
  const [hospitalDevices, setHospitalDevices] = useState([]);
  const [accessLogs, setAccessLogs] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [liveToast, setLiveToast] = useState(null);
  const [revokingId, setRevokingId] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [selectedAlertIds, setSelectedAlertIds] = useState([]);
  const [selectedLogIds, setSelectedLogIds] = useState([]);
  const [confirmClear, setConfirmClear] = useState(null); // { target: 'alerts' | 'logs' | 'partner', mode?: 'selected' | 'all', ids?: string[], company?: object }
  const [isClearing, setIsClearing] = useState(false);
  const [actionNotice, setActionNotice] = useState(null); // { type: 'success' | 'error', text: string }

  // New Partner Company Form State (saved to Firebase RTDB: hospital_partner_companies)
  const [partnerNameInput, setPartnerNameInput] = useState('');
  const [partnerIdInput, setPartnerIdInput] = useState('');
  const [partnerShortTagInput, setPartnerShortTagInput] = useState('');
  const [partnerSubTagInput, setPartnerSubTagInput] = useState('');
  const [partnerThemeId, setPartnerThemeId] = useState(PARTNER_THEME_PRESETS[0].id);
  const [savingPartner, setSavingPartner] = useState(false);
  const [partnerFormError, setPartnerFormError] = useState('');

  const selectedThemePreset = useMemo(
    () => PARTNER_THEME_PRESETS.find((t) => t.id === partnerThemeId) || PARTNER_THEME_PRESETS[0],
    [partnerThemeId]
  );

  const previewPartnerCompany = useMemo(() => {
    const cleanName = partnerNameInput.trim() || 'ชื่อบริษัทคู่ค้าใหม่';
    return {
      id: 'preview',
      partnerId: (partnerIdInput.trim() || nextSuggestedPartnerId).toUpperCase(),
      name: cleanName,
      shortTag: partnerShortTagInput.trim() || deriveShortTagFromName(cleanName),
      subTag: partnerSubTagInput.trim() || 'PARTNER',
      gradient: selectedThemePreset.gradient,
      shadow: selectedThemePreset.shadow,
      emblemBg: selectedThemePreset.emblemBg,
      emblemText: selectedThemePreset.emblemText,
      emblemType: 'custom',
    };
  }, [partnerNameInput, partnerIdInput, partnerShortTagInput, partnerSubTagInput, nextSuggestedPartnerId, selectedThemePreset]);

  const sortedPartnerList = useMemo(() => {
    const customItems = partnerCompanies
      .filter((c) => c.isCustom)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const defaultItems = partnerCompanies.filter((c) => !c.isCustom);
    return [...customItems, ...defaultItems];
  }, [partnerCompanies]);

  const customPartnerCount = useMemo(
    () => partnerCompanies.filter((c) => c.isCustom).length,
    [partnerCompanies]
  );
  const initialLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const suppressToastUntilRef = useRef(0);

  const showNotice = (type, text) => {
    setActionNotice({ type, text });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setActionNotice(null), 3500);
  };

  useEffect(() => {
    if (!canViewCenter) return undefined;

    const unsubNotifs = subscribeDeviceNotifications((items) => {
      setNotifications(items);

      if (!initialLoadedRef.current) {
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        initialLoadedRef.current = true;
        return;
      }

      if (Date.now() < suppressToastUntilRef.current) {
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        return;
      }

      if (!enableToast) return;
      const newestUnread = items.find((n) => !n.read && !seenNotifIdsRef.current.has(n.id));
      items.forEach((n) => seenNotifIdsRef.current.add(n.id));

      if (newestUnread) {
        setLiveToast(newestUnread);
        playAdminAlertChime();
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setLiveToast(null), 9000);
      }
    });

    const unsubDevices = subscribeHospitalDevices((list) => {
      setHospitalDevices(list);
    });

    const unsubLogs = subscribeDeviceAccessLogs((logs) => {
      setAccessLogs(logs);
    });

    return () => {
      unsubNotifs();
      unsubDevices();
      unsubLogs();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [canViewCenter, enableToast, subscribeDeviceNotifications, subscribeHospitalDevices, subscribeDeviceAccessLogs]);

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications]
  );
  const unreadCount = unreadIds.length;

  const existingAlertIdSet = useMemo(() => new Set(notifications.map((n) => n.id)), [notifications]);
  const existingLogIdSet = useMemo(() => new Set(accessLogs.map((l) => l.id)), [accessLogs]);

  const activeSelectedAlertIds = useMemo(
    () => selectedAlertIds.filter((id) => existingAlertIdSet.has(id)),
    [selectedAlertIds, existingAlertIdSet]
  );
  const activeSelectedAlertSet = useMemo(() => new Set(activeSelectedAlertIds), [activeSelectedAlertIds]);

  const activeSelectedLogIds = useMemo(
    () => selectedLogIds.filter((id) => existingLogIdSet.has(id)),
    [selectedLogIds, existingLogIdSet]
  );
  const activeSelectedLogSet = useMemo(() => new Set(activeSelectedLogIds), [activeSelectedLogIds]);

  const allAlertsSelected = notifications.length > 0 && activeSelectedAlertIds.length === notifications.length;
  const allLogsSelected = accessLogs.length > 0 && activeSelectedLogIds.length === accessLogs.length;

  const toggleAlertSelection = (id) => {
    setSelectedAlertIds((prev) => {
      const validPrev = prev.filter((itemId) => existingAlertIdSet.has(itemId));
      return validPrev.includes(id) ? validPrev.filter((itemId) => itemId !== id) : [...validPrev, id];
    });
  };

  const toggleAllAlerts = () => {
    if (allAlertsSelected) {
      setSelectedAlertIds([]);
    } else {
      setSelectedAlertIds(notifications.map((n) => n.id));
    }
  };

  const toggleLogSelection = (id) => {
    setSelectedLogIds((prev) => {
      const validPrev = prev.filter((itemId) => existingLogIdSet.has(itemId));
      return validPrev.includes(id) ? validPrev.filter((itemId) => itemId !== id) : [...validPrev, id];
    });
  };

  const toggleAllLogs = () => {
    if (allLogsSelected) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(accessLogs.map((l) => l.id));
    }
  };

  const handleCloseModal = () => {
    if (isClearing) return;
    setOpen(false);
    setConfirmClear(null);
    setSelectedAlertIds([]);
    setSelectedLogIds([]);
  };

  const handleConfirmClear = async () => {
    if (!confirmClear || isClearing) return;
    if (confirmClear.target !== 'partner' && !isAdmin_2) return;
    if (confirmClear.target === 'partner' && !canViewCenter) return;
    setIsClearing(true);
    try {
      if (confirmClear.target === 'alerts') {
        suppressToastUntilRef.current = Date.now() + 3000;
        if (confirmClear.mode === 'all') {
          await clearAllDeviceNotifications();
          setSelectedAlertIds([]);
          setLiveToast(null);
          showNotice('success', 'เคลียร์ข้อความแจ้งเตือนทั้งหมดเรียบร้อยแล้ว');
        } else {
          const idsToDelete = confirmClear.ids || [];
          await deleteDeviceNotifications(idsToDelete);
          setSelectedAlertIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
          setLiveToast((prev) => (prev && idsToDelete.includes(prev.id) ? null : prev));
          showNotice('success', `เคลียร์ข้อความแจ้งเตือนที่เลือก ${idsToDelete.length} รายการเรียบร้อยแล้ว`);
        }
      } else if (confirmClear.target === 'logs') {
        if (confirmClear.mode === 'all') {
          await clearAllDeviceAccessLogs();
          setSelectedLogIds([]);
          showNotice('success', 'เคลียร์ประวัติเข้าใช้งานทั้งหมดเรียบร้อยแล้ว');
        } else {
          const idsToDelete = confirmClear.ids || [];
          await deleteDeviceAccessLogs(idsToDelete);
          setSelectedLogIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));
          showNotice('success', `เคลียร์ประวัติเข้าใช้งานที่เลือก ${idsToDelete.length} รายการเรียบร้อยแล้ว`);
        }
      } else if (confirmClear.target === 'partner' && confirmClear.company?.id) {
        await deleteFirebasePartnerCompany(confirmClear.company.id);
        showNotice(
          'success',
          `ลบบริษัทคู่ค้า "${confirmClear.company.name}" (${confirmClear.company.partnerId}) ออกจาก Firebase เรียบร้อยแล้ว`
        );
      }
      setConfirmClear(null);
    } catch (err) {
      console.error('Failed to process delete action:', err);
      showNotice(
        'error',
        err?.message || 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsClearing(false);
    }
  };

  const handleAddPartnerSubmit = async (e) => {
    e.preventDefault();
    if (savingPartner || !canViewCenter) return;
    setPartnerFormError('');

    const cleanName = partnerNameInput.trim();
    if (!cleanName) {
      setPartnerFormError('กรุณากรอกชื่อบริษัทคู่ค้าก่อนบันทึก');
      return;
    }

    setSavingPartner(true);
    try {
      const created = await addFirebasePartnerCompany(
        {
          name: cleanName,
          partnerId: partnerIdInput.trim() || nextSuggestedPartnerId,
          shortTag: partnerShortTagInput.trim(),
          subTag: partnerSubTagInput.trim(),
          themeId: partnerThemeId,
        },
        {
          existingCompanies: partnerCompanies,
          createdBy: deviceInfo?.userName || currentUser?.email || '',
        }
      );
      setPartnerNameInput('');
      setPartnerIdInput('');
      setPartnerShortTagInput('');
      setPartnerSubTagInput('');
      setPartnerThemeId(
        PARTNER_THEME_PRESETS[(partnerCompanies.length + 1) % PARTNER_THEME_PRESETS.length].id
      );
      showNotice(
        'success',
        `เพิ่มบริษัทคู่ค้า "${created.name}" (${created.partnerId}) บันทึกลง Firebase เรียบร้อยแล้ว`
      );
    } catch (err) {
      console.error('Failed to add partner company:', err);
      setPartnerFormError(err?.message || 'ไม่สามารถบันทึกบริษัทคู่ค้าลง Firebase ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleStandaloneLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  if (!canViewCenter) return null;

  const panelCard = (
    <>
    <div
      className={`bg-white dark:bg-slate-900 rounded-3xl max-w-5xl w-full shadow-2xl border-2 border-amber-300/80 dark:border-slate-700 overflow-hidden flex flex-col ${
        standalone ? 'h-[92dvh] sm:h-[90dvh]' : 'max-h-[90dvh]'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#091e3a] via-[#123868] to-[#0b3d2e] px-5 py-4 border-b-2 border-amber-400 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-white p-1 border-2 border-amber-300 flex items-center justify-center shrink-0">
                  <img src="/โลโก้ ร.พ.png" alt="ร.พ.นครพิงค์" className="w-full h-full object-contain" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black m-0 truncate">
                    ศูนย์แจ้งเตือนและฐานข้อมูลอุปกรณ์ (ร.พ.นครพิงค์)
                  </h3>
                  <p className="text-[11px] text-amber-200/95 m-0 truncate">
                    เชื่อมข้อมูลบริษัทคู่ค้าและอุปกรณ์ที่ยืนยันเข้าสู่ระบบแบบเรียลไทม์
                  </p>
                </div>
              </div>
              {standalone ? (
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={handleStandaloneLogout}
                  title="ออกจากระบบ"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-100 border border-rose-300/40 text-xs font-black cursor-pointer shrink-0 transition-all disabled:opacity-50"
                >
                  {loggingOut ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={handleCloseModal}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* Tabs + Admin Action Toolbar */}
            <div className="px-2.5 sm:px-6 py-2.5 sm:py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('alerts')}
                  className={`min-w-0 w-full overflow-hidden inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs md:text-[13px] font-black border cursor-pointer transition-all touch-manipulation ${
                    activeTab === 'alerts'
                      ? 'bg-[#0b2545] text-amber-300 border-[#0b2545] shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Bell size={13} className="shrink-0" />
                  <span className="truncate">แจ้งเตือน ({notifications.length})</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9.5px] sm:text-[10px] leading-none shrink-0">
                      {unreadCount}
                      <span className="hidden sm:inline"> ใหม่</span>
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('registry')}
                  className={`min-w-0 w-full overflow-hidden inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs md:text-[13px] font-black border cursor-pointer transition-all touch-manipulation ${
                    activeTab === 'registry'
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Database size={13} className="shrink-0" />
                  <span className="truncate">ฐานข้อมูลอุปกรณ์ ({hospitalDevices.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className={`min-w-0 w-full overflow-hidden inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs md:text-[13px] font-black border cursor-pointer transition-all touch-manipulation ${
                    activeTab === 'logs'
                      ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Clock size={13} className="shrink-0" />
                  <span className="truncate">ประวัติเข้าใช้งาน ({accessLogs.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('partners');
                    setPartnerFormError('');
                  }}
                  className={`min-w-0 w-full overflow-hidden inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs md:text-[13px] font-black border cursor-pointer transition-all touch-manipulation ${
                    activeTab === 'partners'
                      ? 'bg-purple-700 text-white border-purple-700 shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/40 hover:bg-purple-50 dark:hover:bg-purple-500/10'
                  }`}
                >
                  <Building2 size={13} className="shrink-0" />
                  <span className="truncate">เพิ่มบริษัทคู่ค้า ({partnerCompanies.length})</span>
                </button>
              </div>

              {activeTab === 'alerts' && (canClearMessages ? notifications.length > 0 : unreadCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canClearMessages && (
                      <button
                        type="button"
                        disabled={isClearing}
                        onClick={toggleAllAlerts}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-black cursor-pointer transition-all disabled:opacity-50 ${
                          allAlertsSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {allAlertsSelected ? <CheckSquare size={13} /> : <Square size={13} />}
                        <span>{allAlertsSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}</span>
                      </button>
                    )}

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        disabled={isClearing}
                        onClick={() => markAllDeviceNotificationsRead(unreadIds)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-black cursor-pointer disabled:opacity-50"
                      >
                        <CheckCheck size={13} />
                        <span>อ่านทั้งหมด</span>
                      </button>
                    )}

                    {canClearMessages && activeSelectedAlertIds.length > 0 && (
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                        เลือกแล้ว {activeSelectedAlertIds.length}/{notifications.length}
                      </span>
                    )}
                  </div>

                  {canClearMessages && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isClearing || activeSelectedAlertIds.length === 0}
                        onClick={() =>
                          setConfirmClear({
                            target: 'alerts',
                            mode: 'selected',
                            ids: [...activeSelectedAlertIds],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white border border-rose-600 text-[11px] font-black cursor-pointer shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 size={13} />
                        <span>เคลียร์ที่เลือก ({activeSelectedAlertIds.length})</span>
                      </button>

                      <button
                        type="button"
                        disabled={isClearing}
                        onClick={() =>
                          setConfirmClear({
                            target: 'alerts',
                            mode: 'all',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-[11px] font-black cursor-pointer transition-all disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                        <span>เคลียร์ทั้งหมด</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {canClearMessages && activeTab === 'logs' && accessLogs.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isClearing}
                      onClick={toggleAllLogs}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-black cursor-pointer transition-all disabled:opacity-50 ${
                        allLogsSelected
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {allLogsSelected ? <CheckSquare size={13} /> : <Square size={13} />}
                      <span>{allLogsSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}</span>
                    </button>

                    {activeSelectedLogIds.length > 0 && (
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                        เลือกแล้ว {activeSelectedLogIds.length}/{accessLogs.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isClearing || activeSelectedLogIds.length === 0}
                      onClick={() =>
                        setConfirmClear({
                          target: 'logs',
                          mode: 'selected',
                          ids: [...activeSelectedLogIds],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white border border-rose-600 text-[11px] font-black cursor-pointer shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 size={13} />
                      <span>เคลียร์ที่เลือก ({activeSelectedLogIds.length})</span>
                    </button>

                    <button
                      type="button"
                      disabled={isClearing}
                      onClick={() =>
                        setConfirmClear({
                          target: 'logs',
                          mode: 'all',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-[11px] font-black cursor-pointer transition-all disabled:opacity-50"
                    >
                      <Trash2 size={13} />
                      <span>เคลียร์ทั้งหมด</span>
                    </button>
                  </div>
                </div>
              )}

              {actionNotice && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border ${
                    actionNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35'
                  }`}
                >
                  <span>{actionNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setActionNotice(null)}
                    className="p-0.5 rounded bg-transparent border-0 text-current opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-2.5">
              {activeTab === 'alerts' ? (
                notifications.length === 0 ? (
                  <div className="py-12 text-center text-sm font-bold text-slate-400">
                    ยังไม่มีการแจ้งเตือนอุปกรณ์ใหม่
                  </div>
                ) : (
                  notifications.map((n) => {
                    const isMobile = /iphone|ipad|android/i.test(`${n.osName || ''} ${n.deviceName || ''}`);
                    const isSelected = activeSelectedAlertSet.has(n.id);
                    return (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (!canClearMessages) {
                            if (!n.read) markDeviceNotificationRead(n.id);
                            return;
                          }
                          if (activeSelectedAlertIds.length > 0 || n.read) {
                            toggleAlertSelection(n.id);
                          } else {
                            markDeviceNotificationRead(n.id);
                          }
                        }}
                        className={`rounded-2xl p-3.5 border transition-all cursor-pointer flex items-start gap-3 ${
                          canClearMessages && isSelected
                            ? 'bg-rose-50/85 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/50 ring-2 ring-rose-400/50 shadow-xs'
                            : !n.read
                              ? 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {canClearMessages && (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label={`เลือกข้อความแจ้งเตือน ${n.partnerName || n.partnerId || ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleAlertSelection(n.id);
                            }}
                            className={`mt-2 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-rose-400'
                            }`}
                          >
                            {isSelected && <Check size={13} strokeWidth={3} />}
                          </button>
                        )}
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            !n.read
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isMobile ? <Smartphone size={18} /> : <Laptop size={18} />}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[10.5px] font-black">
                              {n.partnerId || 'NKP'}
                            </span>
                            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                              {n.partnerName || n.accountEmail}
                            </span>
                            {!n.read && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9.5px] font-black">
                                ใหม่
                              </span>
                            )}
                          </div>
                          {n.userName && (
                            <div className="text-xs font-black text-amber-700 dark:text-amber-300 break-words">
                              ผู้ใช้งาน: {n.userName}{n.computerName ? ` (${n.computerName})` : ''}
                            </div>
                          )}
                          {!n.userName && n.computerName && (
                            <div className="text-xs font-mono font-black text-amber-700 dark:text-amber-300 break-all">
                              ชื่อเครื่อง: {n.computerName}
                            </div>
                          )}
                          <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 break-words">
                            รุ่นอุปกรณ์: {n.deviceName}{n.osName ? ` • ${n.osName}` : ''}
                          </div>
                          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                            {n.macAddress ? (
                              <>MAC: <span className="font-mono text-sky-700 dark:text-sky-300 font-bold">{n.macAddress}</span></>
                            ) : (
                              <>UUID: <span className="font-mono">{n.deviceId?.slice(0, 8)}</span></>
                            )}
                            {' • '}บันทึกเมื่อ: {n.accessThai || formatThaiDateTime(n.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )
              ) : activeTab === 'registry' ? (
                hospitalDevices.length === 0 ? (
                  <div className="py-12 text-center text-sm font-bold text-slate-400">
                    ยังไม่มีข้อมูลอุปกรณ์ในฐานข้อมูลโรงพยาบาล
                  </div>
                ) : (
                  hospitalDevices.map((dev) => {
                  const isCurrent = dev.deviceId === deviceInfo?.deviceId;
                  const isMobile = /iphone|ipad|android/i.test(dev.userAgent || dev.osName || '');
                  return (
                    <div
                      key={dev.deviceId}
                      className={`rounded-2xl p-3 sm:p-3.5 border flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3 ${
                        isCurrent
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0b2545] text-amber-300 flex items-center justify-center shrink-0">
                          {isMobile ? <Smartphone size={17} /> : <Laptop size={17} />}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 font-mono text-[10.5px] font-black">
                              {dev.partnerId || 'NKP'}
                            </span>
                            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white break-words">
                              {dev.partnerName || dev.accountEmail}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                                เครื่องนี้
                              </span>
                            )}
                          </div>
                          {dev.userName && (
                            <div className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-start gap-1 break-words">
                              <Lock size={11} className="shrink-0 mt-0.5" />
                              <span>ผู้ใช้งาน: {dev.userName}{dev.computerName ? ` (${dev.computerName})` : ''}</span>
                            </div>
                          )}
                          {!dev.userName && dev.computerName && (
                            <div className="text-xs font-mono font-black text-amber-700 dark:text-amber-300 flex items-start gap-1 break-all">
                              <Lock size={11} className="shrink-0 mt-0.5" />
                              <span>ชื่อเครื่อง: {dev.computerName}</span>
                            </div>
                          )}
                          <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 break-words">
                            <span>{dev.deviceName}{dev.osName ? ` • ${dev.osName}` : ''}</span>
                          </div>
                          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 break-words">
                            {dev.macAddress ? (
                              <>MAC: <span className="font-mono text-sky-700 dark:text-sky-300 font-bold">{dev.macAddress}</span></>
                            ) : (
                              <>UUID: <span className="font-mono">{dev.deviceId?.slice(0, 8)}</span></>
                            )}
                            {' • '}เข้าล่าสุด: {dev.lastLoginThai || formatThaiDateTime(dev.lastLogin)}
                            {dev.loginCount ? ` (${dev.loginCount} ครั้ง)` : ''}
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
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-xs sm:text-[11px] font-black cursor-pointer shrink-0 disabled:opacity-50 touch-manipulation"
                      >
                        {revokingId === dev.deviceId ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Trash2 size={13} />
                        )}
                        <span>ยกเลิกสิทธิ์</span>
                      </button>
                    </div>
                  );
                })
                )
              ) : activeTab === 'partners' ? (
                <div className="space-y-4">
                  {/* Add New Partner Company Form (Saved to Firebase RTDB) */}
                  <form
                    onSubmit={handleAddPartnerSubmit}
                    className="rounded-2xl border-2 border-purple-200/90 dark:border-purple-500/35 bg-gradient-to-br from-purple-50/85 via-white to-amber-50/55 dark:from-slate-800/90 dark:via-slate-900 dark:to-purple-950/35 p-4 space-y-3.5 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl overflow-hidden border-2 border-amber-300/90 shadow-sm shrink-0">
                          <CompanyEmblem company={previewPartnerCompany} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                            <span>เพิ่มบริษัทคู่ค้ารายใหม่</span>
                            <span className="px-2 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[10px] font-black">
                              {previewPartnerCompany.partnerId}
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 m-0">
                            บันทึกเก็บไว้ใน Firebase แบบเรียลไทม์และแสดงในรายการเลือกบริษัททันที
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="nkp-new-partner-name"
                          className="block text-[11px] font-black text-slate-700 dark:text-slate-200"
                        >
                          ชื่อบริษัทคู่ค้า <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="nkp-new-partner-name"
                          type="text"
                          required
                          disabled={savingPartner}
                          value={partnerNameInput}
                          onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกชื่อบริษัทคู่ค้า')}
                          onInput={(e) => e.target.setCustomValidity('')}
                          onChange={(e) => {
                            e.target.setCustomValidity('');
                            setPartnerNameInput(e.target.value);
                            if (partnerFormError) setPartnerFormError('');
                          }}
                          placeholder="เช่น บริษัท เชียงใหม่ เทค จำกัด หรือ ร้าน..."
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 focus:border-purple-500 text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none transition-colors"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="nkp-new-partner-id"
                          className="block text-[11px] font-black text-slate-700 dark:text-slate-200"
                        >
                          รหัสบริษัท (อัตโนมัติ)
                        </label>
                        <input
                          id="nkp-new-partner-id"
                          type="text"
                          disabled={savingPartner}
                          value={partnerIdInput}
                          onChange={(e) => {
                            setPartnerIdInput(e.target.value.toUpperCase());
                            if (partnerFormError) setPartnerFormError('');
                          }}
                          placeholder={nextSuggestedPartnerId}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 focus:border-purple-500 text-xs sm:text-sm font-mono font-black text-slate-900 dark:text-white outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="nkp-new-partner-short"
                          className="block text-[11px] font-black text-slate-700 dark:text-slate-200"
                        >
                          ชื่อย่อบนโลโก้ <span className="font-semibold text-slate-400">(ไม่บังคับ)</span>
                        </label>
                        <input
                          id="nkp-new-partner-short"
                          type="text"
                          maxLength={16}
                          disabled={savingPartner}
                          value={partnerShortTagInput}
                          onChange={(e) => setPartnerShortTagInput(e.target.value)}
                          placeholder={deriveShortTagFromName(partnerNameInput) || 'สร้างอัตโนมัติจากชื่อ'}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 focus:border-purple-500 text-xs font-bold text-slate-900 dark:text-white outline-none transition-colors"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="nkp-new-partner-sub"
                          className="block text-[11px] font-black text-slate-700 dark:text-slate-200"
                        >
                          คำอธิบายสั้น / หมวดหมู่ <span className="font-semibold text-slate-400">(ไม่บังคับ)</span>
                        </label>
                        <input
                          id="nkp-new-partner-sub"
                          type="text"
                          maxLength={24}
                          disabled={savingPartner}
                          value={partnerSubTagInput}
                          onChange={(e) => setPartnerSubTagInput(e.target.value)}
                          placeholder="เช่น COMPUTER, SERVICE, NETWORK"
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 focus:border-purple-500 text-xs font-bold text-slate-900 dark:text-white outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* Theme Color Picker + Submit */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 mr-1">
                          สีประจำบริษัท:
                        </span>
                        {PARTNER_THEME_PRESETS.map((preset) => {
                          const active = preset.id === partnerThemeId;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              disabled={savingPartner}
                              onClick={() => setPartnerThemeId(preset.id)}
                              title={preset.label}
                              style={{ background: preset.gradient }}
                              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform touch-manipulation ${
                                active
                                  ? 'border-amber-400 scale-115 ring-2 ring-purple-500/40 shadow-sm'
                                  : 'border-white dark:border-slate-700 opacity-85 hover:opacity-100 hover:scale-105'
                              }`}
                              aria-label={`เลือกสี${preset.label}`}
                            >
                              {active && <Check size={12} strokeWidth={3.5} className="text-white" />}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="submit"
                        disabled={savingPartner}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 hover:brightness-110 active:scale-[0.98] text-amber-200 border border-purple-500/40 text-xs font-black shadow-md cursor-pointer transition-all disabled:opacity-50 touch-manipulation shrink-0"
                      >
                        {savingPartner ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>กำลังบันทึกลง Firebase...</span>
                          </>
                        ) : (
                          <>
                            <Plus size={15} strokeWidth={3} />
                            <span>บันทึกเพิ่มบริษัทคู่ค้า</span>
                          </>
                        )}
                      </button>
                    </div>

                    {partnerFormError && (
                      <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-extrabold">
                        {partnerFormError}
                      </div>
                    )}
                  </form>

                  {/* Partner Companies Directory */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                        รายชื่อบริษัทคู่ค้าทั้งหมด ({partnerCompanies.length} บริษัท)
                      </span>
                      <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">
                        เพิ่มใน Firebase แล้ว {customPartnerCount} รายการ
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {sortedPartnerList.map((comp) => (
                        <div
                          key={comp.id}
                          className={`rounded-2xl p-3 border flex items-center justify-between gap-3 ${
                            comp.isCustom
                              ? 'bg-purple-50/75 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/35'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              style={{ background: comp.gradient }}
                              className="w-11 h-11 rounded-xl overflow-hidden border border-white/90 shadow-xs shrink-0 flex items-center justify-center"
                            >
                              <CompanyEmblem company={comp} size="sm" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[10px] font-black">
                                  {comp.partnerId}
                                </span>
                                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white break-words">
                                  {comp.name}
                                </span>
                                {comp.isCustom ? (
                                  <span className="px-2 py-0.5 rounded-full bg-purple-700 text-white text-[9.5px] font-black">
                                    Firebase
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9.5px] font-bold">
                                    ค่าเริ่มต้น
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                                {comp.shortTag} • {comp.subTag}
                                {comp.isCustom && comp.createdAt
                                  ? ` • เพิ่มเมื่อ ${formatThaiDateTime(comp.createdAt)}`
                                  : ''}
                              </div>
                            </div>
                          </div>

                          {comp.isCustom && (
                            <button
                              type="button"
                              disabled={isClearing}
                              onClick={() =>
                                setConfirmClear({
                                  target: 'partner',
                                  company: comp,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-[11px] font-black cursor-pointer shrink-0 disabled:opacity-50 touch-manipulation"
                            >
                              <Trash2 size={13} />
                              <span>ลบ</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : accessLogs.length === 0 ? (
                <div className="py-12 text-center text-sm font-bold text-slate-400">
                  ยังไม่มีประวัติวันเวลาการเข้าใช้งาน
                </div>
              ) : (
                accessLogs.map((log) => {
                  const isMobile = /iphone|ipad|android/i.test(`${log.osName || ''} ${log.deviceName || ''}`);
                  const isConfirm = log.eventType === 'device_confirmed';
                  const isSelected = activeSelectedLogSet.has(log.id);
                  return (
                    <div
                      key={log.id}
                      onClick={() => {
                        if (canClearMessages) toggleLogSelection(log.id);
                      }}
                      className={`rounded-2xl p-3.5 border transition-all flex items-start gap-3 ${
                        canClearMessages ? 'cursor-pointer ' : ''
                      }${
                        canClearMessages && isSelected
                          ? 'bg-rose-50/85 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/50 ring-2 ring-rose-400/50 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {canClearMessages && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isSelected}
                          aria-label={`เลือกประวัติเข้าใช้งาน ${log.partnerName || log.partnerId || ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLogSelection(log.id);
                          }}
                          className={`mt-2 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-rose-400'
                          }`}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </button>
                      )}
                      <div className="w-10 h-10 rounded-xl bg-sky-700 text-white flex items-center justify-center shrink-0">
                        {isMobile ? <Smartphone size={18} /> : <Laptop size={18} />}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-[#0b2545] text-amber-300 font-mono text-[10.5px] font-black">
                            {log.partnerId || 'NKP'}
                          </span>
                          <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                            {log.partnerName || log.accountEmail}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                            isConfirm
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          }`}>
                            {isConfirm ? 'ยืนยันอุปกรณ์' : 'Auto-Login'}
                          </span>
                        </div>
                        {log.userName && (
                          <div className="text-xs font-black text-amber-700 dark:text-amber-300 break-words">
                            ผู้ใช้งาน: {log.userName}{log.computerName ? ` (${log.computerName})` : ''}
                          </div>
                        )}
                        {!log.userName && log.computerName && (
                          <div className="text-xs font-mono font-black text-amber-700 dark:text-amber-300 break-all">
                            ชื่อเครื่อง: {log.computerName}
                          </div>
                        )}
                        <div className="text-xs font-extrabold text-sky-700 dark:text-sky-300 flex items-center gap-1.5 flex-wrap">
                          <Clock size={12} className="shrink-0" />
                          <span>{log.accessThai || formatThaiDateTime(log.accessIso)}</span>
                          {log.accessAt && (
                            <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                              ({log.accessAt})
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                          {log.deviceName}{log.osName ? ` • ${log.osName}` : ''} •{' '}
                          {log.macAddress ? (
                            <>MAC: <span className="font-mono text-sky-700 dark:text-sky-300 font-bold">{log.macAddress}</span></>
                          ) : (
                            <>UUID: <span className="font-mono">{log.deviceId?.slice(0, 8)}</span></>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Admin Confirmation Dialog for Clearing Messages */}
          {confirmClear && (
            <div
              className="fixed inset-0 z-[2380] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4 font-['Prompt']"
              onClick={(e) => {
                e.stopPropagation();
                if (!isClearing) setConfirmClear(null);
              }}
            >
              <div
                className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full shadow-2xl border-2 border-rose-300 dark:border-rose-500/45 overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 bg-gradient-to-r from-rose-600 to-rose-700 text-white flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <AlertTriangle size={20} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm sm:text-base font-black m-0">
                      {confirmClear.target === 'alerts'
                        ? confirmClear.mode === 'all'
                          ? 'ยืนยันเคลียร์ข้อความแจ้งเตือนทั้งหมด'
                          : 'ยืนยันเคลียร์ข้อความแจ้งเตือนที่เลือก'
                        : confirmClear.target === 'partner'
                          ? 'ยืนยันลบบริษัทคู่ค้าออกจาก Firebase'
                          : confirmClear.mode === 'all'
                            ? 'ยืนยันเคลียร์ประวัติเข้าใช้งานทั้งหมด'
                            : 'ยืนยันเคลียร์ประวัติเข้าใช้งานที่เลือก'}
                    </h4>
                    <p className="text-[11px] text-rose-100 m-0">
                      สิทธิ์ผู้ดูแลระบบ • การลบไม่สามารถกู้คืนได้
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 m-0 leading-relaxed">
                    {confirmClear.target === 'alerts' ? (
                      confirmClear.mode === 'all' ? (
                        <>
                          ต้องการลบข้อความแจ้งเตือน<span className="font-black text-rose-600 dark:text-rose-400">ทั้งหมดในฐานข้อมูล</span>ใช่หรือไม่?
                        </>
                      ) : (
                        <>
                          ต้องการลบข้อความแจ้งเตือนที่เลือกจำนวน{' '}
                          <span className="font-black text-rose-600 dark:text-rose-400">
                            {confirmClear.ids?.length || 0} รายการ
                          </span>{' '}
                          ออกจากระบบใช่หรือไม่?
                        </>
                      )
                    ) : confirmClear.target === 'partner' ? (
                      <>
                        ต้องการลบบริษัทคู่ค้า{' '}
                        <span className="font-black text-rose-600 dark:text-rose-400">
                          {confirmClear.company?.name} ({confirmClear.company?.partnerId})
                        </span>{' '}
                        ออกจากฐานข้อมูล Firebase ใช่หรือไม่?
                      </>
                    ) : confirmClear.mode === 'all' ? (
                      <>
                        ต้องการลบประวัติเข้าใช้งาน<span className="font-black text-rose-600 dark:text-rose-400">ทั้งหมดในฐานข้อมูล</span>ใช่หรือไม่?
                      </>
                    ) : (
                      <>
                        ต้องการลบประวัติเข้าใช้งานที่เลือกจำนวน{' '}
                        <span className="font-black text-rose-600 dark:text-rose-400">
                          {confirmClear.ids?.length || 0} รายการ
                        </span>{' '}
                        ออกจากระบบใช่หรือไม่?
                      </>
                    )}
                  </p>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isClearing}
                      onClick={() => setConfirmClear(null)}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={isClearing}
                      onClick={handleConfirmClear}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white border border-rose-600 text-xs font-black cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {isClearing ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{confirmClear.target === 'partner' ? 'กำลังลบ...' : 'กำลังเคลียร์...'}</span>
                        </>
                      ) : (
                        <>
                          <Trash2 size={14} />
                          <span>{confirmClear.target === 'partner' ? 'ยืนยันลบบริษัทคู่ค้า' : 'ยืนยันเคลียร์ข้อความ'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
    </>
  );

  const liveToastOverlay =
    enableToast && liveToast && typeof document !== 'undefined'
      ? createPortal(
          <div
            onClick={() => {
              markDeviceNotificationRead(liveToast.id);
              setLiveToast(null);
              setActiveTab('alerts');
              if (!standalone) setOpen(true);
            }}
            className="fixed top-20 right-4 z-[2400] w-[min(360px,calc(100vw-24px))] rounded-2xl p-[1.5px] bg-gradient-to-r from-amber-300 via-emerald-400 to-sky-400 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.65)] cursor-pointer font-['Prompt'] animate-in slide-in-from-right duration-300"
          >
            <div className="rounded-[14px] bg-gradient-to-r from-[#091e3a] via-[#123868] to-[#0b3d2e] p-3.5 text-white flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white p-1 border-2 border-amber-300 shrink-0 flex items-center justify-center">
                <img src="/โลโก้ ร.พ.png" alt="ร.พ.นครพิงค์" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                    <Bell size={12} />
                    อุปกรณ์ใหม่ยืนยันเข้าใช้งาน!
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLiveToast(null);
                    }}
                    className="text-slate-300 hover:text-white border-0 bg-transparent p-0 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="text-xs font-black text-white truncate">
                  <span className="font-mono text-amber-200 mr-1.5">{liveToast.partnerId}</span>
                  {liveToast.partnerName}
                </div>
                <div className="text-[11px] font-bold text-emerald-300 truncate">
                  {liveToast.userName ? `ผู้ใช้งาน: ${liveToast.userName} • ` : ''}{liveToast.deviceName}{liveToast.osName ? ` (${liveToast.osName})` : ''}
                </div>
                <div className="text-[10px] text-slate-300">
                  บันทึกเข้าฐานข้อมูล ร.พ. แล้ว • {formatThaiDateTime(liveToast.createdAt)}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (standalone) {
    return (
      <div className="min-h-[100dvh] w-full bg-gradient-to-br from-[#071426] via-[#0d2240] to-[#08241d] flex items-center justify-center p-2.5 sm:p-5 font-['Prompt']">
        {panelCard}
        {liveToastOverlay}
      </div>
    );
  }

  return (
    <>
      {/* Bell Trigger Button in Admin Header */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="แจ้งเตือนการยืนยันอุปกรณ์และฐานข้อมูลอุปกรณ์ ร.พ."
        className="relative inline-flex items-center justify-center p-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-amber-700 dark:text-amber-300 border border-amber-400/45 shadow-sm transition-transform duration-100 cursor-pointer shrink-0 touch-manipulation select-none"
      >
        <Bell size={18} className={unreadCount > 0 ? 'animate-bounce' : ''} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-md">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Real-Time Floating Toast Alert (Mounted once via enableToast) */}
      {liveToastOverlay}

      {/* Hospital Device Alerts & Central Database Registry Modal */}
      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[2360] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5 font-['Prompt']"
          onClick={handleCloseModal}
        >
          {panelCard}
        </div>,
        document.body
      )}
    </>
  );
}
