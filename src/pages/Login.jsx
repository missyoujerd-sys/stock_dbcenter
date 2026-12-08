import React, { useEffect, useRef, useState } from 'react';
import { Form, Button, Modal } from 'react-bootstrap';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { ref, get, onValue, update } from 'firebase/database';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaUser, FaLock, FaEye, FaEyeSlash, FaExclamation, FaQrcode, FaCheckCircle, FaChevronDown, FaChevronUp, FaUserShield } from 'react-icons/fa';
import { ArrowRight, CheckCircle2, Clock, Loader2, Lock, Pencil, ShieldAlert, User } from 'lucide-react';
import QRCode from 'qrcode';
import { buildAutoLoginUrl, decodeAutoLoginToken, isAdmin2Email } from '../utils/autoLoginQr';
import {
    clearOperatorBlock,
    detectAccurateDeviceInfo,
    formatCountdownMs,
    formatMacInput,
    getAccessTimestampInfo,
    getOperatorBlockState,
    MOBILE_PHONE_BRANDS,
    normalizeMacAddress,
    recordInvalidOperatorAttempt,
    validateThaiOperatorName,
} from '../utils/deviceHelper';
import PartnerCompanyModal from '../components/PartnerCompanyModal';

const DEFAULT_QR_CREDS = { username: 'itt', password: 'ittitt12345678' };

export default function Login() {
    let userRef = useRef();
    const passwordRef = useRef();
    const { currentUser, isAdmin_2, isDeviceVerified, deviceLoading, login, logout, selectPartnerCompany, trustCurrentDevice } = useAuth();
    const [searchParams] = useSearchParams();
    const [error, setError] = useState('');
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [loginQrUrl, setLoginQrUrl] = useState('');
    const [showPartnerModal, setShowPartnerModal] = useState(false);
    const [showStaffLogin, setShowStaffLogin] = useState(false);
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
    const [userNameInput, setUserNameInput] = useState('');
    const [mobileBrandInput, setMobileBrandInput] = useState('');
    const [macAddressInput, setMacAddressInput] = useState('');
    const [editingMacAddress, setEditingMacAddress] = useState(false);
    const [confirmingDevice, setConfirmingDevice] = useState(false);
    const [confirmError, setConfirmError] = useState('');
    const [operatorBlock, setOperatorBlock] = useState(() => getOperatorBlockState());
    const [accessClock, setAccessClock] = useState(() => getAccessTimestampInfo());
    const userNameInputRef = useRef(null);
    const autoLoginStartedRef = useRef(false);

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

    // Thai Keyboard Detection States
    const [showThaiWarning, setShowThaiWarning] = useState(false);
    const warningTimeoutRef = useRef(null);

    const thaiCharMap = {
        'ๅ': '1', '/': '2', '-': '3', 'ภ': '4', 'ถ': '5', 'ุ': '6', 'ึ': '7', 'ค': '8', 'ต': '9', 'จ': '0', 'ข': '-', 'ช': '=',
        'ๆ': 'q', 'ไ': 'w', 'ำ': 'e', 'พ': 'r', 'ะ': 't', 'ั': 'y', 'ี': 'u', 'ร': 'i', 'น': 'o', 'ย': 'p', 'บ': '[', 'ล': ']', 'ฃ': '\\',
        'ฟ': 'a', 'ห': 's', 'ก': 'd', 'ด': 'f', 'เ': 'g', '้': 'h', '่': 'j', 'า': 'k', 'ส': 'l', 'ว': ';', 'ง': '\'',
        'ผ': 'z', 'ป': 'x', 'แ': 'c', 'อ': 'v', 'ิ': 'b', 'ื': 'n', 'ท': 'm', 'ม': ',', 'ใ': '.', 'ฝ': '/',
        '+': '!', '๑': '@', '๒': '#', '๓': '$', '๔': '%', 'ู': '^', '฿': '&', '๕': '*', '๖': '(', '๗': ')', '๘': '_', '๙': '+',
        '๐': 'Q', '"': 'W', 'ฎ': 'E', 'ฑ': 'R', 'ธ': 'T', 'ํ': 'Y', '๊': 'U', 'ณ': 'I', 'ฯ': 'O', 'ญ': 'P', 'ฐ': '{', ',': '}', 'ฅ': '|',
        'ฤ': 'A', 'ฆ': 'S', 'ฏ': 'D', 'โ': 'F', 'ฌ': 'G', '็': 'H', '๋': 'J', 'ษ': 'K', 'ศ': 'L', 'ซ': ':', '.': '"',
        '(': 'Z', ')': 'X', 'ฉ': 'C', 'ฮ': 'V', 'ฺ': 'B', '์': 'N', '?': 'M', 'ฒ': '<', 'ฬ': '>', 'ฦ': '?'
    };

    const handleInputChange = (e) => {
        let val = e.target.value;
        const hasThai = /[\u0E00-\u0E7F]/.test(val);
        
        if (hasThai) {
            const cursorStart = e.target.selectionStart;
            const cursorEnd = e.target.selectionEnd;
            
            let converted = '';
            for (let i = 0; i < val.length; i++) {
                converted += thaiCharMap[val[i]] || val[i];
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

    const navigate = useNavigate();

    async function authenticateAccount(rawUsername, rawPassword) {
        let email = (rawUsername || '').trim();
        if (!email.includes('@')) {
            email = email + '@nkp.com';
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
        const hasQrQuery = Boolean(searchParams.get('qr')) || searchParams.get('auto') === '1';
        if (hasQrQuery) return;
        if (isDeviceVerified || !autoLoginStartedRef.current) {
            navigate(isAdmin_2 ? '/' : '/job-search', { replace: true });
        }
    }, [currentUser, deviceLoading, isDeviceVerified, isAdmin_2, autoLoginState.active, showPartnerModal, searchParams, navigate]);

    async function startQrDeviceGateFirst(rawCreds) {
        try {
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
                rawCreds &&
                rawCreds.username &&
                rawCreds.username === latestFirebaseCreds.username
                    ? latestFirebaseCreds
                    : rawCreds || latestFirebaseCreds;

            const signedEmail = await authenticateAccount(creds.username, creds.password);
            const detectedDevice = await detectAccurateDeviceInfo();
            const dest = isAdmin2Email(signedEmail) ? '/' : '/job-search';

            setUserNameInput(
                detectedDevice?.userName && validateThaiOperatorName(detectedDevice.userName).valid
                    ? detectedDevice.userName
                    : ''
            );
            setMobileBrandInput(
                detectedDevice?.deviceType !== 'desktop' ? (detectedDevice?.deviceBrand || '') : ''
            );
            setMacAddressInput(detectedDevice?.macAddress || '');
            setEditingMacAddress(false);
            setConfirmError('');
            setOperatorBlock(getOperatorBlockState());
            setAutoLoginState({
                active: true,
                company: null,
                partnerId: creds.username.toUpperCase(),
                partnerName: 'กรุณายืนยันชื่อผู้ใช้งานก่อนเลือกบริษัท',
                statusText: 'เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login',
                device: detectedDevice,
                dest,
                success: true
            });
            setShowPartnerModal(false);
        } catch (err) {
            console.error('QR auto-login gate error:', err);
            setError(err?.message || 'ไม่สามารถเข้าสู่ระบบอัตโนมัติได้');
            setShowErrorModal(true);
        }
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

        if (!creds || autoLoginStartedRef.current) return;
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
            setMobileBrandInput(
                detectedDevice?.deviceType !== 'desktop' ? (detectedDevice?.deviceBrand || '') : ''
            );
            setMacAddressInput(detectedDevice?.macAddress || '');
            setEditingMacAddress(false);
            setConfirmError('');
            setAutoLoginState({
                active: true,
                company,
                partnerId: company.partnerId || latestFirebaseCreds.username,
                partnerName: company.name,
                statusText: 'เราได้ทำการบันทึกอุปกรณ์ที่คุณใช้ Login',
                device: detectedDevice,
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
        if (isMobileOrTablet && !cleanBrand) {
            setConfirmError('กรุณาเลือกยี่ห้อโทรศัพท์ก่อนยืนยันเข้าสู่ระบบ');
            return;
        }

        const nameCheck = validateThaiOperatorName(userNameInput);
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
            userNameInputRef.current?.focus();
            return;
        }

        const cleanMac = normalizeMacAddress(macAddressInput || dev?.macAddress || '');
        const needsManualMac = isDesktop && !dev?.macAddressAuto;
        if (needsManualMac && !cleanMac) {
            setConfirmError('กรุณาระบุ MAC เครื่องให้ครบ 12 หลัก เช่น 60-45-CB-9D-20-2C');
            return;
        }

        clearOperatorBlock();
        setOperatorBlock({ blocked: false, until: 0, remainingMs: 0, strikes: 0 });
        setConfirmError('');
        setConfirmingDevice(true);
        try {
            await trustCurrentDevice(autoLoginState.company, {
                userName: nameCheck.cleanName,
                computerName: dev?.computerName || '',
                macAddress: cleanMac,
                deviceBrand: cleanBrand,
            });
            navigate(autoLoginState.dest || '/job-search', { replace: true });
        } catch (err) {
            console.error('Device confirm error:', err);
            setConfirmError(err?.message || 'ไม่สามารถบันทึกข้อมูลอุปกรณ์เข้าฐานข้อมูลได้ กรุณาลองอีกครั้ง');
        } finally {
            setConfirmingDevice(false);
        }
    }

    function handleOpenQrPartnerLogin() {
        setPendingQrCreds(firebaseQrCreds);
        startQrDeviceGateFirst(firebaseQrCreds);
    }

    async function handleSubmit(e) {
        e.preventDefault();

        try {
            setError('');
            setLoading(true);
            const signedEmail = await authenticateAccount(userRef.current.value, passwordRef.current.value);
            navigate(isAdmin2Email(signedEmail) ? '/' : '/job-search');
        } catch (err) {
            console.error(err);
            setError(err.message || 'ไม่สามารถเข้าสู่ระบบได้');
            setShowErrorModal(true);
        }

        setLoading(false);
    }

    return (
        <div className="login-page">
            {/* Dimensional Background Text */}
            <div className="login-bg-text" aria-hidden="true">
                <span className="login-bg-word login-bg-word--1">NKP</span>
                <span className="login-bg-word login-bg-word--2">NKP</span>
           </div>

            {autoLoginState.active ? (
                <div
                    className="login-card overflow-hidden"
                    style={{
                        position: 'relative',
                        maxWidth: '460px',
                        width: '100%',
                        background: 'linear-gradient(155deg, rgba(11,22,42,0.98), rgba(18,38,68,0.96), rgba(10,46,38,0.96))',
                        border: '2px solid rgba(251, 191, 36, 0.72)',
                        boxShadow: '0 30px 70px -15px rgba(15,23,42,0.82), 0 0 40px rgba(16,185,129,0.22)',
                        color: '#f8fafc',
                        padding: '1.85rem 1.5rem 1.6rem',
                        textAlign: 'center',
                    }}
                >
                    {/* Prominent Nakornping Hospital Logo Seal + Verified Badge */}
                    <div style={{
                        position: 'relative',
                        width: '124px',
                        height: '124px',
                        margin: '0 auto 1.15rem',
                        borderRadius: '999px',
                        background: 'radial-gradient(circle, #ffffff 68%, #fef9c3 100%)',
                        padding: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 0 38px rgba(251,191,36,0.48), 0 16px 36px rgba(0,0,0,0.58), inset 0 2px 6px rgba(255,255,255,0.9)',
                        border: '3px solid #fbbf24',
                    }}>
                        <img
                            src="/โลโก้ ร.พ.png"
                            alt="ตราโรงพยาบาลนครพิงค์ กระทรวงสาธารณสุข"
                            style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                                filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.18))',
                            }}
                        />
                    </div>

                    {/* Prominent Status Pill + Verified Checkmark Badge (Centered) */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        marginBottom: '0.6rem',
                        flexWrap: 'wrap',
                    }}>
                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '5px 13px',
                            borderRadius: '999px',
                            background: 'rgba(16,185,129,0.18)',
                            border: '1px solid rgba(52,211,153,0.45)',
                            color: '#6ee7b7',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                        }}>
                            <Lock size={12} />
                            <span>{autoLoginState.statusText}</span>
                        </div>
                        <span style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '999px',
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            border: '2px solid #fef08a',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 4px 12px rgba(16,185,129,0.45)',
                            flexShrink: 0,
                        }}>
                            <CheckCircle2 size={15} color="#ffffff" />
                        </span>
                    </div>

                    <h4 style={{
                        fontWeight: 900,
                        fontSize: '1.22rem',
                        marginBottom: '0.95rem',
                        color: '#ffffff',
                        lineHeight: 1.35,
                        wordBreak: 'break-word',
                    }}>
                        {autoLoginState.device?.deviceType !== 'desktop'
                            ? (mobileBrandInput || autoLoginState.device?.deviceBrand || autoLoginState.device?.osName || 'โทรศัพท์มือถือ')
                            : (autoLoginState.device?.accurateDeviceName || autoLoginState.device?.deviceModel || 'กำลังตรวจสอบอุปกรณ์...')}
                    </h4>

                    {/* Accurate Detected Device Spec Table */}
                    <div style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: '16px',
                        padding: '13px 14px',
                        textAlign: 'left',
                        fontSize: '0.8rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '9px',
                        marginBottom: '1rem',
                    }}>
                        {/* Centered Notice (Mark 1) */}
                        <div style={{
                            textAlign: 'center',
                            color: '#fde68a',
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            paddingBottom: '8px',
                            borderBottom: '1px solid rgba(255,255,255,0.12)',
                        }}>
                            {autoLoginState.company
                                ? `${autoLoginState.partnerId} • ${autoLoginState.partnerName}`
                                : 'กรุณายืนยันชื่อผู้ใช้งานก่อนเลือกบริษัท'}
                        </div>

                        {/* Mark 1: Brand / Model (15 exact mobile brands for phones, OS model for PC) */}
                        {autoLoginState.device?.deviceType !== 'desktop' && !autoLoginState.device?.deviceBrandAuto ? (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                <label htmlFor="nkp-login-mobile-brand" style={{ color: '#94a3b8', fontWeight: 600, flexShrink: 0, margin: 0 }}>
                                    ยี่ห้อ / รุ่นเครื่อง <span style={{ color: '#fb7185', fontWeight: 900 }}>*</span>:
                                </label>
                                <select
                                    id="nkp-login-mobile-brand"
                                    value={mobileBrandInput}
                                    onChange={(e) => {
                                        setMobileBrandInput(e.target.value);
                                        if (confirmError) setConfirmError('');
                                    }}
                                    style={{
                                        maxWidth: '175px',
                                        padding: '4px 8px',
                                        borderRadius: '8px',
                                        background: 'rgba(15,23,42,0.9)',
                                        border: '1px solid rgba(251,191,36,0.55)',
                                        color: '#ffffff',
                                        fontSize: '0.78rem',
                                        fontWeight: 800,
                                        outline: 'none',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <option value="">-- เลือกยี่ห้อมือถือ --</option>
                                    {MOBILE_PHONE_BRANDS.map((brand) => (
                                        <option key={brand} value={brand}>{brand}</option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                <span style={{ color: '#94a3b8', fontWeight: 600, flexShrink: 0 }}>ยี่ห้อ / รุ่นเครื่อง:</span>
                                <span style={{ color: '#ffffff', fontWeight: 800, textAlign: 'right' }}>
                                    {autoLoginState.device?.deviceType !== 'desktop'
                                        ? (mobileBrandInput || autoLoginState.device?.deviceBrand || '-')
                                        : (autoLoginState.device?.accurateDeviceName || autoLoginState.device?.deviceModel || '-')}
                                </span>
                            </div>
                        )}

                        {/* Mark 2: Operating System (iOS / Android for mobile, Windows/macOS for desktop) */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600, flexShrink: 0 }}>ระบบปฏิบัติการ:</span>
                            <span style={{ color: '#6ee7b7', fontWeight: 800, textAlign: 'right' }}>
                                {autoLoginState.device?.osName || '-'}
                            </span>
                        </div>

                        {/* Mark 3: Mandatory Thai Operator Name (Mobile-Clean Layout) */}
                        <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '7px',
                            padding: '10px 11px',
                            borderRadius: '12px',
                            background: operatorBlock.blocked ? 'rgba(225,29,72,0.12)' : 'rgba(251,191,36,0.06)',
                            border: operatorBlock.blocked ? '1px solid rgba(251,113,133,0.45)' : '1px solid rgba(251,191,36,0.22)',
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }}>
                                <label
                                    htmlFor="nkp-login-operator-name"
                                    style={{
                                        color: '#fde68a',
                                        fontWeight: 800,
                                        fontSize: '0.8rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        margin: 0,
                                        whiteSpace: 'nowrap',
                                        flexShrink: 0,
                                    }}
                                >
                                    <User size={14} color="#fbbf24" style={{ flexShrink: 0 }} />
                                    <span>ชื่อผู้ใช้งาน</span>
                                    <span style={{ color: '#fb7185', fontWeight: 900, fontSize: '0.95rem', lineHeight: 1 }}>*</span>
                                </label>
                                <span style={{
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    background: 'rgba(244,63,94,0.2)',
                                    border: '1px solid rgba(251,113,133,0.55)',
                                    color: '#fecdd3',
                                    fontSize: '0.67rem',
                                    fontWeight: 800,
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}>
                                    * ภาษาไทยเท่านั้น
                                </span>
                            </div>
                            <input
                                ref={userNameInputRef}
                                id="nkp-login-operator-name"
                                type="text"
                                required
                                disabled={operatorBlock.blocked || confirmingDevice}
                                value={userNameInput}
                                onChange={(e) => {
                                    setUserNameInput(e.target.value);
                                    if (confirmError) setConfirmError('');
                                }}
                                placeholder="ระบุชื่อ-นามสกุล ภาษาไทย *"
                                autoComplete="name"
                                style={{
                                    width: '100%',
                                    padding: '9px 12px',
                                    borderRadius: '10px',
                                    background: operatorBlock.blocked ? 'rgba(127,29,29,0.35)' : 'rgba(15,23,42,0.9)',
                                    border: operatorBlock.blocked || (confirmError && !validateThaiOperatorName(userNameInput).valid)
                                        ? '1.5px solid #fb7185'
                                        : '1.5px solid rgba(251,191,36,0.58)',
                                    color: '#fef08a',
                                    fontSize: '0.9rem',
                                    lineHeight: 1.4,
                                    fontWeight: 700,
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

                        {/* Physical MAC Address (Desktop PC only; hidden on mobile phones) */}
                        {autoLoginState.device?.deviceType === 'desktop' && (
                            autoLoginState.device?.macAddressAuto || (!editingMacAddress && normalizeMacAddress(macAddressInput || autoLoginState.device?.macAddress || '')) ? (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ color: '#94a3b8', fontWeight: 600, flexShrink: 0 }}>
                                        รหัสอุปกรณ์ (MAC):
                                    </span>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end', minWidth: 0 }}>
                                        <code style={{
                                            color: '#7dd3fc',
                                            background: 'rgba(56,189,248,0.12)',
                                            border: '1px solid rgba(56,189,248,0.35)',
                                            padding: '2px 8px',
                                            borderRadius: '6px',
                                            fontSize: '0.74rem',
                                            fontWeight: 800,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            letterSpacing: '0.02em',
                                        }}>
                                            <span>{normalizeMacAddress(macAddressInput || autoLoginState.device?.macAddress || '')}</span>
                                            <Lock size={10} color="#38bdf8" style={{ flexShrink: 0 }} />
                                        </code>
                                        {!autoLoginState.device?.macAddressAuto && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingMacAddress(true);
                                                    setConfirmError('');
                                                }}
                                                title="แก้ไข MAC เครื่อง"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '3px',
                                                    padding: '3px 7px',
                                                    borderRadius: '6px',
                                                    background: 'rgba(255,255,255,0.1)',
                                                    border: '1px solid rgba(255,255,255,0.22)',
                                                    color: '#e2e8f0',
                                                    fontSize: '0.68rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                <Pencil size={10} />
                                                <span>แก้ไข</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', paddingTop: '2px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                        <label htmlFor="nkp-login-mac-address" style={{ color: '#7dd3fc', fontWeight: 700, fontSize: '0.76rem', margin: 0 }}>
                                            รหัสอุปกรณ์ (MAC):
                                        </label>
                                        {editingMacAddress && normalizeMacAddress(macAddressInput) ? (
                                            <button
                                                type="button"
                                                onClick={() => setEditingMacAddress(false)}
                                                style={{
                                                    padding: '1px 7px',
                                                    borderRadius: '6px',
                                                    background: 'rgba(16,185,129,0.2)',
                                                    border: '1px solid rgba(52,211,153,0.45)',
                                                    color: '#6ee7b7',
                                                    fontSize: '0.68rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                ตกลง
                                            </button>
                                        ) : (
                                            <span style={{ color: '#94a3b8', fontSize: '0.68rem', fontWeight: 600 }}>Physical address</span>
                                        )}
                                    </div>
                                    <input
                                        id="nkp-login-mac-address"
                                        type="text"
                                        autoFocus={editingMacAddress}
                                        value={macAddressInput}
                                        onChange={(e) => {
                                            setMacAddressInput(formatMacInput(e.target.value));
                                            if (confirmError) setConfirmError('');
                                        }}
                                        placeholder="เช่น 60-45-CB-9D-20-2C"
                                        maxLength={17}
                                        autoComplete="off"
                                        style={{
                                            width: '100%',
                                            padding: '7px 10px',
                                            borderRadius: '9px',
                                            background: 'rgba(15,23,42,0.85)',
                                            border: '1px solid rgba(56,189,248,0.55)',
                                            color: '#7dd3fc',
                                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            letterSpacing: '0.04em',
                                            outline: 'none',
                                        }}
                                    />
                                </div>
                            )
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: '#94a3b8', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                <Clock size={12} color="#38bdf8" /> วันเวลาที่เข้าใช้งาน:
                            </span>
                            <span style={{ color: '#e2e8f0', fontWeight: 800, textAlign: 'right', fontSize: '0.76rem' }}>
                                {accessClock.thaiDateTime}
                            </span>
                        </div>
                    </div>

                    {confirmError && (
                        <div style={{
                            marginBottom: '0.8rem',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: 'rgba(244,63,94,0.18)',
                            border: '1px solid rgba(251,113,133,0.5)',
                            color: '#fecdd3',
                            fontSize: '0.76rem',
                            fontWeight: 700,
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
                </div>
            ) : (
            <div className="login-card overflow-hidden" style={{ position: 'relative', maxWidth: '470px', padding: '1.85rem 1.85rem 1.75rem' }}>
                {/* Beautiful Thai Warning Toast */}
                <div style={{
                    position: 'absolute',
                    top: showThaiWarning ? '20px' : '-80px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'rgba(255, 255, 255, 0.95)',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    padding: '12px 24px',
                    borderRadius: '50px',
                    boxShadow: '0 10px 25px -5px rgba(239, 68, 68, 0.3), 0 8px 10px -6px rgba(239, 68, 68, 0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    zIndex: 100,
                    transition: 'all 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55)',
                    opacity: showThaiWarning ? 1 : 0,
                    pointerEvents: 'none',
                    width: 'max-content'
                }}>
                    <div style={{
                        width: '28px',
                        height: '28px',
                        background: '#f34009ff',
                        borderRadius: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '20px',
                        flexShrink: 0
                    }}>
                        <FaExclamation />
                    </div>
                    <div>
                        <div style={{ color: '#1e293b', fontWeight: '800', fontSize: '1.2rem', fontFamily: 'Prompt, sans-serif' }}>
                            ยังไม่ได้เปลี่ยนภาษา
                        </div>
                        <div style={{ color: '#64748b', fontSize: '0.9rem', fontFamily: 'Prompt, sans-serif' }}>
                            เปลี่ยนภาษาอังกฤษให้แล้ว
                        </div>
                    </div>
                </div>

                {/* 2. Large Luxury QR Code Showcase at Top (Primary Entry for Partner Companies) */}
                <div
                    onClick={handleOpenQrPartnerLogin}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleOpenQrPartnerLogin()}
                    style={{
                        position: 'relative',
                        marginTop: '0.15rem',
                        padding: '24px 20px 22px',
                        borderRadius: '28px',
                        background: 'linear-gradient(155deg, #07162e 0%, #0e2e5c 52%, #0a362a 100%)',
                        border: '2px solid rgba(251, 191, 36, 0.65)',
                        boxShadow: '0 24px 50px -12px rgba(7, 22, 46, 0.65), 0 0 32px rgba(251, 191, 36, 0.14), inset 0 1px 0 rgba(255,255,255,0.2)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '16px',
                        cursor: 'pointer',
                        textAlign: 'center',
                        overflow: 'hidden',
                        transition: 'transform 0.25s ease, box-shadow 0.25s ease',
                    }}
                    onMouseOver={(e) => {
                        e.currentTarget.style.transform = 'translateY(-3px)';
                        e.currentTarget.style.boxShadow = '0 28px 56px -12px rgba(7, 22, 46, 0.75), 0 0 28px rgba(251,191,36,0.32)';
                    }}
                    onMouseOut={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.boxShadow = '0 24px 50px -12px rgba(7, 22, 46, 0.65), 0 0 32px rgba(251, 191, 36, 0.14), inset 0 1px 0 rgba(255,255,255,0.2)';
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
                        width: 'min(244px, 100%)',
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
                                }}>
                                    <img src="/โลโก้ ร.พ ข้างขวา.png" alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                </div>
                            </>
                        ) : (
                            <FaQrcode size={64} color="#0b2545" />
                        )}
                    </div>

                    {/* Prominent Label Below QR */}
                    <div style={{
                        padding: '9px 22px',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, rgba(251,191,36,0.2), rgba(245,158,11,0.12))',
                        border: '1.5px solid rgba(251, 191, 36, 0.55)',
                        color: '#fde68a',
                        fontSize: '1.02rem',
                        fontWeight: 800,
                        letterSpacing: '0.02em',
                        lineHeight: 1.35,
                        boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
                    }}>
                        สำหรับบริษัทคู่ค้า ร.พ.นครพิงค์
                    </div>
                </div>

                <div className="login-footer-info" style={{ marginTop: '1.25rem' }}>
                    *มีปัญหาในการใช้งานโทร 2299 ต่อ 1117*
                </div>

                {/* 1. Hidden Collapsible Staff Login Menu at Bottom */}
                <div style={{ marginTop: '1rem', borderTop: '1px dashed rgba(148, 163, 184, 0.35)', paddingTop: '0.9rem' }}>
                    <button
                        type="button"
                        onClick={() => setShowStaffLogin((v) => !v)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            padding: '7px 16px',
                            borderRadius: '999px',
                            background: showStaffLogin ? '#0f172a' : 'rgba(15, 23, 42, 0.06)',
                            color: showStaffLogin ? '#fde68a' : '#475569',
                            border: showStaffLogin ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(148, 163, 184, 0.35)',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        <FaUserShield size={13} />
                        <span>สำหรับเจ้าหน้าที่</span>
                        {showStaffLogin ? <FaChevronUp size={11} /> : <FaChevronDown size={11} />}
                    </button>

                    {showStaffLogin && (
                        <div style={{
                            marginTop: '1rem',
                            padding: '1.25rem 1rem 1rem',
                            borderRadius: '20px',
                            background: 'rgba(248, 250, 252, 0.92)',
                            border: '1px solid rgba(203, 213, 225, 0.75)',
                            boxShadow: 'inset 0 2px 6px rgba(15, 23, 42, 0.04)',
                        }}>
                            <h4 style={{
                                fontSize: '1.35rem',
                                fontWeight: 900,
                                color: '#1e293b',
                                marginBottom: '0.35rem',
                            }}>
                                ระบบจัดการ Stock
                            </h4>
                            <div style={{
                                display: 'inline-block',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: '#64748b',
                                background: 'rgba(15, 23, 42, 0.05)',
                                padding: '0.3rem 0.9rem',
                                borderRadius: '999px',
                                marginBottom: '1.1rem',
                            }}>
                                ห้องซ่อมบำรุงคอมพิวเตอร์
                            </div>

                            <Form onSubmit={handleSubmit}>
                                <div className="login-input-group" style={{ marginBottom: '0.9rem' }}>
                                    <FaUser className="login-input-icon" />
                                    <Form.Control
                                        type="text"
                                        ref={userRef}
                                        required
                                        autoFocus
                                        placeholder="User"
                                        className="login-input"
                                        onChange={handleInputChange}
                                    />
                                </div>

                                <div className="login-input-group" style={{ position: 'relative', marginBottom: '1rem' }}>
                                    <FaLock className="login-input-icon" />
                                    <Form.Control
                                        type={showPassword ? 'text' : 'password'}
                                        ref={passwordRef}
                                        required
                                        placeholder="Password"
                                        className="login-input"
                                        style={{ paddingRight: '40px' }}
                                        onChange={handleInputChange}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        style={{
                                            position: 'absolute',
                                            right: '15px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            background: 'transparent',
                                            border: 'none',
                                            color: 'rgba(226, 205, 18, 0.7)',
                                            cursor: 'pointer',
                                            padding: 0,
                                            display: 'flex',
                                            alignItems: 'center'
                                        }}
                                    >
                                        {showPassword ? <FaEyeSlash /> : <FaEye />}
                                    </button>
                                </div>

                                <Button disabled={loading} className="login-submit-btn w-100" type="submit">
                                    LOGIN
                                </Button>
                            </Form>
                        </div>
                    )}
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
