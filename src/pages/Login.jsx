import React, { useEffect, useRef, useState } from 'react';
import { Form, Button, Modal } from 'react-bootstrap';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { ref, get, onValue, set, update } from 'firebase/database';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FaUser, FaLock, FaEye, FaEyeSlash, FaExclamation, FaQrcode, FaCheckCircle, FaChevronDown, FaChevronUp, FaUserShield } from 'react-icons/fa';
import { ArrowRight, Building2, Check, CheckCircle2, Clock, Loader2, Lock, Pencil, ShieldAlert, User, X } from 'lucide-react';
import QRCode from 'qrcode';
import { buildAutoLoginUrl, decodeAutoLoginToken, isAdmin2Email, isDeviceCenterEmail } from '../utils/autoLoginQr';
import {
    autoFormatThaiFullName,
    clearOperatorBlock,
    detectAccurateDeviceInfo,
    fetchAccurateIpAddress,
    formatCountdownMs,
    getAccessTimestampInfo,
    getAutoFallbackComputerName,
    getDeviceInfo,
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
import PartnerCompanyModal from '../components/PartnerCompanyModal';
import { usePartnerCompanies } from '../data/partnerCompanies';
import mophLogo from '../assets/moph-logo.png?inline';

const DEFAULT_QR_CREDS = { username: 'itt', password: 'ittitt12345678' };
const STAFF_IP_LOCK_STORAGE_KEY = 'nkp_staff_ip_lockout_v1';
const STAFF_IP_LOCK_MAX_ATTEMPTS = 3;
const STAFF_IP_LOCK_DURATION_MS = 20 * 60 * 1000; // 20 minutes

function sanitizeIpLockKey(rawIp = '', fallbackDeviceId = '') {
    const cleanIp = normalizeIpAddress(rawIp);
    if (cleanIp) {
        return `ip_${cleanIp.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    }
    const cleanDev = String(fallbackDeviceId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `dev_${cleanDev}`;
}

function readLocalStaffIpLock() {
    try {
        const raw = localStorage.getItem(STAFF_IP_LOCK_STORAGE_KEY);
        if (!raw) return { ip: '', ipKey: '', failedAttempts: 0, lockedUntil: 0 };
        const parsed = JSON.parse(raw);
        const lockedUntil = Number(parsed?.lockedUntil) || 0;
        const failedAttempts = Number(parsed?.failedAttempts) || 0;
        if (lockedUntil > 0 && Date.now() >= lockedUntil) {
            localStorage.removeItem(STAFF_IP_LOCK_STORAGE_KEY);
            return { ip: String(parsed?.ip || ''), ipKey: String(parsed?.ipKey || ''), failedAttempts: 0, lockedUntil: 0 };
        }
        return {
            ip: String(parsed?.ip || ''),
            ipKey: String(parsed?.ipKey || ''),
            failedAttempts,
            lockedUntil,
        };
    } catch {
        return { ip: '', ipKey: '', failedAttempts: 0, lockedUntil: 0 };
    }
}

function writeLocalStaffIpLock(record) {
    try {
        if (!record || (!record.lockedUntil && !record.failedAttempts)) {
            localStorage.removeItem(STAFF_IP_LOCK_STORAGE_KEY);
            return;
        }
        localStorage.setItem(STAFF_IP_LOCK_STORAGE_KEY, JSON.stringify(record));
    } catch {
        // Ignore storage restriction
    }
}

async function resolveAuthoritativeClientIp() {
    if (typeof window !== 'undefined') {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 1400);
            const res = await fetch('/api/client-ip', { cache: 'no-store', signal: controller.signal });
            clearTimeout(timer);
            if (res.ok) {
                const ct = res.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                    const data = await res.json();
                    const edgeIp = normalizeIpAddress(data?.ipAddress || data?.ip || '');
                    if (edgeIp) return edgeIp;
                }
            }
        } catch {
            // Fallback to local OS / WebRTC / ipify detection
        }
    }
    try {
        const detected = await fetchAccurateIpAddress();
        if (detected) return detected;
    } catch {
        // Ignore
    }
    return '';
}

export default function Login() {
    let userRef = useRef();
    const passwordRef = useRef();
    const { currentUser, isAdmin_2, isDeviceCenterOnly, isDeviceVerified, deviceLoading, login, logout, resetCurrentDeviceVerification, selectPartnerCompany, trustCurrentDevice } = useAuth();
    const partnerCompanies = usePartnerCompanies();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [error, setError] = useState('');
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [loginQrUrl, setLoginQrUrl] = useState('');
    const [showPartnerModal, setShowPartnerModal] = useState(false);
    const [showStaffLogin, setShowStaffLogin] = useState(false);
    const [revokedNotice, setRevokedNotice] = useState('');
    const [staffIpLock, setStaffIpLock] = useState(() => {
        const local = readLocalStaffIpLock();
        const remainingMs = local.lockedUntil > Date.now() ? local.lockedUntil - Date.now() : 0;
        return {
            ip: local.ip,
            ipKey: local.ipKey,
            failedAttempts: local.failedAttempts,
            lockedUntil: local.lockedUntil,
            remainingMs,
            locked: remainingMs > 0,
        };
    });
    const staffIpIdentityRef = useRef({
        ip: staffIpLock.ip || '',
        ipKey: staffIpLock.ipKey || '',
    });
    const [pendingQrCreds, setPendingQrCreds] = useState(null);
    const [firebaseQrCreds, setFirebaseQrCreds] = useState(DEFAULT_QR_CREDS);
    const [selectingCompanyId, setSelectingCompanyId] = useState(null);
    const [partnerModalError, setPartnerModalError] = useState('');
    const [autoLoginState, setAutoLoginState] = useState({
        active: false,
        company: null,
        partnerId: '',
        partnerName: '',
        statusText: 'เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login',
        device: null,
        dest: '/job-search',
        success: false
    });
    const [fullNameInput, setFullNameInput] = useState('');
    const location = useLocation();
    const [signoutNotice, setSignoutNotice] = useState(() => {
        if (location.state?.signoutNotice) return location.state.signoutNotice;
        try {
            return sessionStorage.getItem('nkp_signout_notice') || '';
        } catch {
            return '';
        }
    });
    const [nameFirstAlert, setNameFirstAlert] = useState('');
    const [confirmSuccessModal, setConfirmSuccessModal] = useState({
        open: false,
        userName: '',
        companyName: '',
    });
    const [selectedPartnerId, setSelectedPartnerId] = useState('');
    const [computerNameInput, setComputerNameInput] = useState('');
    const [mobileBrandInput, setMobileBrandInput] = useState('');
    const [macAddressInput, setMacAddressInput] = useState('');
    const [confirmingDevice, setConfirmingDevice] = useState(false);
    const [confirmError, setConfirmError] = useState('');
    const [operatorBlock, setOperatorBlock] = useState(() => getOperatorBlockState());
    const [accessClock, setAccessClock] = useState(() => getAccessTimestampInfo());
    const fullNameInputRef = useRef(null);
    const partnerSelectRef = useRef(null);
    const autoLoginStartedRef = useRef(false);
    const confirmingDeviceRef = useRef(false);
    const prewarmedDeviceRef = useRef(null);
    const qrGateSessionRef = useRef(0);
    const qrGateInitPromiseRef = useRef(null);
    const qrGateReadyDeviceRef = useRef(null);

    useEffect(() => {
        const prevTitle = document.title;
        document.title = 'ฝั่งบริการบริษัทคู่ค้า ร.พ.';
        return () => {
            document.title = prevTitle;
        };
    }, []);

    // Clear cached name & sync sign-out notice when redirected from Sign Out
    useEffect(() => {
        let notice = location.state?.signoutNotice || '';
        if (!notice) {
            try {
                notice = sessionStorage.getItem('nkp_signout_notice') || '';
            } catch {
                notice = '';
            }
        }
        if (notice) {
            setSignoutNotice(notice);
            setFullNameInput('');
            if (prewarmedDeviceRef.current) {
                prewarmedDeviceRef.current = { ...prewarmedDeviceRef.current, userName: '' };
            }
        }
    }, [location.state]);

    // Pre-warm accurate device info in background on /login mount so clicking QR opens Image 2 instantly
    useEffect(() => {
        let active = true;
        detectAccurateDeviceInfo()
            .then((info) => {
                if (active && info) {
                    prewarmedDeviceRef.current = info;
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        confirmingDeviceRef.current = confirmingDevice;
    }, [confirmingDevice]);

    useEffect(() => {
        if (!autoLoginState.active) return undefined;
        setAccessClock(getAccessTimestampInfo());
        setOperatorBlock(getOperatorBlockState());
        const timer = setInterval(() => {
            setAccessClock(getAccessTimestampInfo());
            setOperatorBlock(getOperatorBlockState());
        }, 1000);
        return () => clearInterval(timer);
    }, [autoLoginState.active]);

    // Auto-open Staff Login modal (#2) immediately if this machine was remotely revoked ("ยกเลิกสิทธิ์")
    useEffect(() => {
        if (currentUser) return;
        let mode = '';
        try {
            mode = sessionStorage.getItem('nkp_revoked_redirect') || '';
            if (mode) sessionStorage.removeItem('nkp_revoked_redirect');
        } catch {
            // Ignore storage restriction
        }
        if (mode === 'staff') {
            setAutoLoginState((prev) => ({ ...prev, active: false }));
            setShowStaffLogin(true);
            setRevokedNotice('สิทธิ์การใช้งานของเครื่องนี้ถูกยกเลิกแล้ว กรุณาเข้าสู่ระบบใหม่');
        } else if (mode === 'partner') {
            setAutoLoginState((prev) => ({ ...prev, active: false }));
            setShowRetryQrNotice(true);
            if (retryNoticeTimeoutRef.current) clearTimeout(retryNoticeTimeoutRef.current);
            retryNoticeTimeoutRef.current = setTimeout(() => setShowRetryQrNotice(false), 5000);
        }
    }, [currentUser]);

    // Detect client IP and sync 20-minute IP-based lockout from Firebase RTDB (persists across close/reopen & browsers)
    useEffect(() => {
        let active = true;
        let unsubLock = null;

        resolveAuthoritativeClientIp().then((resolvedIp) => {
            if (!active) return;
            const fallbackDevId = getDeviceInfo()?.deviceId || '';
            const ipKey = sanitizeIpLockKey(resolvedIp, fallbackDevId);
            staffIpIdentityRef.current = { ip: resolvedIp || '', ipKey };

            const lockRef = ref(db, `users_status/ip_lockouts/${ipKey}`);
            unsubLock = onValue(
                lockRef,
                (snap) => {
                    if (!active) return;
                    const now = Date.now();
                    const remote = snap.exists() ? snap.val() || {} : {};
                    const local = readLocalStaffIpLock();

                    const remoteLockedUntil = Number(remote.lockedUntil) || 0;
                    const localLockedUntil = local.ipKey === ipKey || !local.ipKey ? Number(local.lockedUntil) || 0 : 0;
                    const bestLockedUntil = Math.max(remoteLockedUntil, localLockedUntil);

                    if (bestLockedUntil > now) {
                        const attempts = Math.max(
                            Number(remote.failedAttempts) || 0,
                            Number(local.failedAttempts) || 0,
                            STAFF_IP_LOCK_MAX_ATTEMPTS
                        );
                        const merged = {
                            ip: resolvedIp || remote.ip || local.ip || '',
                            ipKey,
                            failedAttempts: attempts,
                            lockedUntil: bestLockedUntil,
                        };
                        writeLocalStaffIpLock(merged);
                        setStaffIpLock({
                            ...merged,
                            remainingMs: bestLockedUntil - now,
                            locked: true,
                        });
                    } else {
                        // Lock expired or not locked: keep active attempt counter only if not from an expired lock
                        const remoteAttempts = remoteLockedUntil > 0 && remoteLockedUntil <= now ? 0 : Number(remote.failedAttempts) || 0;
                        const localAttempts =
                            (local.ipKey === ipKey || !local.ipKey) && !(localLockedUntil > 0 && localLockedUntil <= now)
                                ? Number(local.failedAttempts) || 0
                                : 0;
                        const attempts = Math.max(remoteAttempts, localAttempts);
                        if (remoteLockedUntil > 0 && remoteLockedUntil <= now) {
                            update(lockRef, { failedAttempts: 0, lockedUntil: 0 }).catch(() => {});
                        }
                        const merged = {
                            ip: resolvedIp || remote.ip || local.ip || '',
                            ipKey,
                            failedAttempts: attempts,
                            lockedUntil: 0,
                        };
                        writeLocalStaffIpLock(merged);
                        setStaffIpLock({
                            ...merged,
                            remainingMs: 0,
                            locked: false,
                        });
                    }
                },
                () => {}
            );
        });

        return () => {
            active = false;
            if (typeof unsubLock === 'function') unsubLock();
        };
    }, []);

    // Live 1-second countdown ticker while IP is locked for 20 minutes
    useEffect(() => {
        if (!staffIpLock.locked || !staffIpLock.lockedUntil) return undefined;
        const timer = setInterval(() => {
            const remaining = staffIpLock.lockedUntil - Date.now();
            if (remaining <= 0) {
                const { ip, ipKey } = staffIpIdentityRef.current;
                writeLocalStaffIpLock(null);
                if (ipKey) {
                    update(ref(db, `users_status/ip_lockouts/${ipKey}`), {
                        failedAttempts: 0,
                        lockedUntil: 0,
                    }).catch(() => {});
                }
                setStaffIpLock((prev) => ({
                    ...prev,
                    ip: ip || prev.ip,
                    ipKey: ipKey || prev.ipKey,
                    failedAttempts: 0,
                    lockedUntil: 0,
                    remainingMs: 0,
                    locked: false,
                }));
            } else {
                setStaffIpLock((prev) => ({
                    ...prev,
                    remainingMs: remaining,
                    locked: true,
                }));
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [staffIpLock.locked, staffIpLock.lockedUntil]);

    // Focus User input & allow Escape to close when Staff Login popup opens
    useEffect(() => {
        if (!showStaffLogin) return undefined;
        const focusTimer = setTimeout(() => {
            if (!staffIpLock.locked) {
                userRef.current?.focus();
            }
        }, 60);
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !showErrorModal && !loading) {
                setShowStaffLogin(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            clearTimeout(focusTimer);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [showStaffLogin, showErrorModal, loading, staffIpLock.locked]);

    // Auto-return to QR Login screen immediately after 30 seconds of inactivity
    useEffect(() => {
        if (!autoLoginState.active) return undefined;
        const IDLE_LIMIT_MS = 30000;
        let lastActivityAt = Date.now();
        let idleTimer = null;

        const returnToQrImmediately = () => {
            if (confirmingDeviceRef.current) return;
            if (idleTimer) {
                clearTimeout(idleTimer);
                idleTimer = null;
            }
            qrGateSessionRef.current += 1;
            qrGateInitPromiseRef.current = null;
            setConfirmError('');
        setNameFirstAlert('');
            setShowPartnerModal(false);
            setPendingQrCreds(null);
            setAutoLoginState((prev) => ({ ...prev, active: false }));
            logout().catch(() => {});
            navigate('/login', { replace: true });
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
    }, [autoLoginState.active, logout, navigate]);

    // Thai Keyboard Detection States
    const [showThaiWarning, setShowThaiWarning] = useState(false);
    const warningTimeoutRef = useRef(null);
    const [showRetryQrNotice, setShowRetryQrNotice] = useState(false);
    const retryNoticeTimeoutRef = useRef(null);

    // Map ONLY Thai Unicode characters (never ASCII symbols like '-', '.', '/', '+' so typing e.g. "it-center" never corrupts '-' into '3')
    const thaiCharMap = {
        'ๅ': '1', 'ภ': '4', 'ถ': '5', 'ุ': '6', 'ึ': '7', 'ค': '8', 'ต': '9', 'จ': '0', 'ข': '-', 'ช': '=',
        'ๆ': 'q', 'ไ': 'w', 'ำ': 'e', 'พ': 'r', 'ะ': 't', 'ั': 'y', 'ี': 'u', 'ร': 'i', 'น': 'o', 'ย': 'p', 'บ': '[', 'ล': ']', 'ฃ': '\\',
        'ฟ': 'a', 'ห': 's', 'ก': 'd', 'ด': 'f', 'เ': 'g', '้': 'h', '่': 'j', 'า': 'k', 'ส': 'l', 'ว': ';', 'ง': '\'',
        'ผ': 'z', 'ป': 'x', 'แ': 'c', 'อ': 'v', 'ิ': 'b', 'ื': 'n', 'ท': 'm', 'ม': ',', 'ใ': '.', 'ฝ': '/',
        '๑': '@', '๒': '#', '๓': '$', '๔': '%', 'ู': '^', '฿': '&', '๕': '*', '๖': '(', '๗': ')', '๘': '_', '๙': '+',
        '๐': 'Q', 'ฎ': 'E', 'ฑ': 'R', 'ธ': 'T', 'ํ': 'Y', '๊': 'U', 'ณ': 'I', 'ฯ': 'O', 'ญ': 'P', 'ฐ': '{', 'ฅ': '|',
        'ฤ': 'A', 'ฆ': 'S', 'ฏ': 'D', 'โ': 'F', 'ฌ': 'G', '็': 'H', '๋': 'J', 'ษ': 'K', 'ศ': 'L', 'ซ': ':',
        'ฉ': 'C', 'ฮ': 'V', 'ฺ': 'B', '์': 'N', 'ฒ': '<', 'ฬ': '>', 'ฦ': '?'
    };

    const handleInputChange = (e) => {
        let val = e.target.value;
        const hasThai = /[\u0E00-\u0E7F]/.test(val);
        
        if (hasThai) {
            const cursorStart = e.target.selectionStart;
            const cursorEnd = e.target.selectionEnd;
            
            let converted = '';
            for (let i = 0; i < val.length; i++) {
                const ch = val[i];
                converted += /[\u0E00-\u0E7F]/.test(ch) ? (thaiCharMap[ch] || ch) : ch;
            }
            e.target.value = converted;
            e.target.setSelectionRange(cursorStart, cursorEnd);
            
            setShowThaiWarning(true);
            if (warningTimeoutRef.current) {
                clearTimeout(warningTimeoutRef.current);
            }
            warningTimeoutRef.current = setTimeout(() => {
                setShowThaiWarning(false);
            }, 4000);
        }
    };

    async function authenticateAccount(rawUsername, rawPassword, options = {}) {
        const { useIpLockout = false } = options;
        let email = (rawUsername || '').trim();
        if (!email.includes('@')) {
            email = email + '@nkp.com';
        }

        if (useIpLockout) {
            if (currentUser && currentUser.email?.toLowerCase() !== email.toLowerCase()) {
                await logout();
            }
            if (!currentUser || currentUser.email?.toLowerCase() !== email.toLowerCase()) {
                await login(email, rawPassword);
            }
            return email;
        }

        const escapedEmail = email.replace(/\./g, ',');
        const userStatusRef = ref(db, `users_status/${escapedEmail}`);
        const snapshot = await get(userStatusRef);
        const userStatus = snapshot.val() || { failedAttempts: 0, locked: false };

        if (userStatus.locked) {
            const lockedErr = new Error('บัญชีของคุณถูกระงับเนื่องจากใส่รหัสผ่านผิดเกิน 3 ครั้ง กรุณากด "ลืมรหัสผ่าน"');
            lockedErr.isLocked = true;
            throw lockedErr;
        }

        try {
            if (currentUser && currentUser.email?.toLowerCase() !== email.toLowerCase()) {
                await logout();
            }
            if (!currentUser || currentUser.email?.toLowerCase() !== email.toLowerCase()) {
                await login(email, rawPassword);
            }
            if (userStatus.failedAttempts > 0) {
                await update(userStatusRef, { failedAttempts: 0 });
            }
            return email;
        } catch (err) {
            if (err.message === 'ท่านไม่มีชื่อในระบบ') {
                throw err;
            }
            const latestSnap = await get(userStatusRef);
            const latestStatus = latestSnap.val() || { failedAttempts: 0 };
            const newAttempts = (latestStatus.failedAttempts || 0) + 1;

            if (newAttempts >= 3) {
                await update(userStatusRef, { failedAttempts: newAttempts, locked: true });
                throw new Error('คุณใส่รหัสผ่านผิดเกิน 3 ครั้ง บัญชีถูกระงับแล้ว กรุณากด "ลืมรหัสผ่าน"');
            }
            await update(userStatusRef, { failedAttempts: newAttempts });
            throw new Error(`ชื่อล็อกอินหรือรหัสผ่านไม่ถูกต้อง (ผิด ${newAttempts}/3 ครั้ง)`);
        }
    }

    // Sync latest QR Auto-Login credentials from Firebase (primary source of truth)
    useEffect(() => {
        const publicRef = ref(db, 'settings/qrAutoLoginPublic');
        const unsub = onValue(
            publicRef,
            (snap) => {
                if (!snap.exists()) return;
                const token = snap.val()?.token;
                const decoded = decodeAutoLoginToken(token);
                if (decoded?.username && decoded?.password) {
                    setFirebaseQrCreds(decoded);
                }
            },
            () => {}
        );
        return () => unsub();
    }, []);

    // Generate QR Code directly on Login page using Firebase credentials
    useEffect(() => {
        const qrTarget = buildAutoLoginUrl(
            window.location.origin,
            firebaseQrCreds.username,
            firebaseQrCreds.password
        );
        QRCode.toDataURL(qrTarget, {
            width: 640,
            margin: 1,
            errorCorrectionLevel: 'H',
            color: {
                dark: '#0b2545',
                light: '#ffffff',
            },
        })
            .then(setLoginQrUrl)
            .catch((err) => console.error('Login QR error:', err));
    }, [firebaseQrCreds.username, firebaseQrCreds.password]);

    // Auto-Login redirect when revisiting /login with active persisted session & no ?qr= override
    useEffect(() => {
        if (!currentUser || deviceLoading || autoLoginState.active || showPartnerModal) return;
        if (isDeviceCenterOnly) {
            navigate('/device-center', { replace: true });
            return;
        }
        const hasQrQuery = Boolean(searchParams.get('qr')) || searchParams.get('auto') === '1';
        if (hasQrQuery) return;
        if (isDeviceVerified) {
            navigate(isAdmin_2 ? '/' : '/job-search', { replace: true });
        }
    }, [currentUser, deviceLoading, isDeviceCenterOnly, isDeviceVerified, isAdmin_2, autoLoginState.active, showPartnerModal, searchParams, navigate]);

    async function startQrDeviceGateFirst(rawCreds) {
        const sessionId = ++qrGateSessionRef.current;
        const instantCreds = rawCreds || firebaseQrCreds;
        const instantDevice = prewarmedDeviceRef.current || getDeviceInfo();
        const instantComputerName =
            instantDevice?.computerName ||
            (instantDevice?.deviceType === 'desktop'
                ? getAutoFallbackComputerName(instantDevice?.deviceId)
                : '');

        let hasSignoutNotice = Boolean(signoutNotice);
        if (!hasSignoutNotice) {
            try {
                hasSignoutNotice = Boolean(sessionStorage.getItem('nkp_signout_notice'));
            } catch {
                hasSignoutNotice = false;
            }
        }
        const existingFormatted =
            !hasSignoutNotice && instantDevice?.userName && validateThaiOperatorName(instantDevice.userName).valid
                ? autoFormatThaiFullName(instantDevice.userName)
                : '';

        // 1. Open Image 2 IMMEDIATELY (0ms latency) so clicking QR feels instantaneous
        qrGateReadyDeviceRef.current = instantDevice;
        setFullNameInput(existingFormatted);
        setSelectedPartnerId('');
        setComputerNameInput(instantComputerName);
        setMobileBrandInput(
            instantDevice?.deviceType !== 'desktop' ? (instantDevice?.deviceBrand || '') : ''
        );
        setMacAddressInput(instantDevice?.macAddress || '');
        setConfirmError('');
        setNameFirstAlert('');
        setOperatorBlock(getOperatorBlockState());
        setShowPartnerModal(false);
        setAutoLoginState({
            active: true,
            company: null,
            partnerId: (instantCreds?.username || 'NKP').toUpperCase(),
            partnerName: 'กรุณายืนยันชื่อผู้ใช้งานก่อนเลือกบริษัท',
            statusText: 'เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login',
            device: instantDevice,
            dest: isAdmin2Email(`${instantCreds?.username || ''}@nkp.com`) ? '/' : '/job-search',
            success: true,
        });

        // 2. Authenticate + finish high-accuracy device enrichment in parallel in background
        const initPromise = (async () => {
            try {
                let latestFirebaseCreds = firebaseQrCreds;
                const creds =
                    rawCreds &&
                    rawCreds.username &&
                    rawCreds.username === latestFirebaseCreds.username
                        ? latestFirebaseCreds
                        : rawCreds || latestFirebaseCreds;

                const [signedEmail, detectedDevice] = await Promise.all([
                    authenticateAccount(creds.username, creds.password),
                    prewarmedDeviceRef.current
                        ? Promise.resolve(prewarmedDeviceRef.current)
                        : detectAccurateDeviceInfo(),
                ]);

                if (qrGateSessionRef.current !== sessionId) {
                    logout().catch(() => {});
                    return null;
                }

                prewarmedDeviceRef.current = detectedDevice;
                const dest = isAdmin2Email(signedEmail) ? '/' : '/job-search';

                let resolvedComputerName = detectedDevice?.computerName || '';
                let resolvedIpAddress = normalizeIpAddress(detectedDevice?.ipAddress || '');
                if (
                    detectedDevice?.deviceId &&
                    ((!resolvedComputerName && detectedDevice?.deviceType === 'desktop') ||
                        !isPrivateLanIp(resolvedIpAddress))
                ) {
                    try {
                        const savedDevSnap = await get(
                            ref(db, `hospital_trusted_devices/${detectedDevice.deviceId}`)
                        );
                        const savedData = savedDevSnap.val() || {};
                        const fbComputer = String(savedData.computerName || '').trim();
                        if (!resolvedComputerName && fbComputer && !isGenericDeviceLabel(fbComputer)) {
                            resolvedComputerName = fbComputer;
                        }
                        const fbIp = normalizeIpAddress(savedData.ipAddress || '');
                        if (!isPrivateLanIp(resolvedIpAddress) && isPrivateLanIp(fbIp)) {
                            resolvedIpAddress = fbIp;
                            saveIpAddress(fbIp);
                        }
                    } catch {
                        // Ignore RTDB lookup fallback
                    }
                }
                if (detectedDevice?.deviceType === 'desktop' && !resolvedComputerName) {
                    resolvedComputerName = getAutoFallbackComputerName(detectedDevice.deviceId);
                }
                const finalDevice =
                    resolvedIpAddress && resolvedIpAddress !== detectedDevice?.ipAddress
                        ? { ...detectedDevice, ipAddress: resolvedIpAddress }
                        : detectedDevice;

                if (qrGateSessionRef.current !== sessionId) {
                    return null;
                }

                qrGateReadyDeviceRef.current = finalDevice;
                setComputerNameInput((prev) => prev || resolvedComputerName);
                setMobileBrandInput((prev) =>
                    prev || (detectedDevice?.deviceType !== 'desktop' ? (detectedDevice?.deviceBrand || '') : '')
                );
                setMacAddressInput((prev) => prev || detectedDevice?.macAddress || '');
                setAutoLoginState((prev) =>
                    prev.active
                        ? {
                              ...prev,
                              device: finalDevice,
                              dest,
                          }
                        : prev
                );
                return { finalDevice, dest };
            } catch (err) {
                if (qrGateSessionRef.current !== sessionId) {
                    return null;
                }
                console.error('QR auto-login gate error:', err);
                setAutoLoginState((prev) => ({ ...prev, active: false }));
                setError(err?.message || 'ไม่สามารถเข้าสู่ระบบอัตโนมัติได้');
                setShowErrorModal(true);
                throw err;
            }
        })();

        qrGateInitPromiseRef.current = initPromise;
        return initPromise.catch(() => null);
    }

    useEffect(() => {
        const qrToken = searchParams.get('qr');
        const legacyAuto = searchParams.get('auto');
        let creds = qrToken ? decodeAutoLoginToken(qrToken) : null;

        if (!creds && legacyAuto === '1') {
            const u = searchParams.get('u');
            const p = searchParams.get('p');
            if (u && p) creds = { username: u, password: p };
        }

        if (!creds) {
            autoLoginStartedRef.current = false;
            return;
        }
        if (autoLoginStartedRef.current) return;
        autoLoginStartedRef.current = true;

        // Strictly gate with Image 2 (Device & Thai Operator Name) BEFORE Partner Company selection
        setPendingQrCreds(creds);
        startQrDeviceGateFirst(creds);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams]);

    async function handleSelectPartnerAndLogin(company) {
        setSelectingCompanyId(company.id);
        setPartnerModalError('');

        try {
            selectPartnerCompany(company);

            // Always prefer the latest Firebase QR credentials if available
            let latestFirebaseCreds = firebaseQrCreds;
            try {
                const publicSnap = await get(ref(db, 'settings/qrAutoLoginPublic'));
                if (publicSnap.exists()) {
                    const decoded = decodeAutoLoginToken(publicSnap.val()?.token);
                    if (decoded?.username && decoded?.password) {
                        latestFirebaseCreds = decoded;
                        setFirebaseQrCreds(decoded);
                    }
                }
            } catch {
                // Keep existing state if public rules not yet published
            }

            const creds =
                pendingQrCreds &&
                pendingQrCreds.username &&
                pendingQrCreds.username === latestFirebaseCreds.username
                    ? latestFirebaseCreds
                    : pendingQrCreds || latestFirebaseCreds;

            const signedEmail = await authenticateAccount(creds.username, creds.password);
            const detectedDevice = await detectAccurateDeviceInfo();
            const dest = isAdmin2Email(signedEmail) ? '/' : '/job-search';

            setUserNameInput(detectedDevice?.userName || '');
            setSelectedPartnerId(company?.id || '');
            setMobileBrandInput(
                detectedDevice?.deviceType !== 'desktop' ? (detectedDevice?.deviceBrand || '') : ''
            );
            setMacAddressInput(detectedDevice?.macAddress || '');
            setEditingMacAddress(false);
            setConfirmError('');
        setNameFirstAlert('');
            setAutoLoginState({
                active: true,
                company,
                partnerId: company.partnerId || latestFirebaseCreds.username,
                partnerName: company.name,
                statusText: 'เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login',
                device: finalDevice,
                dest,
                success: true
            });
            setShowPartnerModal(false);
        } catch (err) {
            console.error('QR partner login error:', err);
            setPartnerModalError(err.message || 'ไม่สามารถเข้าสู่ระบบอัตโนมัติได้');
        } finally {
            setSelectingCompanyId(null);
        }
    }

    async function handleConfirmDeviceAndEnter() {
        if (confirmingDevice) return;
        const currentBlock = getOperatorBlockState();
        if (currentBlock.blocked) {
            setOperatorBlock(currentBlock);
            setConfirmError(`กรอกชื่อผู้ใช้งานไม่ถูกต้องหลายครั้ง กรุณารออีก ${formatCountdownMs(currentBlock.remainingMs)} นาที`);
            return;
        }

        const dev = autoLoginState.device;
        const isDesktop = dev?.deviceType === 'desktop';
        const isMobileOrTablet = !isDesktop;

        const cleanBrand = isMobileOrTablet
            ? (dev?.deviceBrandAuto ? dev?.deviceBrand : (mobileBrandInput || dev?.deviceBrand || '').trim())
            : (dev?.deviceBrand || '');

        const nameCheck = validateThaiFullNameSingle(fullNameInput);
        if (nameCheck.formatted && nameCheck.formatted !== fullNameInput) {
            setFullNameInput(nameCheck.formatted);
        }
        if (!nameCheck.valid) {
            const strikeResult = nameCheck.isGibberish ? recordInvalidOperatorAttempt() : getOperatorBlockState();
            setOperatorBlock(strikeResult);
            if (strikeResult.blocked) {
                setConfirmError(
                    `ตรวจพบการกรอกชื่อไม่ถูกต้อง/ใส่มั่วครบ ${strikeResult.strikes} ครั้ง ระบบบล็อกชั่วคราว 5 นาที (${formatCountdownMs(strikeResult.remainingMs)})`
                );
            } else {
                const remainInfo =
                    nameCheck.isGibberish && typeof strikeResult.remainingAttempts === 'number'
                        ? ` (ผิดซ้ำอีก ${strikeResult.remainingAttempts} ครั้งจะถูกบล็อก 5 นาที)`
                        : '';
                setConfirmError(`${nameCheck.reason}${remainInfo}`);
            }
            fullNameInputRef.current?.focus();
            return;
        }

        const activeCompany =
            autoLoginState.company ||
            partnerCompanies.find((c) => c.id === selectedPartnerId) ||
            null;
        if (!activeCompany) {
            setConfirmError('กรุณาเลือกบริษัทคู่ค้า ร.พ.นครพิงค์ *');
            partnerSelectRef.current?.focus();
            return;
        }

        clearOperatorBlock();
        setOperatorBlock({ blocked: false, until: 0, remainingMs: 0, strikes: 0 });
        setConfirmError('');
        setNameFirstAlert('');
        setConfirmingDevice(true);
        try {
            // Ensure background QR auth finished before writing trusted device
            let readyInfo = null;
            if (qrGateInitPromiseRef.current) {
                readyInfo = await qrGateInitPromiseRef.current;
            }
            const latestDev = readyInfo?.finalDevice || qrGateReadyDeviceRef.current || dev;
            const resolvedComputer = isDesktop
                ? (computerNameInput || latestDev?.computerName || getAutoFallbackComputerName(latestDev?.deviceId)).trim()
                : '';
            const resolvedMac = normalizeMacAddress(macAddressInput || latestDev?.macAddress || '');

            selectPartnerCompany(activeCompany);
            await trustCurrentDevice(activeCompany, {
                userName: nameCheck.cleanName,
                computerName: resolvedComputer,
                macAddress: resolvedMac,
                ipAddress: latestDev?.ipAddress || '',
                deviceBrand: cleanBrand,
            });
            setConfirmSuccessModal({
                open: true,
                userName: nameCheck.cleanName,
                companyName: activeCompany.name,
            });
            await new Promise((resolve) => setTimeout(resolve, 1150));
            navigate(readyInfo?.dest || autoLoginState.dest || '/job-search', { replace: true });
        } catch (err) {
            console.error('Device confirm error:', err);
            setConfirmError(err?.message || 'ไม่สามารถบันทึกข้อมูลอุปกรณ์เข้าฐานข้อมูลได้ กรุณาลองอีกครั้ง');
        } finally {
            setConfirmingDevice(false);
        }
    }

    function handleOpenQrPartnerLogin() {
        if (autoLoginState.active) return;
        setPendingQrCreds(firebaseQrCreds);
        startQrDeviceGateFirst(firebaseQrCreds);
    }

    async function ensureClientIpIdentity() {
        if (staffIpIdentityRef.current.ipKey) {
            return staffIpIdentityRef.current;
        }
        const resolvedIp = await resolveAuthoritativeClientIp();
        const fallbackDevId = getDeviceInfo()?.deviceId || '';
        const ipKey = sanitizeIpLockKey(resolvedIp, fallbackDevId);
        const identity = { ip: resolvedIp || '', ipKey };
        staffIpIdentityRef.current = identity;
        return identity;
    }

    async function handleSubmit(e) {
        e.preventDefault();
        if (loading) return;

        try {
            setError('');
            setRevokedNotice('');
            setLoading(true);

            // 1. Check authoritative IP-based lockout (Firebase RTDB + localStorage) before attempting login
            const identity = await ensureClientIpIdentity();
            const lockRef = ref(db, `users_status/ip_lockouts/${identity.ipKey}`);
            let remoteLock = {};
            try {
                const snap = await get(lockRef);
                if (snap.exists()) remoteLock = snap.val() || {};
            } catch {
                // Fallback to local cache if RTDB read temporarily unavailable
            }
            const localLock = readLocalStaffIpLock();
            const now = Date.now();
            const remoteUntil = Number(remoteLock.lockedUntil) || 0;
            const localUntil = localLock.ipKey === identity.ipKey || !localLock.ipKey ? Number(localLock.lockedUntil) || 0 : 0;
            const activeUntil = Math.max(remoteUntil, localUntil);

            if (activeUntil > now) {
                const remaining = activeUntil - now;
                const ipLabel = identity.ip || remoteLock.ip || localLock.ip || 'เครื่องนี้';
                const lockedPayload = {
                    ip: identity.ip || remoteLock.ip || localLock.ip || '',
                    ipKey: identity.ipKey,
                    failedAttempts: Math.max(Number(remoteLock.failedAttempts) || 0, STAFF_IP_LOCK_MAX_ATTEMPTS),
                    lockedUntil: activeUntil,
                };
                writeLocalStaffIpLock(lockedPayload);
                setStaffIpLock({
                    ...lockedPayload,
                    remainingMs: remaining,
                    locked: true,
                });
                throw new Error(
                    `ระบบล็อกการเข้าสู่ระบบของ IP (${ipLabel}) เป็นเวลา 20 นาที เนื่องจากใส่รหัสผิดเกิน ${STAFF_IP_LOCK_MAX_ATTEMPTS} ครั้ง กรุณารออีก ${formatCountdownMs(remaining)} นาที`
                );
            }

            // 2. Attempt authentication
            try {
                const signedEmail = await authenticateAccount(
                    userRef.current.value,
                    passwordRef.current.value,
                    { useIpLockout: true }
                );

                // Clear IP failed attempts upon successful login
                writeLocalStaffIpLock(null);
                setStaffIpLock({
                    ip: identity.ip,
                    ipKey: identity.ipKey,
                    failedAttempts: 0,
                    lockedUntil: 0,
                    remainingMs: 0,
                    locked: false,
                });
                set(lockRef, {
                    ip: identity.ip,
                    ipKey: identity.ipKey,
                    failedAttempts: 0,
                    lockedUntil: 0,
                    lastAttemptAt: Date.now(),
                    deviceId: getDeviceInfo()?.deviceId || '',
                }).catch(() => {});

                if (isDeviceCenterEmail(signedEmail)) {
                    setShowStaffLogin(false);
                    navigate('/device-center', { replace: true });
                } else if (isAdmin2Email(signedEmail)) {
                    await resetCurrentDeviceVerification();
                    setShowStaffLogin(false);
                    navigate('/');
                } else {
                    setShowStaffLogin(false);
                    navigate('/job-search');
                }
            } catch {
                // Record failed attempt against this IP in Firebase RTDB + localStorage
                const failNow = Date.now();
                const prevRemoteAttempts =
                    remoteUntil > 0 && remoteUntil <= failNow ? 0 : Number(remoteLock.failedAttempts) || 0;
                const prevLocalAttempts =
                    (localLock.ipKey === identity.ipKey || !localLock.ipKey) && !(localUntil > 0 && localUntil <= failNow)
                        ? Number(localLock.failedAttempts) || 0
                        : 0;
                const nextAttempts = Math.max(prevRemoteAttempts, prevLocalAttempts) + 1;
                const shouldLock = nextAttempts >= STAFF_IP_LOCK_MAX_ATTEMPTS;
                const nextLockedUntil = shouldLock ? failNow + STAFF_IP_LOCK_DURATION_MS : 0;
                const ipLabel = identity.ip || remoteLock.ip || localLock.ip || 'เครื่องนี้';

                const nextRecord = {
                    ip: identity.ip || remoteLock.ip || localLock.ip || '',
                    ipKey: identity.ipKey,
                    failedAttempts: nextAttempts,
                    lockedUntil: nextLockedUntil,
                    lastAttemptAt: failNow,
                    deviceId: getDeviceInfo()?.deviceId || '',
                };

                writeLocalStaffIpLock(nextRecord);
                setStaffIpLock({
                    ...nextRecord,
                    remainingMs: shouldLock ? STAFF_IP_LOCK_DURATION_MS : 0,
                    locked: shouldLock,
                });
                await set(lockRef, nextRecord).catch(() => {});

                if (shouldLock) {
                    throw new Error(
                        `ใส่ชื่อผู้ใช้หรือรหัสผ่านผิดครบ ${STAFF_IP_LOCK_MAX_ATTEMPTS} ครั้ง ระบบล็อกการเข้าสู่ระบบของ IP (${ipLabel}) เป็นเวลา 20 นาที เพื่อความปลอดภัย`
                    );
                }
                const remainingTries = STAFF_IP_LOCK_MAX_ATTEMPTS - nextAttempts;
                throw new Error(
                    `ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (ผิด ${nextAttempts}/${STAFF_IP_LOCK_MAX_ATTEMPTS} ครั้ง • เหลือโอกาสอีก ${remainingTries} ครั้งก่อนล็อก IP 20 นาที)`
                );
            }
        } catch (err) {
            console.error(err);
            setError(err.message || 'ไม่สามารถเข้าสู่ระบบได้');
            setShowErrorModal(true);
        }

        setLoading(false);
    }

    return (
        <div className="login-page">
            {/* Luxury Nakornping Hospital Photo Background + Editorial Vignette */}
            <div className="login-bg-stage" aria-hidden="true">
                <div className="login-bg-fill" />
                <div className="login-bg-photo" />
                <div className="login-bg-scrim" />
                <div className="login-bg-glow" />
            </div>

            {autoLoginState.active ? (
                <div
                    className="login-card login-card--verify overflow-hidden"
                    style={{
                        position: 'relative',
                        width: '100%',
                        background: 'linear-gradient(170deg, #b8d3ec 0%, #d4e6f6 50%, #c2dfea 100%)',
                        border: '2.5px solid #f97316',
                        boxShadow: '0 28px 64px -15px rgba(234, 88, 12, 0.4), 0 0 26px rgba(251, 146, 60, 0.35), inset 0 1px 2px rgba(255, 255, 255, 0.85)',
                        color: '#0b2545',
                        padding: '1.85rem 1.5rem 1.6rem',
                        textAlign: 'center',
                    }}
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
                    <div style={{ position: 'relative', zIndex: 1 }}>
                    {/* Prominent Nakornping Hospital Logo Seal (Unclipped, High-Contrast Ice-White Backdrop + Rotating Orange Rim) */}
                    <div className="logo-orange-ring-wrap">
                        <span className="logo-orange-ring-spinner" aria-hidden="true" />
                        <div style={{
                            position: 'relative',
                            zIndex: 1,
                            width: '100%',
                            height: '100%',
                            borderRadius: '25px',
                            background: 'linear-gradient(155deg, #ffffff 0%, #f0f9ff 58%, #ecfdf5 100%)',
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.95)',
                        }}>
                            <img
                                src="/โลโก้ ร.พ.png"
                                alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'contain',
                                    filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.14))',
                                }}
                            />
                        </div>
                    </div>

                    <h4 style={{
                        fontWeight: 900,
                        fontSize: '1.22rem',
                        marginBottom: '0.95rem',
                        color: '#0b2545',
                        textShadow: '0 1px 2px rgba(255,255,255,0.9)',
                        lineHeight: 1.35,
                        wordBreak: 'break-word',
                    }}>
                        {autoLoginState.device?.deviceType !== 'desktop'
                            ? (autoFormatThaiFullName(fullNameInput) || autoLoginState.device?.userName || 'ผู้ใช้งานระบบ')
                            : (autoLoginState.device?.accurateDeviceName || autoLoginState.device?.deviceModel || 'กำลังตรวจสอบอุปกรณ์...')}
                    </h4>

                    {/* Accurate Detected Device Spec Table */}
                    <div style={{
                        background: 'rgba(255,255,255,0.78)',
                        backdropFilter: 'blur(4px)',
                        WebkitBackdropFilter: 'blur(4px)',
                        border: '2px solid #f97316',
                        boxShadow: '0 10px 28px -8px rgba(15,23,42,0.16)',
                        borderRadius: '16px',
                        padding: '13px 14px',
                        textAlign: 'left',
                        fontSize: '0.8rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '9px',
                        marginBottom: '1rem',
                    }}>
                        {/* Centered Notice (Selected Partner ID + Name) */}
                        {(() => {
                            const activePreviewCompany =
                                autoLoginState.company ||
                                partnerCompanies.find((c) => c.id === selectedPartnerId) ||
                                null;
                            return (
                                <div style={{
                                    textAlign: 'center',
                                    color: '#0b3d5c',
                                    fontWeight: 900,
                                    fontSize: '0.84rem',
                                    paddingBottom: '2px',
                                }}>
                                    {activePreviewCompany
                                        ? `${activePreviewCompany.partnerId} • ${activePreviewCompany.name}`
                                        : 'กรุณายืนยันชื่อผู้ใช้งานและเลือกบริษัทคู่ค้า'}
                                    <div
                                        aria-hidden="true"
                                        style={{
                                            height: '3px',
                                            marginTop: '8px',
                                            borderRadius: '999px',
                                            background: 'linear-gradient(90deg, #ef4444, #f97316, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7)',
                                            boxShadow: '0 1px 4px rgba(168,85,247,0.28)',
                                        }}
                                    />
                                </div>
                            );
                        })()}

                        {/* Mark 2: Operating System (iOS / Android for mobile, Windows/macOS for desktop) */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: '#475569', fontWeight: 700, flexShrink: 0 }}>ระบบปฏิบัติการ:</span>
                            <span style={{ color: '#047857', fontWeight: 900, textAlign: 'right' }}>
                                {autoLoginState.device?.osName || '-'}
                            </span>
                        </div>

                        {/* Mark 2: Single Continuous Thai Full Name Input (Auto-Spaces Surname, Compact Centered) */}
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                            width: '92%',
                            maxWidth: '330px',
                            margin: '0 auto',
                            padding: '8px 10px',
                            borderRadius: '12px',
                            background: operatorBlock.blocked ? 'rgba(254,226,226,0.9)' : 'rgba(240,249,255,0.88)',
                            border: operatorBlock.blocked ? '2px solid #f43f5e' : '2px solid #f97316',
                        }}>
                            {signoutNotice && (
                                <div
                                    role="alert"
                                    style={{
                                        padding: '5px 8px',
                                        borderRadius: '8px',
                                        background: '#fff7ed',
                                        border: '1px solid #fb923c',
                                        color: '#c2410c',
                                        fontSize: '0.7rem',
                                        fontWeight: 800,
                                        textAlign: 'center',
                                    }}
                                >
                                    {signoutNotice}
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <label
                                    htmlFor="nkp-login-full-name"
                                    style={{
                                        color: '#0b2545',
                                        fontWeight: 800,
                                        fontSize: '0.78rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        margin: 0,
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                    }}
                                >
                                    <User size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                                    <span>ชื่อ-สกุล ผู้ใช้งาน</span>
                                    <span style={{ color: '#e11d48', fontWeight: 900, fontSize: '0.92rem', lineHeight: 1 }}>*</span>
                                </label>
                                <span style={{
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    background: '#ffe4e6',
                                    border: '1px solid #fda4af',
                                    color: '#be123c',
                                    fontSize: '0.6rem',
                                    fontWeight: 800,
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}>
                                    * ใช้ชื่อ-สกุลภาษาไทย
                                </span>
                            </div>

                            <input
                                ref={fullNameInputRef}
                                id="nkp-login-full-name"
                                type="text"
                                required
                                disabled={operatorBlock.blocked || confirmingDevice}
                                value={fullNameInput}
                                onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกข้อมูลให้ครบถ้วน')}
                                onChange={(e) => {
                                    e.target.setCustomValidity('');
                                    const nextVal = e.target.value.replace(/^\s+/, '').replace(/ {2,}/g, ' ');
                                    setFullNameInput(nextVal);
                                    if (confirmError) setConfirmError('');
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
                                className="placeholder:text-slate-500"
                                style={{
                                    width: '100%',
                                    padding: '8px 10px',
                                    borderRadius: '9px',
                                    background: operatorBlock.blocked
                                        ? 'rgba(254,226,226,0.85)'
                                        : 'linear-gradient(180deg, #ffffff 0%, #f0f9ff 100%)',
                                    border: operatorBlock.blocked || (confirmError && !validateThaiFullNameSingle(fullNameInput).valid)
                                        ? '2px solid #e11d48'
                                        : '2px solid #f97316',
                                    boxShadow: operatorBlock.blocked
                                        ? 'none'
                                        : 'inset 0 1px 2px rgba(14,116,144,0.08), 0 2px 6px rgba(249,115,22,0.10)',
                                    color: operatorBlock.blocked ? '#881337' : '#0b2545',
                                    fontSize: 'clamp(13px, 3.3vw, 14px)',
                                    lineHeight: 1.35,
                                    fontWeight: 700,
                                    textAlign: 'center',
                                    outline: 'none',
                                    opacity: operatorBlock.blocked ? 0.65 : 1,
                                    cursor: operatorBlock.blocked ? 'not-allowed' : 'text',
                                }}
                            />
                            {operatorBlock.blocked && (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    padding: '6px 10px',
                                    borderRadius: '9px',
                                    background: 'rgba(225,29,72,0.22)',
                                    border: '1px solid rgba(251,113,133,0.55)',
                                    color: '#fecdd3',
                                    fontSize: '0.73rem',
                                    fontWeight: 800,
                                }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <ShieldAlert size={13} color="#fb7185" />
                                        <span>ถูกบล็อก 5 นาที (กรอกชื่อมั่ว)</span>
                                    </span>
                                    <code style={{
                                        color: '#ffffff',
                                        background: 'rgba(190,18,60,0.6)',
                                        padding: '2px 7px',
                                        borderRadius: '6px',
                                        fontWeight: 900,
                                    }}>
                                        {formatCountdownMs(operatorBlock.remainingMs)}
                                    </code>
                                </div>
                            )}
                        </div>

                        {/* Mark 3: Required Nakornping Partner Company Selector (Compact Centered) */}
                        {!autoLoginState.company && (() => {
                            const selectedComp = partnerCompanies.find((c) => c.id === selectedPartnerId) || null;
                            return (
                                <div style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px',
                                    width: '92%',
                                    maxWidth: '330px',
                                    margin: '0 auto',
                                    padding: '8px 10px',
                                    borderRadius: '12px',
                                    background: 'rgba(240,249,255,0.88)',
                                    border: confirmError && !selectedComp
                                        ? '2px solid #e11d48'
                                        : '2px solid #f97316',
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                                        <label
                                            htmlFor="nkp-login-partner-company"
                                            style={{
                                                color: '#0b2545',
                                                fontWeight: 800,
                                                fontSize: '0.76rem',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                margin: 0,
                                            }}
                                        >
                                            <Building2 size={13} color="#0284c7" />
                                            <span>บริษัทคู่ค้า ร.พ.นครพิงค์</span>
                                            <span style={{ color: '#e11d48', fontWeight: 900, fontSize: '0.9rem', lineHeight: 1 }}>*</span>
                                        </label>
                                        {selectedComp ? (
                                            <span style={{
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                background: 'linear-gradient(90deg, #fde047, #f59e0b)',
                                                color: '#0f172a',
                                                fontSize: '0.66rem',
                                                fontWeight: 900,
                                                fontFamily: 'monospace',
                                                letterSpacing: '0.03em',
                                                whiteSpace: 'nowrap',
                                            }}>
                                                ID: {selectedComp.partnerId}
                                            </span>
                                        ) : (
                                            <span style={{
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                background: '#ffe4e6',
                                                border: '1px solid #fda4af',
                                                color: '#be123c',
                                                fontSize: '0.6rem',
                                                fontWeight: 800,
                                                whiteSpace: 'nowrap',
                                            }}>
                                                * เลือกบริษัทของท่าน
                                            </span>
                                        )}
                                    </div>
                                    <select
                                        ref={partnerSelectRef}
                                        id="nkp-login-partner-company"
                                        required
                                        disabled={operatorBlock.blocked || confirmingDevice}
                                        value={selectedPartnerId}
                                        onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกข้อมูลให้ครบถ้วน')}
                                        onMouseDown={(e) => {
                                            if (operatorBlock.blocked || confirmingDevice) return;
                                            if (!validateThaiFullNameSingle(fullNameInput).valid) {
                                                e.preventDefault();
                                                setNameFirstAlert('กรุณาลงชื่อ-สกุลก่อนใช้งาน');
                                                fullNameInputRef.current?.focus();
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (operatorBlock.blocked || confirmingDevice) return;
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
                                            if (confirmError) setConfirmError('');
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '8px 10px',
                                            borderRadius: '9px',
                                            background: 'linear-gradient(180deg, #ffffff 0%, #f0f9ff 100%)',
                                            border: confirmError && !selectedComp
                                                ? '2px solid #e11d48'
                                                : '2px solid #f97316',
                                            boxShadow: 'inset 0 1px 2px rgba(14,116,144,0.08), 0 2px 6px rgba(249,115,22,0.10)',
                                            color: selectedPartnerId ? '#0b2545' : '#475569',
                                            colorScheme: 'light',
                                            fontSize: 'clamp(13px, 3.3vw, 14px)',
                                            fontWeight: 700,
                                            textAlign: 'center',
                                            textAlignLast: 'center',
                                            outline: 'none',
                                            cursor: operatorBlock.blocked ? 'not-allowed' : 'pointer',
                                            textOverflow: 'ellipsis',
                                        }}
                                    >
                                        <option value="" style={{ color: '#64748b', background: '#ffffff' }}>
                                            -- เลือกบริษัทคู่ค้า ร.พ.นครพิงค์ * --
                                        </option>
                                        {partnerCompanies.map((comp) => (
                                            <option key={comp.id} value={comp.id} style={{ color: '#0b2545', background: '#ffffff' }}>
                                                {comp.partnerId} • {comp.name}
                                            </option>
                                        ))}
                                    </select>
                                    {selectedComp && (
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '8px',
                                            padding: '5px 9px',
                                            borderRadius: '8px',
                                            background: 'rgba(209,250,229,0.9)',
                                            border: '1px solid #34d399',
                                            fontSize: '0.73rem',
                                        }}>
                                            <span style={{ color: '#065f46', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {selectedComp.name}
                                            </span>
                                            <code style={{ color: '#0b2545', background: '#fde047', padding: '1px 6px', borderRadius: '5px', fontWeight: 900, flexShrink: 0 }}>
                                                {selectedComp.partnerId}
                                            </code>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: '#475569', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                <Clock size={12} color="#0284c7" /> วันเวลาที่เข้าใช้งาน:
                            </span>
                            <span style={{ color: '#0f172a', fontWeight: 800, textAlign: 'right', fontSize: '0.76rem' }}>
                                {accessClock.thaiDateTime}
                            </span>
                        </div>
                    </div>

                    {confirmError && (
                        <div style={{
                            marginBottom: '0.8rem',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: '#ffe4e6',
                            border: '1.5px solid #fb7185',
                            color: '#be123c',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                        }}>
                            {confirmError}
                        </div>
                    )}

                    {/* Manual User Confirmation Button (Pinned until clicked & blocked 5 min on gibberish) */}
                    <button
                        type="button"
                        disabled={confirmingDevice || operatorBlock.blocked}
                        onClick={handleConfirmDeviceAndEnter}
                        style={{
                            width: '100%',
                            padding: '12px 18px',
                            borderRadius: '14px',
                            background: operatorBlock.blocked
                                ? 'linear-gradient(135deg, #475569, #334155)'
                                : 'linear-gradient(135deg, #facc15, #f59e0b)',
                            color: operatorBlock.blocked ? '#cbd5e1' : '#0b2545',
                            border: operatorBlock.blocked
                                ? '1px solid rgba(148,163,184,0.4)'
                                : '1px solid rgba(254,240,138,0.85)',
                            fontWeight: 900,
                            fontSize: '0.94rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            cursor: operatorBlock.blocked ? 'not-allowed' : confirmingDevice ? 'wait' : 'pointer',
                            opacity: confirmingDevice || operatorBlock.blocked ? 0.8 : 1,
                            boxShadow: operatorBlock.blocked ? 'none' : '0 10px 24px -6px rgba(245,158,11,0.55)',
                        }}
                    >
                        {operatorBlock.blocked ? (
                            <>
                                <ShieldAlert size={17} />
                                <span>ถูกบล็อกชั่วคราว ({formatCountdownMs(operatorBlock.remainingMs)})</span>
                            </>
                        ) : confirmingDevice ? (
                            <>
                                <Loader2 size={17} className="animate-spin" />
                                <span>กำลังบันทึกและยืนยันอุปกรณ์...</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 size={17} />
                                <span>ยืนยัน</span>
                                <ArrowRight size={16} />
                            </>
                        )}
                    </button>
                    <div className="back-qr-orange-ring-wrap">
                        <span className="back-qr-orange-ring-spinner" aria-hidden="true" />
                        <button
                            type="button"
                            onClick={() => {
                                qrGateSessionRef.current += 1;
                                qrGateInitPromiseRef.current = null;
                                setConfirmError('');
                                setNameFirstAlert('');
                                setConfirmSuccessModal({ open: false, userName: '', companyName: '' });
                                setAutoLoginState((prev) => ({ ...prev, active: false }));
                                logout().catch(() => {});
                                setShowRetryQrNotice(true);
                                if (retryNoticeTimeoutRef.current) {
                                    clearTimeout(retryNoticeTimeoutRef.current);
                                }
                                retryNoticeTimeoutRef.current = setTimeout(() => {
                                    setShowRetryQrNotice(false);
                                }, 4000);
                            }}
                            style={{
                                position: 'relative',
                                zIndex: 1,
                                width: '100%',
                                padding: '9px 12px',
                                borderRadius: '11px',
                                background: 'linear-gradient(135deg, #2e1065 0%, #4c1d95 55%, #3b0764 100%)',
                                border: 0,
                                color: '#fde047',
                                fontSize: '0.84rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.18)',
                            }}
                        >
                            <span>← กลับหน้า QR Login โรงพยาบาล</span>
                            <FaQrcode size={15} style={{ flexShrink: 0 }} />
                        </button>
                    </div>
                    </div>

                    {nameFirstAlert && (
                        <div
                            role="dialog"
                            aria-modal="true"
                            onClick={() => {
                                setNameFirstAlert('');
                                fullNameInputRef.current?.focus();
                            }}
                            style={{
                                position: 'fixed',
                                inset: 0,
                                zIndex: 10050,
                                background: 'rgba(15, 23, 42, 0.52)',
                                backdropFilter: 'blur(6px)',
                                WebkitBackdropFilter: 'blur(6px)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '16px',
                            }}
                        >
                            <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                    width: '100%',
                                    maxWidth: '340px',
                                    borderRadius: '24px',
                                    padding: '24px 20px 20px',
                                    background: 'linear-gradient(180deg, #ffffff 0%, #fff7ed 100%)',
                                    border: '2px solid #fb923c',
                                    boxShadow: '0 24px 60px -12px rgba(249, 115, 22, 0.42), 0 0 0 5px rgba(251, 146, 60, 0.16)',
                                    textAlign: 'center',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '10px',
                                }}
                            >
                                <div
                                    style={{
                                        width: '56px',
                                        height: '56px',
                                        borderRadius: '999px',
                                        background: 'linear-gradient(135deg, #f97316 0%, #e11d48 100%)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 0 0 8px rgba(249, 115, 22, 0.15), 0 10px 22px rgba(225, 29, 72, 0.32)',
                                    }}
                                >
                                    <ShieldAlert size={28} color="#ffffff" strokeWidth={2.5} />
                                </div>
                                <div style={{ color: '#0b2545', fontSize: '1.12rem', fontWeight: 900, lineHeight: 1.35, marginTop: '4px' }}>
                                    {nameFirstAlert}
                                </div>
                                <div style={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 600, lineHeight: 1.45 }}>
                                    กรุณากรอกชื่อ-นามสกุล (ภาษาไทย) ในช่องที่ 1 ก่อนเลือกบริษัทคู่ค้า
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNameFirstAlert('');
                                        setTimeout(() => fullNameInputRef.current?.focus(), 20);
                                    }}
                                    style={{
                                        marginTop: '6px',
                                        width: '100%',
                                        padding: '10px 16px',
                                        borderRadius: '12px',
                                        border: 'none',
                                        background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                                        color: '#ffffff',
                                        fontSize: '0.88rem',
                                        fontWeight: 900,
                                        cursor: 'pointer',
                                        boxShadow: '0 8px 18px -4px rgba(234, 88, 12, 0.45)',
                                    }}
                                >
                                    รับทราบ / กรอกชื่อ-สกุล
                                </button>
                            </div>
                        </div>
                    )}

                    {confirmSuccessModal.open && (
                        <div
                            role="status"
                            aria-live="polite"
                            style={{
                                position: 'fixed',
                                inset: 0,
                                zIndex: 10060,
                                background: 'rgba(15, 23, 42, 0.56)',
                                backdropFilter: 'blur(6px)',
                                WebkitBackdropFilter: 'blur(6px)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '16px',
                            }}
                        >
                            <div
                                style={{
                                    width: '100%',
                                    maxWidth: '330px',
                                    borderRadius: '24px',
                                    padding: '28px 22px',
                                    background: '#ffffff',
                                    border: '2px solid #34d399',
                                    boxShadow: '0 24px 60px -12px rgba(16, 185, 129, 0.42), 0 0 0 5px rgba(16, 185, 129, 0.14)',
                                    textAlign: 'center',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '12px',
                                }}
                            >
                                <div
                                    style={{
                                        width: '66px',
                                        height: '66px',
                                        borderRadius: '999px',
                                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 0 0 10px rgba(16, 185, 129, 0.14), 0 12px 24px rgba(16, 185, 129, 0.35)',
                                    }}
                                >
                                    <Check size={34} color="#ffffff" strokeWidth={3} />
                                </div>
                                <div style={{ color: '#0b2545', fontSize: '1.22rem', fontWeight: 900, lineHeight: 1.3 }}>
                                    ยืนยันการใช้งานสำเร็จ
                                </div>
                                {(confirmSuccessModal.userName || confirmSuccessModal.companyName) && (
                                    <div style={{ color: '#475569', fontSize: '0.8rem', fontWeight: 700, lineHeight: 1.45 }}>
                                        {confirmSuccessModal.userName}
                                        {confirmSuccessModal.companyName ? ` • ${confirmSuccessModal.companyName}` : ''}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            ) : (
            <div
                className="login-card login-card--qr overflow-hidden"
                style={{
                    position: 'relative',
                    padding: '1.65rem 1.65rem 1.55rem',
                    border: '2px solid transparent',
                    background:
                        'linear-gradient(170deg, rgba(255, 255, 255, 0.93) 0%, rgba(255, 251, 235, 0.89) 100%) padding-box, linear-gradient(135deg, #f97316 0%, #facc15 30%, #fb923c 62%, #f59e0b 84%, #fde047 100%) border-box',
                    boxShadow:
                        '0 32px 72px -14px rgba(2, 10, 24, 0.62), 0 14px 36px -8px rgba(249, 115, 22, 0.36), 0 0 0 1px rgba(253, 224, 71, 0.35), 0 0 24px rgba(250, 204, 21, 0.42), inset 0 1.5px 2px rgba(255, 255, 255, 0.98), inset 0 -1.5px 3px rgba(249, 115, 22, 0.16)',
                }}
            >
                {/* 2. Large Luxury QR Code Showcase at Top (Primary Entry for Partner Companies) */}
                <div className="qr-orange-ring-wrap">
                    <span className="qr-orange-ring-spinner" aria-hidden="true" />
                    <div
                        onClick={handleOpenQrPartnerLogin}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && handleOpenQrPartnerLogin()}
                        style={{
                            position: 'relative',
                            zIndex: 1,
                            padding: '18px 14px 16px',
                            borderRadius: '25px',
                            background: 'linear-gradient(155deg, #07162e 0%, #0e2e5c 52%, #0a362a 100%)',
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '16px',
                            cursor: 'pointer',
                            textAlign: 'center',
                            overflow: 'hidden',
                        }}
                    >
                    {/* Subtle Corner Gold Accents */}
                    <div style={{ position: 'absolute', top: 12, left: 12, width: 16, height: 16, borderTop: '2px solid rgba(253,230,138,0.65)', borderLeft: '2px solid rgba(253,230,138,0.65)', borderTopLeftRadius: 6 }} />
                    <div style={{ position: 'absolute', top: 12, right: 12, width: 16, height: 16, borderTop: '2px solid rgba(253,230,138,0.65)', borderRight: '2px solid rgba(253,230,138,0.65)', borderTopRightRadius: 6 }} />
                    <div style={{ position: 'absolute', bottom: 12, left: 12, width: 16, height: 16, borderBottom: '2px solid rgba(253,230,138,0.65)', borderLeft: '2px solid rgba(253,230,138,0.65)', borderBottomLeftRadius: 6 }} />
                    <div style={{ position: 'absolute', bottom: 12, right: 12, width: 16, height: 16, borderBottom: '2px solid rgba(253,230,138,0.65)', borderRight: '2px solid rgba(253,230,138,0.65)', borderBottomRightRadius: 6 }} />

                    {/* Official Crest Title */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                        <span style={{
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            letterSpacing: '0.18em',
                            color: '#93c5fd',
                            textTransform: 'uppercase',
                        }}>
                            NAKORNPING HOSPITAL
                        </span>
                        <span style={{
                            fontSize: '1.22rem',
                            fontWeight: 900,
                            color: '#ffffff',
                            letterSpacing: '0.01em',
                        }}>
                            โรงพยาบาลนครพิงค์
                        </span>
                    </div>

                    {/* Large Crystal QR Code Frame */}
                    <div style={{
                        position: 'relative',
                        width: 'min(220px, 64vw)',
                        aspectRatio: '1 / 1',
                        borderRadius: '24px',
                        background: '#ffffff',
                        padding: '11px',
                        border: '3px solid #fbbf24',
                        boxShadow: '0 14px 32px rgba(0,0,0,0.45), 0 0 0 4px rgba(251, 191, 36, 0.16)',
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}>
                        {loginQrUrl ? (
                            <>
                                <img
                                    src={loginQrUrl}
                                    alt="QR Code สำหรับบริษัทคู่ค้า ร.พ.นครพิงค์"
                                    style={{ width: '100%', height: '100%', display: 'block', borderRadius: '14px' }}
                                />
                                <div style={{
                                    position: 'absolute',
                                    top: '50%',
                                    left: '50%',
                                    transform: 'translate(-50%, -50%)',
                                    zIndex: 5,
                                    width: '48px',
                                    height: '48px',
                                    borderRadius: '12px',
                                    background: '#ffffff',
                                    padding: '4px',
                                    border: '2px solid #0b2545',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
                                    pointerEvents: 'none',
                                }}>
                                    <img
                                        src={mophLogo}
                                        alt="โลโก้โรงพยาบาลนครพิงค์"
                                        loading="eager"
                                        decoding="sync"
                                        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
                                    />
                                </div>
                            </>
                        ) : (
                            <FaQrcode size={64} color="#0b2545" />
                        )}

                        {showRetryQrNotice && (
                            <div
                                role="status"
                                aria-live="polite"
                                style={{
                                    position: 'absolute',
                                    top: '50%',
                                    left: '50%',
                                    transform: 'translate(-50%, -50%)',
                                    width: 'calc(100% - 18px)',
                                    maxWidth: '210px',
                                    padding: '11px 14px',
                                    borderRadius: '16px',
                                    background: 'rgba(255, 255, 255, 0.96)',
                                    backdropFilter: 'blur(8px)',
                                    border: '2px solid #f97316',
                                    boxShadow: '0 14px 32px rgba(15, 23, 42, 0.35)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '8px',
                                    zIndex: 20,
                                    pointerEvents: 'none',
                                }}
                            >
                                <span style={{
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '999px',
                                    background: '#f34009',
                                    color: '#ffffff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '13px',
                                    flexShrink: 0,
                                }}>
                                    <FaExclamation />
                                </span>
                                <span style={{
                                    color: '#0b2545',
                                    fontWeight: 900,
                                    fontSize: '0.92rem',
                                    lineHeight: 1.25,
                                    whiteSpace: 'nowrap',
                                }}>
                                    กรุณาลองใหม่อีกครั้ง
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Prominent Label Below QR */}
                    <div style={{
                        padding: '9px 22px',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, rgba(251,191,36,0.2), rgba(245,158,11,0.12))',
                        border: '1.5px solid rgba(251, 191, 36, 0.55)',
                        color: '#fde68a',
                        fontSize: 'clamp(0.86rem, 3.6vw, 1.02rem)',
                        fontWeight: 800,
                        letterSpacing: '0.02em',
                        lineHeight: 1.35,
                        boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
                    }}>
                        สำหรับบริการบริษัทคู่ค้า ร.พ.นครพิงค์
                    </div>
                    </div>
                </div>

                <div className="login-footer-info" style={{ marginTop: '1.25rem' }}>
                    *มีปัญหาในการใช้งานโทร 2299 ต่อ 1117*
                </div>

                {/* 1. Hidden Staff Login Trigger Button at Bottom */}
                <div style={{ marginTop: '1rem', borderTop: '1px dashed rgba(148, 163, 184, 0.35)', paddingTop: '0.9rem' }}>
                    <div className="staff-orange-ring-wrap">
                        <span className="staff-orange-ring-spinner" aria-hidden="true" />
                        <button
                            type="button"
                            onClick={() => setShowStaffLogin((v) => !v)}
                            style={{
                                position: 'relative',
                                zIndex: 1,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                padding: '8px 18px',
                                borderRadius: '999px',
                                background: showStaffLogin
                                    ? 'linear-gradient(135deg, #ffffff, #fff7ed)'
                                    : 'linear-gradient(135deg, #0f172a, #1e293b)',
                                color: showStaffLogin ? '#9a3412' : '#fde68a',
                                border: 0,
                                fontSize: '0.82rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                boxShadow: showStaffLogin
                                    ? 'inset 0 1px 1px rgba(255,255,255,0.85)'
                                    : 'inset 0 1px 1px rgba(255,255,255,0.18)',
                            }}
                        >
                            <FaUserShield size={13} style={{ color: showStaffLogin ? '#ea580c' : '#fb923c' }} />
                            <span>สำหรับผู้ดูแล</span>
                            {showStaffLogin ? <FaChevronUp size={11} /> : <FaChevronDown size={11} />}
                        </button>
                    </div>
                </div>
            </div>
            )}

            {/* Centered Staff Login Popup Modal */}
            {showStaffLogin && !autoLoginState.active && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="staff-login-modal-title"
                    onClick={() => {
                        if (!loading) setShowStaffLogin(false);
                    }}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1040,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                        background: 'rgba(15, 23, 42, 0.58)',
                        backdropFilter: 'blur(6px)',
                        WebkitBackdropFilter: 'blur(6px)',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="animate-in fade-in zoom-in-95 duration-200"
                        style={{
                            position: 'relative',
                            width: 'min(410px, calc(100vw - 28px))',
                            padding: '1.75rem 1.4rem 1.5rem',
                            borderRadius: '24px',
                            border: '1.5px solid transparent',
                            background:
                                'linear-gradient(170deg, rgba(255, 255, 255, 0.99) 0%, rgba(248, 250, 252, 0.98) 100%) padding-box, linear-gradient(145deg, #6ee7b7 0%, #22c55e 35%, #10b981 70%, #4ade80 100%) border-box',
                            boxShadow:
                                '0 28px 65px -12px rgba(15, 23, 42, 0.52), 0 0 24px rgba(34, 197, 94, 0.25), inset 0 1.5px 2px rgba(255, 255, 255, 0.98)',
                            textAlign: 'center',
                        }}
                    >
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => setShowStaffLogin(false)}
                            aria-label="ปิดหน้าต่างเข้าสู่ระบบผู้ดูแล"
                            style={{
                                position: 'absolute',
                                top: '12px',
                                right: '12px',
                                width: '32px',
                                height: '32px',
                                borderRadius: '999px',
                                border: '1px solid rgba(203, 213, 225, 0.9)',
                                background: '#ffffff',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)',
                            }}
                        >
                            <X size={16} />
                        </button>

                        <h4
                            id="staff-login-modal-title"
                            style={{
                                fontSize: '1.35rem',
                                fontWeight: 900,
                                color: '#1e293b',
                                marginBottom: '0.35rem',
                            }}
                        >
                            สำหรับผู้ดูแลระบบ
                        </h4>
                        <div style={{
                            display: 'inline-block',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: '#64748b',
                            background: 'rgba(15, 23, 42, 0.05)',
                            padding: '0.3rem 0.9rem',
                            borderRadius: '999px',
                            marginBottom: revokedNotice || staffIpLock.locked || staffIpLock.failedAttempts > 0 ? '0.85rem' : '1.15rem',
                        }}>
                            'งานซ่อมบำรุงคอมพิวเตอร์
                        </div>

                        {revokedNotice && !staffIpLock.locked && (
                            <div style={{
                                marginBottom: '0.9rem',
                                padding: '0.6rem 0.85rem',
                                borderRadius: '14px',
                                background: '#fffbeb',
                                border: '1px solid #fcd34d',
                                color: '#92400e',
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                            }}>
                                <ShieldAlert size={15} style={{ flexShrink: 0, color: '#d97706' }} />
                                <span>{revokedNotice}</span>
                            </div>
                        )}

                        {staffIpLock.locked ? (
                            <div style={{
                                marginBottom: '1rem',
                                padding: '0.85rem 0.95rem',
                                borderRadius: '16px',
                                background: 'linear-gradient(135deg, #fef2f2, #ffe4e6)',
                                border: '1.5px solid #f43f5e',
                                color: '#9f1239',
                                textAlign: 'center',
                                boxShadow: '0 8px 20px -8px rgba(244, 63, 94, 0.35)',
                            }}>
                                <div style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '0.84rem',
                                    fontWeight: 900,
                                    marginBottom: '4px',
                                }}>
                                    <ShieldAlert size={16} />
                                    <span>ล็อกการเข้าสู่ระบบชั่วคราว 20 นาที</span>
                                </div>
                                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#be123c', lineHeight: 1.45 }}>
                                    ใส่รหัสผิดเกิน {STAFF_IP_LOCK_MAX_ATTEMPTS} ครั้ง • จำจาก IP:{' '}
                                    <span style={{ fontFamily: 'monospace', fontWeight: 900 }}>
                                        {staffIpLock.ip || 'เครื่องนี้'}
                                    </span>
                                </div>
                                <div style={{
                                    marginTop: '8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '4px 12px',
                                    borderRadius: '999px',
                                    background: '#be123c',
                                    color: '#ffffff',
                                    fontSize: '0.8rem',
                                    fontWeight: 900,
                                    fontFamily: 'monospace',
                                }}>
                                    <Clock size={13} />
                                    <span>เหลือเวลาอีก {formatCountdownMs(staffIpLock.remainingMs)} นาที</span>
                                </div>
                            </div>
                        ) : staffIpLock.failedAttempts > 0 ? (
                            <div style={{
                                marginBottom: '0.9rem',
                                padding: '0.5rem 0.8rem',
                                borderRadius: '12px',
                                background: '#fff7ed',
                                border: '1px solid #fdba74',
                                color: '#c2410c',
                                fontSize: '0.74rem',
                                fontWeight: 800,
                            }}>
                                ใส่รหัสผิดแล้ว {staffIpLock.failedAttempts}/{STAFF_IP_LOCK_MAX_ATTEMPTS} ครั้ง (ผิดครบ 3 ครั้งล็อก IP 20 นาที)
                            </div>
                        ) : null}

                        <Form onSubmit={handleSubmit}>
                            <div className="login-input-group" style={{ marginBottom: '0.9rem', opacity: staffIpLock.locked ? 0.55 : 1 }}>
                                <FaUser className="login-input-icon" />
                                <Form.Control
                                    type="text"
                                    ref={userRef}
                                    required
                                    autoFocus={!staffIpLock.locked}
                                    disabled={staffIpLock.locked || loading}
                                    placeholder="User"
                                    className="login-input"
                                    onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกรหัสผู้ดูแลระบบ')}
                                    onInput={(e) => e.target.setCustomValidity('')}
                                    onChange={(e) => {
                                        e.target.setCustomValidity('');
                                        if (revokedNotice) setRevokedNotice('');
                                        handleInputChange(e);
                                    }}
                                />
                            </div>

                            <div className="login-input-group" style={{ position: 'relative', marginBottom: '1.05rem', opacity: staffIpLock.locked ? 0.55 : 1 }}>
                                <FaLock className="login-input-icon" />
                                <Form.Control
                                    type={showPassword ? 'text' : 'password'}
                                    ref={passwordRef}
                                    required
                                    disabled={staffIpLock.locked || loading}
                                    placeholder="Password"
                                    className="login-input"
                                    style={{ paddingRight: '40px' }}
                                    onInvalid={(e) => e.target.setCustomValidity('กรุณากรอกรหัสผู้ดูแลระบบ')}
                                    onInput={(e) => e.target.setCustomValidity('')}
                                    onChange={(e) => {
                                        e.target.setCustomValidity('');
                                        handleInputChange(e);
                                    }}
                                />
                                <button
                                    type="button"
                                    disabled={staffIpLock.locked}
                                    onClick={() => setShowPassword(!showPassword)}
                                    style={{
                                        position: 'absolute',
                                        right: '15px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'rgba(226, 205, 18, 0.7)',
                                        cursor: staffIpLock.locked ? 'not-allowed' : 'pointer',
                                        padding: 0,
                                        display: 'flex',
                                        alignItems: 'center'
                                    }}
                                >
                                    {showPassword ? <FaEyeSlash /> : <FaEye />}
                                </button>
                            </div>

                            <Button
                                disabled={loading || staffIpLock.locked}
                                className={staffIpLock.locked ? 'w-100' : 'login-submit-btn w-100'}
                                type="submit"
                                style={
                                    staffIpLock.locked
                                        ? {
                                              backgroundColor: '#64748b',
                                              border: 'none',
                                              borderRadius: '12px',
                                              color: '#ffffff',
                                              fontWeight: 800,
                                              padding: '0.8rem 1rem',
                                              cursor: 'not-allowed',
                                              opacity: 0.9,
                                          }
                                        : undefined
                                }
                            >
                                {staffIpLock.locked
                                    ? `ถูกล็อกชั่วคราว (${formatCountdownMs(staffIpLock.remainingMs)})`
                                    : 'LOGIN'}
                            </Button>
                        </Form>
                    </div>
                </div>
            )}

            {/* Error Popup Modal */}
            <Modal
                show={showErrorModal}
                onHide={() => setShowErrorModal(false)}
                centered
                className="login-error-modal"
            >
                <Modal.Body className="text-center p-5">
                    <div className="login-error-icon-wrap mb-4">
                        <FaExclamation className="login-error-icon" />
                    </div>
                    <h3 className="login-error-title fw-bold mb-3">ผลการตรวจสอบ!</h3>
                    <p className="login-error-message mb-4">{error}</p>
                    <Button
                        variant="primary"
                        onClick={() => setShowErrorModal(false)}
                        className="login-error-btn px-5 py-2"
                    >
                        ตกลง
                    </Button>
                </Modal.Body>
            </Modal>

            {/* Mandatory Partner Company Selection Popup (Hospital Logo Notification) */}
            <PartnerCompanyModal
                isOpen={showPartnerModal}
                onSelectCompany={handleSelectPartnerAndLogin}
                onCancel={() => {
                    setShowPartnerModal(false);
                    setPendingQrCreds(null);
                    setPartnerModalError('');
                }}
                loadingCompanyId={selectingCompanyId}
                errorText={partnerModalError}
            />
        </div>
    );
}
