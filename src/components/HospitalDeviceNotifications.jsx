import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  CheckCheck,
  Clock,
  Database,
  Laptop,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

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
export default function HospitalDeviceNotifications({ enableToast = false }) {
  const {
    currentUser,
    isAdmin_2,
    deviceInfo,
    subscribeDeviceNotifications,
    subscribeHospitalDevices,
    subscribeDeviceAccessLogs,
    markDeviceNotificationRead,
    markAllDeviceNotificationsRead,
    revokeTrustedDevice,
  } = useAuth();

  const [notifications, setNotifications] = useState([]);
  const [hospitalDevices, setHospitalDevices] = useState([]);
  const [accessLogs, setAccessLogs] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('alerts');
  const [liveToast, setLiveToast] = useState(null);
  const [revokingId, setRevokingId] = useState(null);
  const initialLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef(new Set());
  const toastTimerRef = useRef(null);

  useEffect(() => {
    if (!currentUser || !isAdmin_2) return undefined;

    const unsubNotifs = subscribeDeviceNotifications((items) => {
      setNotifications(items);

      if (!initialLoadedRef.current) {
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        initialLoadedRef.current = true;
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
    };
  }, [currentUser, isAdmin_2, enableToast, subscribeDeviceNotifications, subscribeHospitalDevices, subscribeDeviceAccessLogs]);

  const unreadIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications]
  );
  const unreadCount = unreadIds.length;

  if (!currentUser || !isAdmin_2) return null;

  return (
    <>
      {/* Bell Trigger Button in Admin Header */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="แจ้งเตือนการยืนยันอุปกรณ์และฐานข้อมูลอุปกรณ์ ร.พ."
        className="relative inline-flex items-center justify-center p-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-400/45 shadow-sm transition-all cursor-pointer shrink-0"
      >
        <Bell size={18} className={unreadCount > 0 ? 'animate-bounce' : ''} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-md">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Real-Time Floating Toast Alert (Mounted once via enableToast) */}
      {enableToast && liveToast && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => {
            markDeviceNotificationRead(liveToast.id);
            setLiveToast(null);
            setActiveTab('alerts');
            setOpen(true);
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
      )}

      {/* Hospital Device Alerts & Central Database Registry Modal */}
      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[2360] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5 font-['Prompt']"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full shadow-2xl border-2 border-amber-300/80 dark:border-slate-700 overflow-hidden max-h-[90dvh] flex flex-col"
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
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabs + Mark All Read */}
            <div className="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('alerts')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    activeTab === 'alerts'
                      ? 'bg-[#0b2545] text-amber-300 border-[#0b2545]'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Bell size={13} />
                  <span>แจ้งเตือน ({notifications.length})</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px]">
                      {unreadCount} ใหม่
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('registry')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    activeTab === 'registry'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Database size={13} />
                  <span>ฐานข้อมูลอุปกรณ์ ({hospitalDevices.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    activeTab === 'logs'
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Clock size={13} />
                  <span>ประวัติเข้าใช้งาน ({accessLogs.length})</span>
                </button>
              </div>

              {activeTab === 'alerts' && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllDeviceNotificationsRead(unreadIds)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-black cursor-pointer"
                >
                  <CheckCheck size={13} />
                  <span>อ่านทั้งหมด</span>
                </button>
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
                    return (
                      <div
                        key={n.id}
                        onClick={() => !n.read && markDeviceNotificationRead(n.id)}
                        className={`rounded-2xl p-3.5 border transition-all cursor-pointer flex items-start gap-3 ${
                          !n.read
                            ? 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                        }`}
                      >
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
                      className={`rounded-2xl p-3.5 border flex items-start justify-between gap-3 ${
                        isCurrent
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0b2545] text-amber-300 flex items-center justify-center shrink-0">
                          {isMobile ? <Smartphone size={18} /> : <Laptop size={18} />}
                        </div>
                        <div className="min-w-0 space-y-1">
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
                            <div className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-1 flex-wrap break-words">
                              <Lock size={11} className="shrink-0" />
                              <span>ผู้ใช้งาน: {dev.userName}{dev.computerName ? ` (${dev.computerName})` : ''}</span>
                            </div>
                          )}
                          {!dev.userName && dev.computerName && (
                            <div className="text-xs font-mono font-black text-amber-700 dark:text-amber-300 flex items-center gap-1 flex-wrap break-all">
                              <Lock size={11} className="shrink-0" />
                              <span>ชื่อเครื่อง: {dev.computerName}</span>
                            </div>
                          )}
                          <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 flex-wrap">
                            <span>{dev.deviceName}{dev.osName ? ` • ${dev.osName}` : ''}</span>
                          </div>
                          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-[11px] font-black cursor-pointer shrink-0 disabled:opacity-50"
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
              ) : accessLogs.length === 0 ? (
                <div className="py-12 text-center text-sm font-bold text-slate-400">
                  ยังไม่มีประวัติวันเวลาการเข้าใช้งาน
                </div>
              ) : (
                accessLogs.map((log) => {
                  const isMobile = /iphone|ipad|android/i.test(`${log.osName || ''} ${log.deviceName || ''}`);
                  const isConfirm = log.eventType === 'device_confirmed';
                  return (
                    <div
                      key={log.id}
                      className="rounded-2xl p-3.5 border bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 flex items-start gap-3"
                    >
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
        </div>,
        document.body
      )}
    </>
  );
}
