import React from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../firebase";
import { ref, onValue } from "firebase/database";
import { 
  Box, 
  ClipboardList, 
  LogOut, 
  Truck, 
  Wrench, 
  LayoutDashboard, 
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  User,
  Package,
  Eye,
  Activity,
  Calendar,
  Clock,
  ArrowLeftRight,
  MessageSquare,
  Monitor,
  PenTool,
  ScanBarcode,
  QrCode
} from "lucide-react";
import emblemSvg from "../assets/emblem.svg";
import catAvatarImg from "../assets/cat-avatar.png";
import ThemeToggle from "./ThemeToggle";
import PartnerCompanyModal from "./PartnerCompanyModal";
import PartnerSwitcherMenu from "./PartnerSwitcherMenu";
import CompanyEmblem from "./CompanyEmblem";
import { TrustedDevicesModal } from "./DeviceVerificationGate";
import HospitalDeviceNotifications from "./HospitalDeviceNotifications";

function useIsDesktopViewport() {
  const [isDesktop, setIsDesktop] = React.useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return isDesktop;
}


export default function Layout({ children }) {
  const { currentUser, isAdmin, isAdmin_2, deviceInfo, partnerCompany, selectPartnerCompany, logout } = useAuth();
  const displayUserName =
    (deviceInfo?.userName || '').trim() ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    '';
  const [showPartnerPicker, setShowPartnerPicker] = React.useState(false);
  const [showTrustedDevices, setShowTrustedDevices] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useIsDesktopViewport();
  const mainScrollRef = React.useRef(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isGridMode, setIsGridMode] = React.useState(false);
  const [gridVisible, setGridVisible] = React.useState(false);

  // Close mobile menu and reset content scroll on route changes or switching to desktop
  React.useEffect(() => {
    setIsMobileMenuOpen(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (isDesktop && isMobileMenuOpen) {
      setIsMobileMenuOpen(false);
    }
  }, [isDesktop, isMobileMenuOpen]);

  React.useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileMenuOpen]);

  // -- สำหรับ Password Lock (Admin Inventory) --
  const [showPasswordModal, setShowPasswordModal] = React.useState(false);
  const [passwordInput, setPasswordInput] = React.useState('');
  const [passwordError, setPasswordError] = React.useState(false);
  const [passwordShake, setPasswordShake] = React.useState(false);
  const [adminPassword, setAdminPassword] = React.useState('101988');

  React.useEffect(() => {
    const passRef = ref(db, 'settings/adminPassword');
    const unsubscribe = onValue(passRef, (snapshot) => {
      if (snapshot.exists()) {
        setAdminPassword(snapshot.val());
      }
    });
    return () => unsubscribe();
  }, []);

  const handleAdminNavClick = (e) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
    setPasswordInput('');
    setPasswordError(false);
    setShowPasswordModal(true);
  };

  const handlePasswordSubmit = () => {
    if (passwordInput === adminPassword) {
      setShowPasswordModal(false);
      setPasswordInput('');
      setPasswordError(false);
      setIsMobileMenuOpen(false);
      navigate('/inventory');
    } else {
      setPasswordError(true);
      setPasswordShake(true);
      setPasswordInput('');
      setTimeout(() => setPasswordShake(false), 600);
    }
  };

  // -- สำหรับ Auto Logout --
  const [showLogoutWarning, setShowLogoutWarning] = React.useState(false);
  const [logoutCountdown, setLogoutCountdown] = React.useState(10);
  const showLogoutWarningRef = React.useRef(false);
  const idleTimeoutRef = React.useRef(null);
  const countdownIntervalRef = React.useRef(null);


  async function handleLogout() {
    const signoutMsg = "กรุณากรอกชื่อ-สกุลเมื่อใช้งานใหม่อีกครั้ง";
    try {
      try {
        sessionStorage.setItem("nkp_signout_notice", signoutMsg);
      } catch {
        // Ignore storage restriction
      }
      await logout();
      navigate("/login", { state: { signoutNotice: signoutMsg } });
    } catch {
      console.error("Failed to log out");
    }
  }

  // --- ตั้งเวลาออกโปรแกรมอัตโนมัติเมื่อไม่มีการใช้งาน (Auto Logout ทุก 1 นาที) ---
  const performAutoLogout = React.useCallback(async () => {
    setShowLogoutWarning(false);
    showLogoutWarningRef.current = false;
    if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Auto logout failed", err);
    }
  }, [logout, navigate]);

  const resetTimer = React.useCallback(() => {
    if (showLogoutWarningRef.current) return;
    if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

    idleTimeoutRef.current = setTimeout(() => {
      setShowLogoutWarning(true);
      showLogoutWarningRef.current = true;
      setLogoutCountdown(10);
      
      let timeLeft = 10;
      countdownIntervalRef.current = setInterval(() => {
        timeLeft -= 1;
        setLogoutCountdown(timeLeft);
        if (timeLeft <= 0) {
          clearInterval(countdownIntervalRef.current);
          performAutoLogout();
        }
      }, 1000);
    }, 50 * 1000); // ไม่เคลื่อนไหว 50 วินาที + นับถอยหลัง 10 วินาที = Sign Out ครบ 1 นาที
  }, [performAutoLogout]);

  const extendSession = React.useCallback(() => {
    setShowLogoutWarning(false);
    showLogoutWarningRef.current = false;
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    resetTimer();
  }, [resetTimer]);

  React.useEffect(() => {
    resetTimer();

    let lastResetAt = Date.now();
    const handleActivity = () => {
      if (showLogoutWarningRef.current) return;
      const now = Date.now();
      if (now - lastResetAt < 2000) return;
      lastResetAt = now;
      resetTimer();
    };

    const passiveEvents = ["mousemove", "scroll", "touchstart"];
    const activeEvents = ["keydown", "click"];
    passiveEvents.forEach((event) => window.addEventListener(event, handleActivity, { passive: true }));
    activeEvents.forEach((event) => window.addEventListener(event, handleActivity));

    return () => {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      passiveEvents.forEach((event) => window.removeEventListener(event, handleActivity));
      activeEvents.forEach((event) => window.removeEventListener(event, handleActivity));
    };
  }, [resetTimer]);
  // -----------------------------------------------------------------

  const navItems = isAdmin_2
    ? [
        { name: "หน้าหลัก", path: "/", icon: LayoutDashboard, imgSrc: "/หน้าหลัก.png" },
        { name: "รับเข้า Stock", path: "/incoming", icon: Package, imgSrc: "/รับเข้าสต๊อก.png" },
        { name: "จำหน่ายสินค้า", path: "/distribution", icon: Truck, imgSrc: "/เตรียมจำหน่าย.png" },
        { name: "คลังพัสดุ (Admin)", path: "/inventory", icon: Box, imgSrc: "/คลังพัสดุ.png", locked: true },
        { name: "อุปกรณ์ไอที", path: "/computer-equipment", icon: Monitor, imgSrc: "/คลังพัสดุ.png" },
        { name: "ทะเบียน ยืม-คืน", path: "/borrow", icon: ArrowLeftRight, imgSrc: "/ทะเบียนยืนคืน.png" },
        { name: "ห้องพูดคุย", path: "/chat", icon: MessageSquare },
        { name: "แจ้งซ่อมบริษัท", path: "/repair/entry", icon: Wrench, imgSrc: "/แจ้งซ่อม.png" },
        { name: "แจ้งซ่อมภายใน", path: "/internal-repair", icon: PenTool, imgSrc: "/แจ้งซ่อม.png" },
        { name: "งานซ่อมทั้งหมด", path: "/repair/dashboard", icon: ClipboardList, imgSrc: "/รายงานสรุปแจ้งซ่อม.png" },
        { name: "ค้นหา Jop", path: "/ฝั่งบริการบริษัทคู่ค้า", icon: ScanBarcode },
        { name: "QR Login (User)", path: "/qr-login", icon: QrCode },
      ]
    : [];

  const renderPartnerDetailsCard = () => {
    if (!partnerCompany) return null;
    return (
      <div className="relative w-full rounded-[1.25rem] p-3.5 bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#1e1b4b] border border-purple-400/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_12px_26px_-6px_rgba(59,7,100,0.55)] flex items-center gap-3.5 overflow-hidden">
        {partnerCompany.partnerId && (
          <span className="absolute top-2 right-2.5 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 text-[#0b2545] font-mono text-[9.5px] font-black tracking-wider leading-none shadow-sm border border-amber-100/80">
            {partnerCompany.partnerId}
          </span>
        )}
        <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-amber-300/85 shadow-[0_8px_18px_rgba(0,0,0,0.45)] shrink-0 flex items-center justify-center bg-black/30">
          <CompanyEmblem company={partnerCompany} size="lg" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="text-[10px] font-bold text-purple-200/85 uppercase tracking-wider leading-none mb-1.5 pr-16">
            รายละเอียดคู่ค้า
          </div>
          <div className="text-[13.5px] font-black text-white leading-snug line-clamp-2 drop-shadow-2xs">
            {partnerCompany.name}
          </div>
          <div className="text-[10px] font-bold text-amber-300/95 truncate mt-1">
            {partnerCompany.shortTag} • {partnerCompany.subTag}
          </div>
        </div>
      </div>
    );
  };

  const renderSidebarContent = (isMobileDrawer = false) => {
    const collapsed = isMobileDrawer ? false : isSidebarCollapsed;
    return (
      <div className={`flex flex-col h-full bg-white dark:bg-[#050505] text-slate-800 dark:text-slate-200 ${isMobileDrawer ? '' : 'transition-all duration-[600ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]'} relative overflow-hidden border-r border-slate-200 dark:border-slate-800 select-none w-full shadow-lg dark:shadow-[30px_0_70px_rgba(0,0,0,0.8)]`}>
      {!isMobileDrawer && (
        <>
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.02] to-transparent -translate-x-full animate-[shine_4s_infinite] pointer-events-none"></div>
          {/* Elite Atmospheric Lighting (Desktop Only - avoids mobile GPU blur stalls) */}
          <div className="absolute top-[-10%] right-[-15%] w-[120%] h-[40%] bg-purple-400/[0.15] dark:bg-white/[0.03] blur-[140px] rounded-full pointer-events-none transition-colors duration-[1000ms]"></div>
          <div className="absolute bottom-[-10%] left-[-15%] w-[100%] h-[30%] bg-fuchsia-400/[0.15] dark:bg-white/[0.02] blur-[120px] rounded-full pointer-events-none transition-colors duration-[1000ms]"></div>
        </>
      )}
      
      {/* Micro-light Edge */}
      <div className="absolute right-0 top-0 w-[1px] h-full bg-gradient-to-b from-transparent via-white/10 to-transparent opacity-[0.25]"></div>

      <div className={`flex flex-col h-full relative z-10 ${isMobileDrawer ? 'py-5 px-4' : `transition-all duration-[600ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] ${collapsed ? 'py-6 px-2' : 'py-6 px-4'}`}`}>
        {/* Toggle Sidebar Button - desktop only */}
        {!isMobileDrawer && (
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="hidden lg:flex absolute top-4 right-3 z-[60] items-center justify-center w-8 h-8 rounded-lg shadow-md hover:scale-110 transition-all duration-300 cursor-pointer border border-rose-200 hover:border-rose-300 hover:shadow-rose-200/60"
            style={{ background: 'linear-gradient(135deg, #fff0f3 60%, #ffe4ea 100%)' }}
            title={collapsed ? 'เปิด Sidebar' : 'ซ่อน Sidebar'}
          >
            {collapsed
              ? <ChevronRight size={16} className="text-rose-500 drop-shadow-sm" strokeWidth={2.5} />
              : <ChevronLeft size={16} className="text-rose-500 drop-shadow-sm" strokeWidth={2.5} />
            }
          </button>
        )}
        {/* Elite Branding Section */}
        {isAdmin_2 ? (
          <div className={`flex items-center ${collapsed ? 'justify-center mb-8' : isMobileDrawer ? 'gap-3.5 mb-5 px-1 pr-10' : 'gap-4 mb-10 px-1'} group ${isMobileDrawer ? '' : 'transition-all duration-[600ms]'}`}>
            <div className="relative shrink-0">
              {/* Pulsing Core Glow */}
              <div className="relative bg-white p-[-1px] rounded-full shadow-sm border border-purple-200/50 scale-100 group-hover:scale-105 flex items-center justify-center">
                <img src="/โลโก้ ร.พ ข้างขวา.png" alt="Hospital Logo" decoding="async" className="relative z-10 w-11 h-11 object-contain rounded-full drop-shadow-sm" style={{ filter: 'brightness(1.1)' }} />
              </div>
            </div>
            <div className={`overflow-hidden whitespace-nowrap flex flex-col justify-center ${collapsed ? 'w-0 opacity-0' : 'w-[200px] opacity-100'}`}>
              <div className="flex flex-col">
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-[16px] font-bold text-slate-700 dark:text-slate-200 font-['Prompt'] leading-tight tracking-wide drop-shadow-sm">ระบบ</span>
                  <img 
                    src="/it nkp-transparent.png" 
                    alt="IT NKP" 
                    decoding="async"
                    className="h-[28px] object-contain opacity-90 block" 
                    style={{ clipPath: 'inset(2px)' }}
                  />
                </div>
                <h1 className="text-[26px] font-[900] tracking-[-0.04em] leading-none text-slate-900 dark:text-white font-['Prompt'] -mt-1 mb-1.5">
                  จัดการ
                </h1>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-blue-400 dark:text-blue-400 tracking-[0.25em] uppercase">STOCK-แจ้งซ่อมบริษัท</span>
                  <div className="h-[1px] flex-1 bg-gradient-to-r from-blue-400/30 to-transparent"></div>
                </div>
              </div>
              <p className="text-[11px] text-purple-600/90 dark:text-purple-400/80 font-black tracking-widest uppercase leading-none mt-3 group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors duration-200 drop-shadow-sm">ห้องซ่อมบำรุงคอมพิวเตอร์</p>
            </div>
          </div>
        ) : (
          <div className={`flex-1 flex flex-col items-center justify-center text-center ${collapsed ? 'mt-12 mb-6' : 'py-4 px-2'}`}>
            <div className="relative group/crest">
              <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-emerald-500/25 via-amber-400/25 to-blue-600/25 blur-xl opacity-85 group-hover/crest:opacity-100 transition-opacity" />
              <div className={`relative bg-white rounded-full overflow-hidden shadow-[0_14px_35px_-6px_rgba(11,37,69,0.28)] border-[3px] border-amber-400/80 flex items-center justify-center transition-all duration-300 ${collapsed ? 'w-12 h-12 p-0' : 'w-36 h-36 p-0'}`}>
                <img
                  src="/โลโก้ ร.พ ข้างขวา.png"
                  alt="Ministry of Public Health Logo"
                  decoding="async"
                  className="w-full h-full object-cover rounded-full scale-[1.06]"
                />
              </div>
            </div>

            {!collapsed && (
              <div className="mt-5 w-full flex flex-col items-center">
                <span className="text-[14px] font-extrabold text-emerald-700 dark:text-emerald-400 tracking-[0.2em] uppercase">
                  กระทรวงสาธารณสุข
                </span>
                <div className="mt-3.5 inline-flex items-center gap-2.5 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-[#0b2545] via-[#133b6b] to-[#0b2545] text-amber-300 border border-amber-400/65 shadow-lg shadow-slate-900/20">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                  <span className="text-[15.5px] font-black tracking-wide">โรงพยาบาลนครพิงค์</span>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
                </div>
                <div className="mt-5 h-[2px] w-40 bg-gradient-to-r from-transparent via-amber-400/75 to-transparent" />
              </div>
            )}
          </div>
        )}

        {/* View Toggle Button - Grid / List (Admin Only) */}
        {!collapsed && isAdmin_2 && (
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-[10px] font-black text-purple-400 dark:text-purple-500 uppercase tracking-[0.25em]">
              เมนูหลัก
            </span>
            <button
              type="button"
              onClick={() => {
                if (!isGridMode) {
                  setIsGridMode(true);
                  setTimeout(() => setGridVisible(true), 30);
                } else {
                  setGridVisible(false);
                  setTimeout(() => setIsGridMode(false), 220);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest uppercase transition-colors duration-200 border cursor-pointer touch-manipulation"
              style={isGridMode
                ? { background: 'linear-gradient(135deg,#a855f7,#7c3aed)', color: 'white', borderColor: 'transparent', boxShadow: '0 4px 14px rgba(168,85,247,0.4)' }
                : { background: 'rgba(168,85,247,0.08)', color: '#9333ea', borderColor: 'rgba(168,85,247,0.2)' }
              }
              title={isGridMode ? 'สลับเป็น List' : 'สลับเป็น Grid'}
            >
              {isGridMode ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
              )}
              {isGridMode ? 'List' : 'Grid'}
            </button>
          </div>
        )}

        {/* Elite Glass Navigation */}
        {navItems.length > 0 && (
        <nav
          className={`flex-1 min-h-0 overflow-y-auto sidebar-scrollbar py-2 pr-1 mr-[-4px] ${isGridMode && !collapsed ? '' : 'space-y-2'}`}
          style={{ WebkitOverflowScrolling: 'touch', overscrollBehaviorY: 'contain' }}
        >
          {/* GRID MODE */}
          {isGridMode && !collapsed ? (
            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: 'repeat(2, 1fr)',
                opacity: gridVisible ? 1 : 0,
                transform: gridVisible ? 'translateY(0)' : 'translateY(12px)',
                transition: 'opacity 220ms ease-out, transform 220ms ease-out',
              }}
            >
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                const cardColors = [
                  { bg: 'linear-gradient(135deg,#fdf2f8,#fce7f3)', glow: 'rgba(236,72,153,0.18)', icon: 'linear-gradient(135deg,#f472b6,#ec4899)', border: 'rgba(244,114,182,0.25)', text: '#be185d', shine: '#fdf2f8' },
                  { bg: 'linear-gradient(135deg,#f5f3ff,#ede9fe)', glow: 'rgba(139,92,246,0.18)', icon: 'linear-gradient(135deg,#a78bfa,#8b5cf6)', border: 'rgba(167,139,250,0.25)', text: '#6d28d9', shine: '#f5f3ff' },
                  { bg: 'linear-gradient(135deg,#eff6ff,#dbeafe)', glow: 'rgba(59,130,246,0.18)', icon: 'linear-gradient(135deg,#60a5fa,#3b82f6)', border: 'rgba(96,165,250,0.25)', text: '#1d4ed8', shine: '#eff6ff' },
                  { bg: 'linear-gradient(135deg,#f0fdf4,#dcfce7)', glow: 'rgba(34,197,94,0.18)', icon: 'linear-gradient(135deg,#4ade80,#22c55e)', border: 'rgba(74,222,128,0.25)', text: '#15803d', shine: '#f0fdf4' },
                  { bg: 'linear-gradient(135deg,#fff7ed,#ffedd5)', glow: 'rgba(249,115,22,0.18)', icon: 'linear-gradient(135deg,#fb923c,#f97316)', border: 'rgba(251,146,60,0.25)', text: '#c2410c', shine: '#fff7ed' },
                  { bg: 'linear-gradient(135deg,#fefce8,#fef9c3)', glow: 'rgba(234,179,8,0.18)', icon: 'linear-gradient(135deg,#facc15,#eab308)', border: 'rgba(250,204,21,0.25)', text: '#a16207', shine: '#fefce8' },
                  { bg: 'linear-gradient(135deg,#f0f9ff,#e0f2fe)', glow: 'rgba(14,165,233,0.18)', icon: 'linear-gradient(135deg,#38bdf8,#0ea5e9)', border: 'rgba(56,189,248,0.25)', text: '#0369a1', shine: '#f0f9ff' },
                  { bg: 'linear-gradient(135deg,#fdf4ff,#fae8ff)', glow: 'rgba(217,70,239,0.18)', icon: 'linear-gradient(135deg,#e879f9,#d946ef)', border: 'rgba(232,121,249,0.25)', text: '#a21caf', shine: '#fdf4ff' },
                ];
                const c = cardColors[idx % cardColors.length];
                const cardContent = (
                  <div
                    className="relative flex flex-col items-center justify-center gap-2 p-3 rounded-2xl cursor-pointer select-none group/card overflow-hidden active:scale-95 transition-transform duration-150"
                    style={{
                      background: isActive ? c.icon : c.bg,
                      border: `1.5px solid ${isActive ? 'rgba(255,255,255,0.4)' : c.border}`,
                      boxShadow: isActive
                        ? `0 8px 24px ${c.glow}, 0 2px 8px rgba(0,0,0,0.10), inset 0 1px 1px rgba(255,255,255,0.35)`
                        : `0 4px 14px ${c.glow}, 0 1px 4px rgba(0,0,0,0.06), inset 0 1px 1px rgba(255,255,255,0.7)`,
                      minHeight: '88px',
                    }}
                  >
                    {/* Lock badge */}
                    {item.locked && (
                      <span className="absolute top-1.5 right-1.5 text-[11px] z-10">🔒</span>
                    )}
                    {/* Icon */}
                    <div
                      className="relative flex items-center justify-center rounded-xl shadow-sm"
                      style={{
                        width: '42px', height: '42px',
                        background: isActive ? 'rgba(255,255,255,0.28)' : c.icon,
                        boxShadow: `0 4px 12px ${c.glow}`,
                      }}
                    >
                      {item.imgSrc ? (
                        <img src={item.imgSrc} alt={item.name} decoding="async" className="w-6 h-6 object-contain drop-shadow" />
                      ) : (
                        <Icon size={20} className="text-white drop-shadow" strokeWidth={2.2} />
                      )}
                    </div>
                    {/* Label */}
                    <span
                      className="text-center leading-tight font-['Prompt'] font-black"
                      style={{
                        fontSize: '10.5px',
                        color: isActive ? 'rgba(255,255,255,0.95)' : c.text,
                        letterSpacing: '0.01em',
                        textShadow: isActive ? '0 1px 4px rgba(0,0,0,0.18)' : 'none',
                        lineHeight: 1.25,
                        maxWidth: '80px',
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.name}
                    </span>
                    {/* Active underline dot */}
                    {isActive && (
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                        <div className="w-1 h-1 rounded-full bg-white/80"></div>
                        <div className="w-1.5 h-1 rounded-full bg-white"></div>
                        <div className="w-1 h-1 rounded-full bg-white/80"></div>
                      </div>
                    )}
                  </div>
                );
                if (item.locked) {
                  return (
                    <a
                      key={item.path}
                      href="#"
                      onClick={handleAdminNavClick}
                      className="no-underline block touch-manipulation"
                      style={{ textDecoration: 'none' }}
                    >
                      {cardContent}
                    </a>
                  );
                }
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block touch-manipulation"
                    style={{ textDecoration: 'none' }}
                  >
                    {cardContent}
                  </Link>
                );
              })}
            </div>
          ) : (
            /* LIST MODE */
            navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              const linkContent = (
                <>
                  {/* Icon Wrapper Circle */}
                  <div className={`relative shrink-0 flex items-center justify-center w-11 h-11 rounded-full ${isMobileDrawer ? 'transition-colors duration-150' : 'transition-all duration-[400ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]'} border overflow-hidden ${
                    isActive 
                      ? "bg-purple-100 dark:bg-purple-900/40 border-purple-300 dark:border-purple-500/50 shadow-[0_4px_15px_rgba(168,85,247,0.3)] scale-105" 
                      : "bg-white/50 dark:bg-slate-800/50 border-purple-200/50 dark:border-slate-600/50 group-hover:bg-white/80 dark:group-hover:bg-slate-700/60 group-hover:border-purple-300 dark:group-hover:border-purple-500/50 group-hover:scale-105"
                  }`}>
                    {isActive && !isMobileDrawer && (
                      <div className="absolute inset-0 bg-blue-500 opacity-20 blur-[8px] animate-pulse"></div>
                    )}
                    <div className={`relative z-10 ${isActive ? "text-blue-400 drop-shadow-[0_0_8px_rgba(96,165,250,0.6)]" : "text-slate-500 group-hover:text-blue-300"}`}>
                      {item.imgSrc ? (
                        <img src={item.imgSrc} alt={item.name} decoding="async" className="w-7 h-7 object-contain drop-shadow" />
                      ) : (
                        <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                      )}
                    </div>
                  </div>

                  <div className={`flex flex-col flex-1 min-w-0 overflow-hidden ${collapsed ? 'w-0 opacity-0' : 'w-full opacity-100'}`}>
                    <span className={`font-bold text-[15px] tracking-tight overflow-hidden whitespace-nowrap font-['Prompt'] ${isActive ? 'text-purple-700 dark:text-purple-300 translate-x-1' : 'text-slate-700 dark:text-slate-300 group-hover:translate-x-1'} transition-transform duration-150`}>
                      {item.name}
                    </span>
                    {isActive && !collapsed && (
                      <div className="h-[2px] w-6 bg-purple-500 rounded-full mt-0.5"></div>
                    )}
                  </div>
                  {item.locked && (
                    <span className={`text-amber-500 shrink-0 ${collapsed ? 'absolute -top-1 -right-1 text-[12px] bg-white rounded-full w-5 h-5 flex items-center justify-center border border-purple-200 z-20' : 'text-[16px]'}`}>🔒</span>
                  )}
                </>
              );
              const navLinkClass = `flex items-center ${collapsed ? 'justify-center p-2 mb-2' : 'gap-4 px-4 py-[0.8rem]'} rounded-[1.25rem] transition-colors duration-150 group relative no-underline touch-manipulation active:scale-[0.98] ${
                isActive 
                  ? "text-purple-600 dark:text-purple-300 bg-purple-500/10 dark:bg-purple-500/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]" 
                  : "text-slate-600 dark:text-slate-400 hover:text-purple-900 dark:hover:text-purple-200 hover:bg-purple-500/5 dark:hover:bg-purple-500/10"
              }`;
              if (item.locked) {
                return (
                  <a
                    key={item.path}
                    href="#"
                    onClick={handleAdminNavClick}
                    className={navLinkClass}
                  >
                    {linkContent}
                  </a>
                );
              }
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={navLinkClass}
                >
                  {linkContent}
                </Link>
              );
            })
          )}
        </nav>
        )}

        {/* Partner Details Card (Dark Purple) + Switcher in Sidebar (above Sign Out) */}
        {!isAdmin_2 && currentUser && partnerCompany && (
          <div className={`mt-auto pt-3 pb-4 ${collapsed ? 'flex flex-col items-center gap-2.5' : 'px-1 w-full space-y-3'}`}>
            {!collapsed && renderPartnerDetailsCard()}
          </div>
        )}

        {/* Elite Footer Section */}
        <div className={`${!isAdmin_2 && currentUser && partnerCompany ? '' : 'mt-auto '}pt-4 border-t border-purple-200/50 dark:border-slate-700/50 space-y-4`}>
          {currentUser && (
            <div className={`flex flex-col ${collapsed ? 'space-y-4 items-center' : 'space-y-4'}`}>
              {isAdmin_2 && (
                <div className={`flex items-center ${collapsed ? 'justify-center px-0' : 'gap-4 px-2'} group/avatar`}>
                  <div className="relative shrink-0">
                    {/* Luxury Avatar Ring */}
                    {!isMobileDrawer && (
                      <div className="absolute -inset-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full blur-[8px] opacity-25 group-hover/avatar:opacity-60"></div>
                    )}
                    <div className="relative rounded-full bg-[#0a0f1d] flex items-center justify-center border border-white/10 shadow-md overflow-hidden w-11 h-11">
                      <div className="absolute inset-0 bg-black"></div>
                      {/* Sidebar (ล่างซ้าย) */}  
                      <img src={catAvatarImg} alt="Profile" decoding="async" className="w-full h-full object-cover relative z-10" />
                    </div>
                  </div>
                  <div className={`flex-1 min-w-0 overflow-hidden whitespace-nowrap ${collapsed ? 'w-0 opacity-0' : 'w-full opacity-100'}`}>
                    <p className="text-[12px] font-black text-indigo-800 dark:text-indigo-400 uppercase tracking-[0.2em] leading-none mb-1.5 whitespace-nowrap">ยินดีต้อนรับ</p>
                    <p
                      title={displayUserName}
                      className="text-[14px] font-bold text-emerald-600 dark:text-emerald-400 truncate tracking-tight"
                    >
                      {displayUserName}
                    </p>
                  </div>
                </div>
              )}
              
              <div className="px-1 w-full">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className={`w-full flex items-center justify-center ${collapsed ? 'p-3 gap-0' : 'gap-3.5 py-3.5 px-4'} rounded-[1.2rem] bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 hover:text-rose-700 active:scale-[0.98] transition-colors duration-150 font-black text-[13px] border border-rose-200 dark:border-rose-500/20 hover:border-rose-300 cursor-pointer touch-manipulation group/logout`}
                >
                  <LogOut size={18} className="shrink-0" />
                  <span className={`font-['Prompt'] tracking-widest overflow-hidden whitespace-nowrap ${collapsed ? 'w-0 opacity-0' : 'w-[110px] opacity-100'}`}>SIGN OUT</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
    );
  };

  const mobileDrawerPortal =
    !isDesktop && typeof document !== "undefined"
      ? createPortal(
          isAdmin_2 ? (
            <div
              id="mobile-nav-drawer"
              aria-hidden={!isMobileMenuOpen}
              className={`fixed inset-0 z-[1500] flex font-['Prompt'] transition-[visibility] duration-200 ${
                isMobileMenuOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"
              }`}
            >
              {/* Lightweight GPU Backdrop (no heavy backdrop-blur stall on mobile) */}
              <div
                onClick={() => setIsMobileMenuOpen(false)}
                className={`fixed inset-0 bg-slate-950/60 dark:bg-black/75 transition-opacity duration-200 ease-out touch-manipulation ${
                  isMobileMenuOpen ? "opacity-100" : "opacity-0"
                }`}
              />
              {/* Pre-mounted GPU-composited Slide Drawer */}
              <div
                className="relative z-10 w-[290px] max-w-[84vw] h-full shadow-[20px_0_50px_rgba(0,0,0,0.45)] will-change-transform transition-transform duration-200 ease-out"
                style={{
                  transform: isMobileMenuOpen ? "translate3d(0, 0, 0)" : "translate3d(-105%, 0, 0)",
                }}
              >
                {renderSidebarContent(true)}
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="absolute top-3.5 right-3 z-[70] min-w-[40px] min-h-[40px] inline-flex items-center justify-center bg-slate-900/90 dark:bg-slate-800 rounded-xl text-white border border-white/15 shadow-md active:scale-95 transition-transform duration-100 cursor-pointer touch-manipulation select-none"
                  style={{ WebkitTapHighlightColor: "transparent" }}
                  aria-label="ปิดเมนู"
                >
                  <X size={19} />
                </button>
              </div>
            </div>
          ) : (
            <div
              id="mobile-nav-drawer"
              aria-hidden={!isMobileMenuOpen}
              className={`fixed inset-0 z-[1500] font-['Prompt'] transition-[visibility] duration-150 ${
                isMobileMenuOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"
              }`}
            >
              <div
                className={`fixed inset-0 bg-slate-950/45 dark:bg-black/65 transition-opacity duration-150 ease-out touch-manipulation ${
                  isMobileMenuOpen ? "opacity-100" : "opacity-0"
                }`}
                onClick={() => setIsMobileMenuOpen(false)}
              />
              <div
                className={`fixed top-[76px] sm:top-[82px] right-2.5 sm:right-6 z-[1510] w-[min(320px,calc(100vw-20px))] rounded-3xl bg-white dark:bg-slate-900 border border-purple-200/80 dark:border-slate-700/80 shadow-[0_24px_55px_-12px_rgba(15,23,42,0.45)] p-4 space-y-4 will-change-transform transition-all duration-150 ease-out ${
                  isMobileMenuOpen ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-2"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                {currentUser && partnerCompany && renderPartnerDetailsCard()}
                {currentUser && (
                  <div className={partnerCompany ? "pt-4 border-t border-purple-200/60 dark:border-slate-700/60" : ""}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        handleLogout();
                      }}
                      className="w-full flex items-center justify-center gap-3.5 py-3.5 px-4 rounded-[1.2rem] bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 hover:text-rose-700 active:scale-[0.98] transition-colors duration-150 font-black text-[13px] border border-rose-200 dark:border-rose-500/20 hover:border-rose-300 cursor-pointer touch-manipulation group/logout"
                    >
                      <LogOut size={18} className="shrink-0" />
                      <span className="font-['Prompt'] tracking-widest">SIGN OUT</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ),
          document.body
        )
      : null;

  return (
    <div className="h-screen h-[100dvh] bg-[#fcfcfd] dark:bg-[#060a12] flex overflow-hidden font-['Prompt'] transition-colors duration-500">
      {isDesktop && (
        <aside className={`h-full shrink-0 ${isSidebarCollapsed ? 'w-[80px]' : 'w-[320px]'} transition-all duration-[600ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] relative z-50`}>
          {renderSidebarContent(false)}
        </aside>
      )}

      {/* Pre-mounted Portal Mobile Drawer / Partner Quick Menu */}
      {mobileDrawerPortal}

      {/* Main Column: Fixed Header OUTSIDE Scrollable Main so mobile taps NEVER miss or lag */}
      <div className={`flex-1 flex flex-col min-w-0 h-full overflow-hidden transition-colors duration-500 relative ${
        isAdmin_2
          ? 'bg-slate-50 dark:bg-[#0a0f1d]'
          : 'bg-gradient-to-br from-[#e7eff9] via-[#f4f7fb] to-[#e4f1ec] dark:from-[#060b16] dark:via-[#0b162a] dark:to-[#071816]'
      }`}>
        
        {/* Desktop Quick Header (Mounted on desktop only) */}
        {isDesktop && (isAdmin_2 ? (
        <div className="flex shrink-0 h-20 items-center justify-between pl-8 pr-6 relative z-40 bg-slate-200/90 dark:bg-slate-950/85 backdrop-blur-md border-b border-slate-300 dark:border-slate-800 transition-colors duration-500 shadow-[0_4px_20px_-10px_rgba(0,0,0,0.05)] dark:shadow-[0_4px_20px_-10px_rgba(0,0,0,0.3)]">
          
          {/* Left Branding */}
          <div className="flex items-center">
            <img src="/cnkp-logo-horizontal.png" alt="Nakornping Hospital Logo" className="h-[42px] object-contain drop-shadow-sm transition-transform hover:scale-105 duration-300" />
          </div>

          {/* Centered Department Title */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden md:flex flex-col justify-center items-center mt-0.5">
            <div className="flex items-center gap-4 mb-1.5">
              {/* Mourning Ribbon Left */}
              <svg fill="#111111" viewBox="0 0 330 330" className="w-5 h-5 md:w-6 md:h-6 drop-shadow-md">
                <path d="M228.665,99.967c0-35.034-28.503-63.537-63.537-63.537s-63.537,28.503-63.537,63.537c0,27.148,22.868,54.89,68.032,82.531L75.529,322.253l25.864,15.111l63.734-109.079l64.129,109.756l25.864-15.111l-94.489-161.761C205.805,134.786,228.665,116.592,228.665,99.967z M165.127,159.263c-30.82-20.732-33.537-41.979-33.537-59.295c0-18.492,15.045-33.537,33.537-33.537s33.537,15.045,33.537,33.537C198.665,116.653,195.962,138.455,165.127,159.263z"/>
              </svg>
              <span className="whitespace-nowrap text-[22px] lg:text-[25px] font-[900] bg-gradient-to-r from-slate-800 via-rose-700 to-rose-900 dark:from-white dark:via-rose-400 dark:to-rose-600 bg-clip-text text-transparent font-['Prompt'] tracking-tight leading-none drop-shadow-sm">
                ห้องซ่อมบำรุงคอมพิวเตอร์
              </span>
              {/* Mourning Ribbon Right */}
              <svg fill="#111111" viewBox="0 0 330 330" className="w-5 h-5 md:w-6 md:h-6 drop-shadow-md">
                <path d="M228.665,99.967c0-35.034-28.503-63.537-63.537-63.537s-63.537,28.503-63.537,63.537c0,27.148,22.868,54.89,68.032,82.531L75.529,322.253l25.864,15.111l63.734-109.079l64.129,109.756l25.864-15.111l-94.489-161.761C205.805,134.786,228.665,116.592,228.665,99.967z M165.127,159.263c-30.82-20.732-33.537-41.979-33.537-59.295c0-18.492,15.045-33.537,33.537-33.537s33.537,15.045,33.537,33.537C198.665,116.653,195.962,138.455,165.127,159.263z"/>
              </svg>
            </div>
            <div className="flex items-center gap-2 px-0.5">
              <div className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500/40 opacity-100"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></span>
              </div>
              <span className="text-[9.5px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] leading-none mb-0.5">
                ระบบพร้อมใช้งาน • NAKORNPING HOSPITAL
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {currentUser && (
              <div className="hidden sm:flex items-center gap-3 pl-4 pr-2 py-1.5 rounded-2xl bg-white/40 dark:bg-slate-800/40 backdrop-blur-sm border border-slate-200/50 dark:border-white/5 shadow-sm transition-all hover:shadow-md hover:border-slate-300/50 dark:hover:border-white/10 group">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div className="relative w-[38px] h-[38px] rounded-full overflow-hidden border border-slate-200 dark:border-slate-600 shadow-sm bg-white flex items-center justify-center p-[2px]">
                     {/*Header (บนขวา) * */}
                      <img src="/รูปโบว์ไว้อาลัย.png" alt="Profile" className="w-full h-full object-contain rounded-full" />
                    </div>
                  </div>
                  <div className="flex flex-col leading-tight mr-1 max-w-[240px] xl:max-w-[300px]">
                    <div className="flex items-center gap-2 mb-0.5">
                      <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400/60 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-gradient-to-tr from-green-500 to-emerald-400 shadow-[0_0_8px_rgba(34,197,94,0.8)]"></span>
                      </div>
                      <span className="text-[9.5px] font-black text-sky-600 dark:text-sky-400 uppercase tracking-[0.15em]">
                        {isAdmin_2 ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'}
                      </span>
                    </div>
                    <span
                      title={displayUserName}
                      className="text-[14px] font-[800] text-slate-800 dark:text-white font-['Prompt'] tracking-tight truncate"
                    >
                      {displayUserName}
                    </span>
                  </div>
                </div>
                
                <div className="w-[1px] h-8 bg-slate-200 dark:bg-slate-700 opacity-60 mx-1"></div>
                
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 hover:bg-rose-100 dark:hover:bg-rose-500/20 hover:text-rose-700 hover:border-rose-300 transition-all flex items-center justify-center group/logout"
                  title="ออกจากระบบ"
                >
                  <LogOut size={18} className="transition-transform duration-300 group-hover/logout:scale-110 group-hover/logout:-translate-x-0.5" />
                </button>
              </div>
            )}
            {isAdmin_2 && <HospitalDeviceNotifications enableToast />}
            <ThemeToggle />
          </div>
        </div>
        ) : (
          <div className="flex shrink-0 w-full max-w-[1720px] mx-auto px-6 xl:px-10 pt-4 pb-1 items-center justify-end gap-2.5">
            <ThemeToggle />
          </div>
        ))}

        {/* Mobile Header (Mounted on mobile only, outside scroll container so taps are 100% instant) */}
        {!isDesktop && (
        <header className={`shrink-0 bg-slate-200/95 dark:bg-slate-950/95 border-b border-slate-300 dark:border-slate-800 px-3 sm:px-6 relative z-40 shadow-[0_4px_16px_-10px_rgba(0,0,0,0.12)] ${isAdmin_2 ? 'min-h-14 py-1.5 sm:h-16 sm:py-0 flex items-center justify-between gap-2' : 'py-2 flex flex-col gap-1'}`}>
          <div className={isAdmin_2 ? 'contents' : 'w-full flex items-center justify-between gap-2'}>
          <div className="flex flex-col min-w-0 flex-1">
            <img src="/cnkp-logo-horizontal.png" alt="Nakornping Hospital Logo" className={`h-[22px] sm:h-7 object-contain object-left drop-shadow-sm self-start ${isAdmin_2 ? 'mb-0.5' : ''}`} />
            {isAdmin_2 && (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black bg-gradient-to-r from-rose-500 via-rose-700 to-rose-900 dark:from-rose-400 dark:via-rose-300 dark:to-rose-500 bg-clip-text text-transparent font-['Prompt'] tracking-wider leading-none whitespace-nowrap">
                    ห้องซ่อมบำรุงคอมพิวเตอร์
                  </span>
                  <svg fill="#111111" viewBox="0 0 330 330" className="w-3.5 h-3.5 drop-shadow-sm">
                    <path d="M228.665,99.967c0-35.034-28.503-63.537-63.537-63.537s-63.537,28.503-63.537,63.537c0,27.148,22.868,54.89,68.032,82.531L75.529,322.253l25.864,15.111l63.734-109.079l64.129,109.756l25.864-15.111l-94.489-161.761C205.805,134.786,228.665,116.592,228.665,99.967z M165.127,159.263c-30.82-20.732-33.537-41.979-33.537-59.295c0-18.492,15.045-33.537,33.537-33.537s33.537,15.045,33.537,33.537C198.665,116.653,195.962,138.455,165.127,159.263z"/>
                  </svg>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 shadow-sm">
                    <Eye size={10} className="text-blue-500" />
                    <span className="text-[9px] font-black text-blue-600 dark:text-blue-400 font-mono tracking-tight">1.2K</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 shadow-[0_0_10px_rgba(34,197,94,0.2)]">
                    <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.8)]"></div>
                    <span className="text-[9px] font-black text-green-600 dark:text-green-400 font-['Prompt'] tracking-wider">ONLINE</span>
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {currentUser && isAdmin_2 && (
                <div className="flex flex-col items-end mr-0.5 max-w-[125px] sm:max-w-[200px]">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_5px_rgba(34,197,94,0.8)]"></div>
                    <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-none">ยินดีต้อนรับ</span>
                  </div>
                  <span
                    title={displayUserName}
                    className="text-[12px] font-bold text-slate-800 dark:text-white leading-none truncate max-w-full"
                  >
                    {displayUserName}
                  </span>
                </div>
            )}
            {isAdmin_2 && <HospitalDeviceNotifications enableToast />}
            <ThemeToggle />
            <button 
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="relative z-20 inline-flex items-center justify-center min-w-[44px] min-h-[44px] p-2.5 text-slate-800 dark:text-slate-100 bg-white/90 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 active:scale-95 active:bg-slate-200 dark:active:bg-slate-700 border border-slate-300/90 dark:border-slate-700 rounded-xl shadow-xs transition-transform duration-100 cursor-pointer touch-manipulation select-none shrink-0"
              style={{ WebkitTapHighlightColor: 'transparent' }}
              aria-label={isMobileMenuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {isMobileMenuOpen ? <X size={22} strokeWidth={2.5} /> : <Menu size={22} strokeWidth={2.5} />}
            </button>
          </div>
          </div>
          {!isAdmin_2 && (
            <div className="w-full flex justify-center pt-0.5 pb-0.5">
              <div className="inline-flex flex-col items-center max-w-full">
                <span className="text-[11.5px] sm:text-[12.5px] font-black text-[#d90429] dark:text-[#ff3b30] font-['Prompt'] tracking-wide leading-tight truncate max-w-full antialiased drop-shadow-[0_1px_0_rgba(255,255,255,0.65)] dark:drop-shadow-none">
                  {partnerCompany ? `ค้นหา Jop • ${partnerCompany.name}` : 'ระบบค้นหา Jop ของบริษัทคู่ค้า'}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-[3px] w-full h-[2px] rounded-full bg-gradient-to-r from-[#d90429]/80 via-[#d90429] to-[#d90429]/80 dark:from-[#ff3b30]/80 dark:via-[#ff3b30] dark:to-[#ff3b30]/80"
                />
                <span
                  aria-hidden="true"
                  className="mt-[2px] w-[92%] h-[1.5px] rounded-full bg-gradient-to-r from-[#d90429]/55 via-[#d90429] to-[#d90429]/55 dark:from-[#ff3b30]/55 dark:via-[#ff3b30] dark:to-[#ff3b30]/55"
                />
              </div>
            </div>
          )}
        </header>
        )}

        {/* Dedicated Scrollable Viewport (Isolated from Header so mobile scroll never blocks header taps) */}
        <div
          ref={mainScrollRef}
          className="flex-1 min-h-0 flex flex-col overflow-y-auto main-scrollbar"
          style={{ WebkitOverflowScrolling: 'touch', overscrollBehaviorY: 'contain' }}
        >
        <main className={`flex-grow p-2.5 sm:p-5 w-full min-w-0 overflow-x-clip max-w-[1720px] mx-auto transition-colors duration-500 ${!isAdmin_2 ? 'lg:px-10 lg:pb-10 lg:pt-2 flex items-start justify-center' : 'lg:p-10'}`}>

          <div className="w-full min-w-0">
            {children}
          </div>
        </main>

        <footer className="py-3.5 px-4 sm:px-10 border-t border-slate-200/70 dark:border-slate-800/50 text-slate-400 dark:text-slate-500 text-xs sm:text-sm flex flex-col sm:flex-row justify-between items-center gap-4 bg-white/40 dark:bg-[#0f172a]/30 backdrop-blur-sm transition-colors duration-500">
          <p className="font-medium m-0">
            {isAdmin_2
              ? `© ${new Date().getFullYear()} ระบบจัดการ Stock พัสดุครุภัณฑ์`
              : `© ${new Date().getFullYear()} โรงพยาบาลนครพิงค์ • ระบบค้นหา Jop ของบริษัทคู่ค้า`}
          </p>
          <div className="flex items-center gap-6 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
            <span>{isAdmin_2 ? 'Dashboard ห้องซ่อมบำรุงคอมพิวเตอร์' : 'MINISTRY OF PUBLIC HEALTH • NAKORNPING HOSPITAL'}</span>
          </div>
        </footer>
        </div>
      </div>

      {/* -------------------- Password Lock Modal -------------------- */}
      {showPasswordModal && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[1650] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 font-['Prompt']">
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl p-8 w-full max-w-sm shadow-2xl relative overflow-hidden"
            style={passwordShake ? { animation: 'shake 0.5s ease' } : {}}
          >
            {/* Glow top */}
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-orange-500 to-red-500 rounded-t-3xl"></div>

            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center mb-4 shadow-inner">
                <span className="text-3xl">🔒</span>
              </div>
              <h3 className="text-xl font-black text-slate-800 dark:text-white font-['Prompt'] mb-1">คลังพัสดุ (Admin)</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-['Prompt'] mb-6">กรุณาใส่รหัสผ่านเพื่อเข้าใช้งาน</p>

              <input
                type="password"
                autoFocus
                value={passwordInput}
                onChange={(e) => { setPasswordInput(e.target.value); setPasswordError(false); }}
                onKeyDown={(e) => e.key === 'Enter' && handlePasswordSubmit()}
                placeholder="รหัสผ่าน"
                className={`w-full px-4 py-3 rounded-2xl text-center text-lg font-bold tracking-[0.3em] border-2 outline-none transition-all duration-300 font-mono bg-slate-50 dark:bg-slate-700 dark:text-white mb-2 ${
                  passwordError
                    ? 'border-red-400 text-red-600 bg-red-50 dark:bg-red-500/10 placeholder-red-300'
                    : 'border-slate-200 dark:border-slate-600 text-slate-800 focus:border-amber-400'
                }`}
              />
              {passwordError && (
                <p className="text-red-500 text-sm font-bold font-['Prompt'] mb-3">❌ รหัสผ่านไม่ถูกต้อง</p>
              )}

              <div className="flex gap-3 w-full mt-3">
                <button
                  type="button"
                  onClick={() => { setShowPasswordModal(false); setPasswordInput(''); setPasswordError(false); }}
                  className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200 transition-colors font-['Prompt'] touch-manipulation"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handlePasswordSubmit}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold shadow-lg shadow-amber-500/30 transition-all active:scale-95 font-['Prompt'] touch-manipulation"
                >
                  เข้าใช้งาน
                </button>
              </div>
            </div>

            <style>{`
              @keyframes shake {
                0%, 100% { transform: translateX(0); }
                20% { transform: translateX(-8px); }
                40% { transform: translateX(8px); }
                60% { transform: translateX(-6px); }
                80% { transform: translateX(6px); }
              }
            `}</style>
          </div>
        </div>,
        document.body
      )}
      {/* ----------------------------------------------------------------- */}

      {/* -------------------- Auto Logout Warning Modal -------------------- */}
      {showLogoutWarning && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[1700] flex items-center justify-center bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm p-4 font-['Prompt'] w-full h-[100dvh]">
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-8 max-w-sm w-full shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden flex flex-col items-center text-center">
            {/* Glowing warning ring */}
            <div className="absolute inset-0 bg-gradient-to-t from-rose-500/10 to-transparent pointer-events-none"></div>
            
            <div className="w-20 h-20 bg-rose-100 dark:bg-rose-500/20 rounded-full flex items-center justify-center mb-6 relative shadow-inner">
              <div className="absolute inset-0 bg-rose-500/20 blur-xl rounded-full animate-pulse"></div>
              <Clock className="w-10 h-10 text-rose-600 dark:text-rose-400 relative z-10" />
            </div>

            <h3 className="text-2xl font-black text-slate-800 dark:text-white font-['Prompt'] mb-2">หมดเวลาการใช้งาน</h3>
            <p className="text-slate-600 dark:text-slate-400 font-['Prompt'] text-sm mb-6">
              ระบบจะทำการออกจากระบบอัตโนมัติในอีก
              <br/>
              <span className="text-3xl font-black text-rose-500 block my-4">{logoutCountdown} วินาที</span>
              คุณต้องการใช้งานต่อหรือไม่?
            </p>

            <div className="flex gap-3 w-full relative z-10">
              <button
                type="button"
                onClick={performAutoLogout}
                className="flex-1 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors shadow-sm touch-manipulation"
               >
                 ออกระบบ
              </button>
              <button
                type="button"
                onClick={extendSession}
                className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white font-bold shadow-lg shadow-blue-500/30 transition-transform active:scale-95 touch-manipulation"
              >
                ใช้งานต่อ
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* ----------------------------------------------------------------- */}
      {/* -------------------- Mandatory Partner Company Selector for User -------------------- */}
      {currentUser && !isAdmin_2 && (!partnerCompany || showPartnerPicker) && (
        <PartnerCompanyModal
          isOpen={true}
          onSelectCompany={(company) => {
            selectPartnerCompany(company);
            setShowPartnerPicker(false);
          }}
          onCancel={partnerCompany ? () => setShowPartnerPicker(false) : undefined}
        />
      )}

      {/* -------------------- Trusted Auto-Login Devices Manager -------------------- */}
      {currentUser && (
        <TrustedDevicesModal
          isOpen={showTrustedDevices}
          onClose={() => setShowTrustedDevices(false)}
        />
      )}
    </div>
  );
}
