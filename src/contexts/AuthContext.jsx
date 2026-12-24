import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth, db } from '../firebase';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    sendPasswordResetEmail,
    setPersistence,
    browserLocalPersistence,
} from 'firebase/auth';
import { ref, onValue, get, set, update, remove, push } from 'firebase/database';
import {
    getStoredPartnerCompany,
    setStoredPartnerCompany,
    clearStoredPartnerCompany
} from '../data/partnerCompanies';
import {
    getDeviceInfo,
    detectAccurateDeviceInfo,
    getAccessTimestampInfo,
    getAutoFallbackComputerName,
    isGenericDeviceLabel,
    isPrivateLanIp,
    normalizeIpAddress,
    normalizeMacAddress,
    saveIpAddress,
    saveLockedComputerName,
    saveLockedMacAddress,
    saveMobileBrand,
    saveOperatorName,
    clearOperatorSessionData,
    validateThaiOperatorName,
} from '../utils/deviceHelper';

const AuthContext = createContext();

export function useAuth() {
    return useContext(AuthContext);
}

export function AuthProvider({ children }) {
    const [currentUser, setCurrentUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [deviceInfo, setDeviceInfo] = useState(() => getDeviceInfo());
    const [isDeviceVerified, setIsDeviceVerified] = useState(false);
    const [deviceLoading, setDeviceLoading] = useState(true);
    const [deviceError, setDeviceError] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [isAdmin_2, setIsAdmin_2] = useState(false);
    const [isDeviceCenterOnly, setIsDeviceCenterOnly] = useState(false);
    const [partnerCompany, setPartnerCompany] = useState(() => getStoredPartnerCompany());
    const lastLoginStampedRef = useRef('');
    const partnerRef = useRef(partnerCompany);
    const isAdmin2Ref = useRef(isAdmin_2);
    const freshLoginAtRef = useRef(0);
    const trustingInFlightRef = useRef(false);
    const kickingOutRef = useRef(false);

    useEffect(() => {
        partnerRef.current = partnerCompany;
    }, [partnerCompany]);

    useEffect(() => {
        isAdmin2Ref.current = isAdmin_2;
    }, [isAdmin_2]);

    // Upgrade device specs asynchronously with high-entropy Client Hints (exact Windows 11/10, Android model, etc.)
    useEffect(() => {
        let active = true;
        detectAccurateDeviceInfo()
            .then((accurate) => {
                if (active && accurate) {
                    setDeviceInfo((prev) => ({
                        ...accurate,
                        userName: accurate.userName || prev?.userName || '',
                    }));
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    function login(email, password) {
        const env = import.meta.env;
        const adminEmails = [
            env.VITE_ADMIN_EMAIL1, env.VITE_ADMIN_EMAIL2, env.VITE_ADMIN_EMAIL3,
            env.VITE_ADMIN_EMAIL4, env.VITE_ADMIN_EMAIL5, env.VITE_ADMIN_EMAIL6,
            env.VITE_ADMIN_EMAIL7, env.VITE_ADMIN_EMAIL8, env.VITE_ADMIN_EMAIL9,
            env.VITE_ADMIN_EMAIL10
        ];

        const lowerEmail = email.toLowerCase();
        const isAdm = adminEmails.some(adm => adm && lowerEmail === adm.toLowerCase());

        if (!isAdm) {
            return Promise.reject(new Error("ท่านไม่มีชื่อในระบบ"));
        }

        freshLoginAtRef.current = Date.now();
        return setPersistence(auth, browserLocalPersistence)
            .then(() => signInWithEmailAndPassword(auth, email, password))
            .then(async (cred) => {
                if (deviceInfo?.deviceId) {
                    await remove(ref(db, `hospital_revoked_devices/${deviceInfo.deviceId}`)).catch(() => {});
                }
                return cred;
            });
    }

    const selectPartnerCompany = useCallback((company) => {
        setStoredPartnerCompany(company);
        setPartnerCompany(company);

        // Keep Hospital DB synced when an already-verified partner switches company
        const activeUser = auth.currentUser;
        if (activeUser && company && deviceInfo?.deviceId) {
            const now = new Date().toISOString();
            const syncPatch = {
                partnerId: company.partnerId || '',
                partnerCompanyId: company.id || '',
                partnerName: company.name || '',
                lastLogin: now,
            };
            update(ref(db, `users/${activeUser.uid}/trusted_devices/${deviceInfo.deviceId}`), syncPatch).catch(() => {});
            update(ref(db, `hospital_trusted_devices/${deviceInfo.deviceId}`), syncPatch).catch(() => {});
        }
    }, [deviceInfo?.deviceId]);

    async function resetCurrentDeviceVerification() {
        const activeUser = auth.currentUser;
        const activeDeviceId = deviceInfo?.deviceId;
        if (activeUser && activeDeviceId) {
            await update(ref(db, `users/${activeUser.uid}/trusted_devices/${activeDeviceId}`), {
                verified: false,
                userName: '',
            }).catch(() => {});
        }
        clearOperatorSessionData();
        lastLoginStampedRef.current = '';
        setIsDeviceVerified(false);
        setDeviceInfo((prev) => ({
            ...prev,
            userName: '',
        }));
    }

    async function logout() {
        const activeUser = auth.currentUser;
        const activeDeviceId = deviceInfo?.deviceId;
        if (activeUser && activeDeviceId) {
            await Promise.all([
                update(ref(db, `users/${activeUser.uid}/trusted_devices/${activeDeviceId}`), {
                    verified: false,
                    userName: '',
                }).catch(() => {}),
                update(ref(db, `hospital_trusted_devices/${activeDeviceId}`), {
                    userName: '',
                }).catch(() => {}),
            ]);
        }
        clearStoredPartnerCompany();
        clearOperatorSessionData();
        lastLoginStampedRef.current = '';
        setPartnerCompany(null);
        setIsDeviceVerified(false);
        setDeviceInfo((prev) => ({
            ...prev,
            userName: '',
        }));
        return signOut(auth);
    }

    function resetPassword(email) {
        return sendPasswordResetEmail(auth, email);
    }

    useEffect(() => {
        setPersistence(auth, browserLocalPersistence).catch((err) => {
            console.warn('Could not set local persistence:', err);
        });

        const unsubscribe = onAuthStateChanged(auth, (user) => {
            setCurrentUser(user);

            if (user) {
                const env = import.meta.env;
                const lowerEmail = (user.email || '').toLowerCase();
                const admin1 = env.VITE_ADMIN_EMAIL1;
                const admin2 = env.VITE_ADMIN_EMAIL2;
                const admin3 = env.VITE_ADMIN_EMAIL3;
                const admin4 = env.VITE_ADMIN_EMAIL4;
                const admin5 = env.VITE_ADMIN_EMAIL5;
                const admin6 = env.VITE_ADMIN_EMAIL6;
                const admin7 = env.VITE_ADMIN_EMAIL7;
                const admin8 = env.VITE_ADMIN_EMAIL8;
                const admin9 = env.VITE_ADMIN_EMAIL9;
                const admin10 = env.VITE_ADMIN_EMAIL10;

                const isAdm2 =
                    (Boolean(admin1) && lowerEmail === admin1.toLowerCase()) ||
                    (Boolean(admin2) && lowerEmail === admin2.toLowerCase());
                const isDevCenter = Boolean(admin7) && lowerEmail === admin7.toLowerCase();
                const adminEmails = [admin1, admin2, admin3, admin4, admin5, admin6, admin7, admin8, admin9, admin10];
                const isAdm = adminEmails.some(adm => adm && lowerEmail === adm.toLowerCase());

                setIsAdmin(isAdm);
                setIsAdmin_2(isAdm2);
                setIsDeviceCenterOnly(isDevCenter);
                setDeviceLoading(!isDevCenter);
            } else {
                setIsAdmin(false);
                setIsAdmin_2(false);
                setIsDeviceCenterOnly(false);
                setIsDeviceVerified(false);
                setDeviceLoading(false);
                setDeviceError('');
            }

            setLoading(false);
        });

        return unsubscribe;
    }, []);

    // Real-time trusted device verification against Firebase RTDB
    useEffect(() => {
        if (!currentUser || isDeviceCenterOnly) return undefined;
        setDeviceLoading(true);
        setDeviceError('');
        const deviceRef = ref(db, `users/${currentUser.uid}/trusted_devices/${deviceInfo.deviceId}`);
        const hospitalDeviceRef = ref(db, `hospital_trusted_devices/${deviceInfo.deviceId}`);

        const unsubDevice = onValue(
            deviceRef,
            (snap) => {
                if (snap.exists() && snap.val()?.verified === true) {
                    const existing = snap.val();
                    const isStaffAdmin = isAdmin2Ref.current;
                    const hasValidThaiOperator = isStaffAdmin
                        ? Boolean(String(existing.userName || '').trim())
                        : validateThaiOperatorName(existing.userName || '').valid;
                    if (!hasValidThaiOperator) {
                        setIsDeviceVerified(false);
                        setDeviceLoading(false);
                        return;
                    }
                    setIsDeviceVerified(true);
                    if (existing.userName) {
                        saveOperatorName(existing.userName);
                    }
                    setDeviceInfo((prev) => {
                        const nextUserName = existing.userName || prev.userName || '';
                        const nextMac = normalizeMacAddress(existing.macAddress || '') || prev.macAddress || '';
                        const existingIp = normalizeIpAddress(existing.ipAddress || '');
                        const prevIp = normalizeIpAddress(prev.ipAddress || '');
                        const nextIp =
                            (isPrivateLanIp(prevIp) ? prevIp : '') ||
                            (isPrivateLanIp(existingIp) ? existingIp : '') ||
                            prevIp ||
                            existingIp ||
                            '';
                        const existingComputer = String(existing.computerName || '').trim();
                        const prevComputer = String(prev.computerName || '').trim();
                        const nextComputer =
                            (prev.computerNameAuto && prevComputer ? prevComputer : '') ||
                            (existingComputer && !/^NKP-PC-/i.test(existingComputer) ? existingComputer : '') ||
                            (prevComputer && !/^NKP-PC-/i.test(prevComputer) ? prevComputer : '') ||
                            existingComputer ||
                            prevComputer ||
                            '';
                        if (
                            nextUserName === prev.userName &&
                            nextMac === prev.macAddress &&
                            nextIp === prev.ipAddress &&
                            nextComputer === prev.computerName
                        ) {
                            return prev;
                        }
                        return {
                            ...prev,
                            userName: nextUserName,
                            macAddress: nextMac,
                            ipAddress: nextIp,
                            computerName: nextComputer,
                        };
                    });
                    const stampKey = `${currentUser.uid}:${deviceInfo.deviceId}`;
                    if (lastLoginStampedRef.current !== stampKey) {
                        lastLoginStampedRef.current = stampKey;
                        const ts = getAccessTimestampInfo();
                        const activePartner = partnerRef.current;
                        const nextLoginCount = (Number(existing.loginCount) || 0) + 1;
                        const resolvedPartnerId = activePartner?.partnerId || existing.partnerId || '';
                        const resolvedPartnerCompanyId = activePartner?.id || existing.partnerCompanyId || '';
                        const resolvedPartnerName = activePartner?.name || existing.partnerName || '';
                        const lastLoginPatch = {
                            lastLogin: ts.iso,
                            lastLoginAt: ts.sqlDateTime,
                            lastLoginDate: ts.localDate,
                            lastLoginTime: ts.localTime,
                            lastLoginThai: ts.thaiDateTime,
                            lastLoginTimestamp: ts.timestampMs,
                            loginCount: nextLoginCount,
                            ...(activePartner
                                ? {
                                    partnerId: resolvedPartnerId,
                                    partnerCompanyId: resolvedPartnerCompanyId,
                                    partnerName: resolvedPartnerName,
                                }
                                : {}),
                        };
                        update(deviceRef, lastLoginPatch).catch(() => {});
                        // Ensure hospital central database always has the synced verified device record (without overwriting locked deviceName)
                        update(hospitalDeviceRef, {
                            ...existing,
                            ...lastLoginPatch,
                            uid: currentUser.uid,
                            accountEmail: currentUser.email || existing.accountEmail || '',
                            verified: true,
                            locked: true,
                        }).catch(() => {});
                        // Append timestamped access log for hospital audit history
                        push(ref(db, 'hospital_device_access_logs'), {
                            eventType: 'auto_login',
                            partnerId: resolvedPartnerId,
                            partnerCompanyId: resolvedPartnerCompanyId,
                            partnerName: resolvedPartnerName,
                            accountEmail: currentUser.email || existing.accountEmail || '',
                            uid: currentUser.uid,
                            deviceId: deviceInfo.deviceId,
                            macAddress: existing.macAddress || deviceInfo.macAddress || '',
                            userName: existing.userName || deviceInfo.userName || '',
                            computerName: existing.computerName || '',
                            deviceName: existing.deviceName || deviceInfo.friendlyName || '',
                            osName: existing.osName || deviceInfo.osName || '',
                            accessAt: ts.sqlDateTime,
                            accessDate: ts.localDate,
                            accessTime: ts.localTime,
                            accessThai: ts.thaiDateTime,
                            accessIso: ts.iso,
                            timestamp: ts.timestampMs,
                        }).catch(() => {});
                    }
                } else {
                    setIsDeviceVerified(false);
                }
                setDeviceLoading(false);
            },
            (err) => {
                console.warn('Device verification read error:', err);
                setIsDeviceVerified(false);
                setDeviceError(err?.message || 'ไม่สามารถตรวจสอบสิทธิ์อุปกรณ์ได้');
                setDeviceLoading(false);
            }
        );

        return () => unsubDevice();
    }, [currentUser, deviceInfo.deviceId, isDeviceCenterOnly]);

    // Real-time remote revocation listener: immediately force-logout this machine if an admin clicks "ยกเลิกสิทธิ์"
    useEffect(() => {
        if (!currentUser || isDeviceCenterOnly || !deviceInfo.deviceId) return undefined;
        const revokedRef = ref(db, `hospital_revoked_devices/${deviceInfo.deviceId}`);
        const unsubRevoked = onValue(
            revokedRef,
            async (snap) => {
                if (!snap.exists() || trustingInFlightRef.current || kickingOutRef.current) return;
                const data = snap.val() || {};
                if (data.targetUid && data.targetUid !== currentUser.uid) return;
                if (data.revokedAt && freshLoginAtRef.current && Number(data.revokedAt) < freshLoginAtRef.current) {
                    return;
                }
                kickingOutRef.current = true;
                try {
                    const wasStaff = isAdmin2Ref.current;
                    await Promise.all([
                        update(ref(db, `users/${currentUser.uid}/trusted_devices/${deviceInfo.deviceId}`), {
                            verified: false,
                            userName: '',
                        }).catch(() => {}),
                        remove(revokedRef).catch(() => {}),
                    ]);
                    clearStoredPartnerCompany();
                    clearOperatorSessionData();
                    lastLoginStampedRef.current = '';
                    setPartnerCompany(null);
                    setIsDeviceVerified(false);
                    setDeviceInfo((prev) => ({
                        ...prev,
                        userName: '',
                    }));
                    try {
                        sessionStorage.setItem('nkp_revoked_redirect', wasStaff ? 'staff' : 'partner');
                    } catch {
                        // Ignore storage restriction
                    }
                    await signOut(auth).catch(() => {});
                } finally {
                    kickingOutRef.current = false;
                }
            },
            () => {}
        );
        return () => unsubRevoked();
    }, [currentUser, isDeviceCenterOnly, deviceInfo.deviceId]);

    // Save verified device with immutable auto-detected specs + Operator Name, Mobile Brand & MAC to central Hospital DB & Admin Notifications
    const trustCurrentDevice = useCallback(async (companyOverride = null, optionsOrUserName = '', legacyMacAddress = '') => {
        const activeUser = currentUser || auth.currentUser;
        if (!activeUser) return null;
        const opts =
            optionsOrUserName && typeof optionsOrUserName === 'object'
                ? optionsOrUserName
                : {
                      userName: String(optionsOrUserName || ''),
                      macAddress: String(legacyMacAddress || ''),
                  };
        const accurateInfo = await detectAccurateDeviceInfo();
        setDeviceInfo(accurateInfo);

        const userDeviceRef = ref(db, `users/${activeUser.uid}/trusted_devices/${accurateInfo.deviceId}`);
        const hospitalDeviceRef = ref(db, `hospital_trusted_devices/${accurateInfo.deviceId}`);
        const notifListRef = ref(db, 'hospital_device_notifications');

        let existingRecord = null;
        try {
            const existingSnap = await get(hospitalDeviceRef);
            if (existingSnap.exists()) {
                existingRecord = existingSnap.val();
            }
        } catch {
            // Ignore read fallback
        }

        const ts = getAccessTimestampInfo();
        const now = ts.iso;
        const activePartner = companyOverride || partnerRef.current;
        const isStaffAdmin = isAdmin2Ref.current;
        const partnerId =
            activePartner?.partnerId ||
            (isStaffAdmin ? `ADMIN-${(activeUser.email || 'NKP').split('@')[0].toUpperCase()}` : 'NKP-USER');
        const partnerName =
            activePartner?.name ||
            (isStaffAdmin ? 'ผู้ดูแลระบบ ร.พ.นครพิงค์' : activeUser.email?.split('@')[0] || 'ผู้ใช้งาน');

        const existingComputer =
            existingRecord?.computerName && !isGenericDeviceLabel(existingRecord.computerName)
                ? String(existingRecord.computerName).trim()
                : '';
        const manualComputerClean = String(opts.computerName || '').trim();
        const detectedClean =
            accurateInfo.computerName && !isGenericDeviceLabel(accurateInfo.computerName)
                ? String(accurateInfo.computerName).trim()
                : '';

        const resolvedComputerName =
            (accurateInfo.computerNameAuto ? detectedClean : '') ||
            (existingComputer && !/^NKP-PC-/i.test(existingComputer) ? existingComputer : '') ||
            manualComputerClean ||
            detectedClean ||
            existingComputer ||
            (accurateInfo.deviceType === 'desktop' ? getAutoFallbackComputerName(accurateInfo.deviceId) : '');

        if (resolvedComputerName && !isGenericDeviceLabel(resolvedComputerName)) {
            saveLockedComputerName(resolvedComputerName);
        }

        const resolvedUserName =
            String(opts.userName || '').trim() ||
            String(accurateInfo.userName || '').trim() ||
            String(existingRecord?.userName || '').trim();
        if (isStaffAdmin) {
            if (!resolvedUserName) {
                throw new Error('กรุณาเลือกชื่อเจ้าหน้าที่ผู้เข้าใช้งาน');
            }
        } else {
            const nameCheck = validateThaiOperatorName(resolvedUserName);
            if (!nameCheck.valid) {
                throw new Error(nameCheck.reason);
            }
        }
        if (resolvedUserName) {
            saveOperatorName(resolvedUserName);
        }

        const manualMacClean = normalizeMacAddress(opts.macAddress || '');
        const autoMacClean = accurateInfo.macAddressAuto ? normalizeMacAddress(accurateInfo.macAddress) : '';
        const resolvedMacAddress =
            autoMacClean ||
            manualMacClean ||
            normalizeMacAddress(accurateInfo.macAddress) ||
            normalizeMacAddress(existingRecord?.macAddress) ||
            '';
        if (resolvedMacAddress) {
            saveLockedMacAddress(resolvedMacAddress);
        }

        const optIp = normalizeIpAddress(opts.ipAddress || '');
        const accIp = normalizeIpAddress(accurateInfo.ipAddress || '');
        const existingIp = normalizeIpAddress(existingRecord?.ipAddress || '');
        const resolvedIpAddress =
            (isPrivateLanIp(optIp) ? optIp : '') ||
            (isPrivateLanIp(accIp) ? accIp : '') ||
            (isPrivateLanIp(existingIp) ? existingIp : '') ||
            optIp ||
            accIp ||
            existingIp ||
            '';
        if (resolvedIpAddress) {
            saveIpAddress(resolvedIpAddress);
        }

        const manualBrandClean = String(opts.deviceBrand || '').trim();
        const isMobileOrTablet = accurateInfo.deviceType !== 'desktop';
        const resolvedDeviceBrand = isMobileOrTablet
            ? (accurateInfo.deviceBrandAuto ? accurateInfo.deviceBrand : '') ||
              manualBrandClean ||
              accurateInfo.deviceBrand ||
              existingRecord?.deviceBrand ||
              'Android'
            : accurateInfo.deviceBrand;
        if (isMobileOrTablet && resolvedDeviceBrand) {
            saveMobileBrand(resolvedDeviceBrand);
        }

        const lockedDeviceName = isMobileOrTablet
            ? resolvedDeviceBrand
            : accurateInfo.accurateDeviceName;

        setDeviceInfo({
            ...accurateInfo,
            deviceBrand: resolvedDeviceBrand,
            accurateDeviceName: lockedDeviceName,
            friendlyName: lockedDeviceName,
            userName: resolvedUserName,
            computerName: resolvedComputerName,
            macAddress: resolvedMacAddress,
            ipAddress: resolvedIpAddress,
        });

        const nextLoginCount = (Number(existingRecord?.loginCount) || 0) + 1;
        const recordPayload = {
            deviceId: accurateInfo.deviceId,
            macAddress: resolvedMacAddress,
            macAddressAuto: Boolean(accurateInfo.macAddressAuto),
            ipAddress: resolvedIpAddress,
            ipAddressAuto: Boolean(accurateInfo.ipAddressAuto),
            userName: resolvedUserName,
            partnerId,
            partnerCompanyId: activePartner?.id || '',
            partnerName,
            accountEmail: activeUser.email || '',
            uid: activeUser.uid,
            deviceType: accurateInfo.deviceType || 'desktop',
            computerName: resolvedComputerName,
            computerNameAuto: Boolean(accurateInfo.computerNameAuto),
            deviceName: lockedDeviceName,
            deviceBrand: resolvedDeviceBrand,
            deviceModel: isMobileOrTablet ? resolvedDeviceBrand : accurateInfo.deviceModel,
            osName: accurateInfo.osName,
            platform: accurateInfo.platform,
            userAgent: accurateInfo.userAgent,
            verified: true,
            locked: true,
            loginCount: nextLoginCount,
            lastLogin: now,
            lastLoginAt: ts.sqlDateTime,
            lastLoginDate: ts.localDate,
            lastLoginTime: ts.localTime,
            lastLoginThai: ts.thaiDateTime,
            lastLoginTimestamp: ts.timestampMs,
            createdAt: existingRecord?.createdAt || now,
            createdAtAt: existingRecord?.createdAtAt || ts.sqlDateTime,
            createdAtThai: existingRecord?.createdAtThai || ts.thaiDateTime,
        };

        const accessLogsRef = ref(db, 'hospital_device_access_logs');

        trustingInFlightRef.current = true;
        try {
            await Promise.all([
                set(userDeviceRef, recordPayload),
                set(hospitalDeviceRef, recordPayload),
                remove(ref(db, `hospital_revoked_devices/${accurateInfo.deviceId}`)).catch(() => {}),
                push(notifListRef, {
                    type: 'device_registered',
                    partnerId,
                    partnerCompanyId: activePartner?.id || '',
                    partnerName,
                    userName: resolvedUserName,
                    accountEmail: activeUser.email || '',
                    uid: activeUser.uid,
                    deviceId: accurateInfo.deviceId,
                    macAddress: resolvedMacAddress,
                    computerName: resolvedComputerName,
                    deviceName: lockedDeviceName,
                    deviceBrand: recordPayload.deviceBrand,
                    deviceModel: recordPayload.deviceModel,
                    osName: recordPayload.osName,
                    accessAt: ts.sqlDateTime,
                    accessDate: ts.localDate,
                    accessTime: ts.localTime,
                    accessThai: ts.thaiDateTime,
                    createdAt: now,
                    timestamp: ts.timestampMs,
                    read: false,
                }),
                push(accessLogsRef, {
                    eventType: 'device_confirmed',
                    partnerId,
                    partnerCompanyId: activePartner?.id || '',
                    partnerName,
                    userName: resolvedUserName,
                    accountEmail: activeUser.email || '',
                    uid: activeUser.uid,
                    deviceId: accurateInfo.deviceId,
                    macAddress: resolvedMacAddress,
                    computerName: resolvedComputerName,
                    deviceName: lockedDeviceName,
                    deviceBrand: recordPayload.deviceBrand,
                    osName: recordPayload.osName,
                    accessAt: ts.sqlDateTime,
                    accessDate: ts.localDate,
                    accessTime: ts.localTime,
                    accessThai: ts.thaiDateTime,
                    accessIso: now,
                    timestamp: ts.timestampMs,
                }),
            ]);
        } finally {
            trustingInFlightRef.current = false;
        }

        lastLoginStampedRef.current = `${activeUser.uid}:${accurateInfo.deviceId}`;
        setIsDeviceVerified(true);
        return recordPayload;
    }, [currentUser]);

    const revokeTrustedDevice = useCallback(
        async (targetDeviceId, targetUid) => {
            if (!currentUser || !targetDeviceId) return;
            const ownerUid = targetUid || currentUser.uid;
            const isSelfSession =
                targetDeviceId === deviceInfo.deviceId &&
                ownerUid === currentUser.uid &&
                !isDeviceCenterOnly;

            const tasks = [
                remove(ref(db, `users/${ownerUid}/trusted_devices/${targetDeviceId}`)).catch(() => {}),
                remove(ref(db, `hospital_trusted_devices/${targetDeviceId}`)).catch(() => {}),
            ];

            if (!isSelfSession) {
                tasks.push(
                    set(ref(db, `hospital_revoked_devices/${targetDeviceId}`), {
                        revokedAt: Date.now(),
                        revokedBy: currentUser.email || '',
                        targetUid: ownerUid,
                    }).catch(() => {})
                );
            }

            await Promise.all(tasks);

            if (isSelfSession) {
                const wasStaff = isAdmin2Ref.current;
                clearStoredPartnerCompany();
                clearOperatorSessionData();
                lastLoginStampedRef.current = '';
                setPartnerCompany(null);
                setIsDeviceVerified(false);
                setDeviceInfo((prev) => ({
                    ...prev,
                    userName: '',
                }));
                try {
                    sessionStorage.setItem('nkp_revoked_redirect', wasStaff ? 'staff' : 'partner');
                } catch {
                    // Ignore storage restriction
                }
                await signOut(auth).catch(() => {});
            }
        },
        [currentUser, deviceInfo.deviceId, isDeviceCenterOnly]
    );

    const subscribeTrustedDevices = useCallback(
        (onList) => {
            if (!currentUser) return () => {};
            const listRef = ref(db, `users/${currentUser.uid}/trusted_devices`);
            return onValue(
                listRef,
                (snap) => {
                    if (!snap.exists()) {
                        onList([]);
                        return;
                    }
                    const val = snap.val() || {};
                    const items = Object.values(val)
                        .filter((item) => item && typeof item === 'object' && item.verified)
                        .sort((a, b) => new Date(b.lastLogin || 0).getTime() - new Date(a.lastLogin || 0).getTime());
                    onList(items);
                },
                () => onList([])
            );
        },
        [currentUser]
    );

    const subscribeHospitalDevices = useCallback(
        (onList) => {
            if (!currentUser) return () => {};
            const listRef = ref(db, 'hospital_trusted_devices');
            return onValue(
                listRef,
                (snap) => {
                    if (!snap.exists()) {
                        onList([]);
                        return;
                    }
                    const val = snap.val() || {};
                    const items = Object.values(val)
                        .filter((item) => item && typeof item === 'object' && item.verified)
                        .sort((a, b) => new Date(b.lastLogin || b.createdAt || 0).getTime() - new Date(a.lastLogin || a.createdAt || 0).getTime());
                    onList(items);
                },
                () => onList([])
            );
        },
        [currentUser]
    );

    const subscribeDeviceNotifications = useCallback(
        (onList) => {
            if (!currentUser) return () => {};
            const listRef = ref(db, 'hospital_device_notifications');
            return onValue(
                listRef,
                (snap) => {
                    if (!snap.exists()) {
                        onList([]);
                        return;
                    }
                    const val = snap.val() || {};
                    const items = Object.entries(val)
                        .filter(([, item]) => item && typeof item === 'object')
                        .map(([key, item]) => ({ id: key, ...item }))
                        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
                        .slice(0, 80);
                    onList(items);
                },
                () => onList([])
            );
        },
        [currentUser]
    );

    const subscribeDeviceAccessLogs = useCallback(
        (onList) => {
            if (!currentUser) return () => {};
            const listRef = ref(db, 'hospital_device_access_logs');
            return onValue(
                listRef,
                (snap) => {
                    if (!snap.exists()) {
                        onList([]);
                        return;
                    }
                    const val = snap.val() || {};
                    const items = Object.entries(val)
                        .filter(([, item]) => item && typeof item === 'object')
                        .map(([key, item]) => ({ id: key, ...item }))
                        .sort((a, b) => (Number(b.timestamp) || new Date(b.accessIso || 0).getTime()) - (Number(a.timestamp) || new Date(a.accessIso || 0).getTime()))
                        .slice(0, 150);
                    onList(items);
                },
                () => onList([])
            );
        },
        [currentUser]
    );

    const markDeviceNotificationRead = useCallback(async (notifId) => {
        if (!notifId) return;
        await update(ref(db, `hospital_device_notifications/${notifId}`), { read: true }).catch(() => {});
    }, []);

    const markAllDeviceNotificationsRead = useCallback(async (notifIds = []) => {
        if (!Array.isArray(notifIds) || notifIds.length === 0) return;
        const patch = {};
        notifIds.forEach((id) => {
            if (id) patch[`${id}/read`] = true;
        });
        await update(ref(db, 'hospital_device_notifications'), patch).catch(() => {});
    }, []);

    const deleteDeviceNotifications = useCallback(async (notifIds = []) => {
        if (!currentUser || !isAdmin_2 || !Array.isArray(notifIds)) return false;
        const validIds = [
            ...new Set(
                notifIds.filter(
                    (id) => typeof id === 'string' && id.trim() !== '' && !/[.#$/[\]]/.test(id)
                )
            ),
        ];
        if (validIds.length === 0) return false;
        const patch = {};
        validIds.forEach((id) => {
            patch[id] = null;
        });
        await update(ref(db, 'hospital_device_notifications'), patch);
        return true;
    }, [currentUser, isAdmin_2]);

    const clearAllDeviceNotifications = useCallback(async () => {
        if (!currentUser || !isAdmin_2) return false;
        await remove(ref(db, 'hospital_device_notifications'));
        return true;
    }, [currentUser, isAdmin_2]);

    const deleteDeviceAccessLogs = useCallback(async (logIds = []) => {
        if (!currentUser || !isAdmin_2 || !Array.isArray(logIds)) return false;
        const validIds = [
            ...new Set(
                logIds.filter(
                    (id) => typeof id === 'string' && id.trim() !== '' && !/[.#$/[\]]/.test(id)
                )
            ),
        ];
        if (validIds.length === 0) return false;
        const patch = {};
        validIds.forEach((id) => {
            patch[id] = null;
        });
        await update(ref(db, 'hospital_device_access_logs'), patch);
        return true;
    }, [currentUser, isAdmin_2]);

    const clearAllDeviceAccessLogs = useCallback(async () => {
        if (!currentUser || !isAdmin_2) return false;
        await remove(ref(db, 'hospital_device_access_logs'));
        return true;
    }, [currentUser, isAdmin_2]);

    const isUserRole = Boolean(currentUser && !isAdmin_2 && !isDeviceCenterOnly);

    const value = {
        currentUser,
        isAdmin,
        isAdmin_2,
        isDeviceCenterOnly,
        isUserRole,
        partnerCompany,
        selectPartnerCompany,
        login,
        logout,
        resetCurrentDeviceVerification,
        resetPassword,
        deviceInfo,
        isDeviceVerified,
        deviceLoading,
        deviceError,
        trustCurrentDevice,
        revokeTrustedDevice,
        subscribeTrustedDevices,
        subscribeHospitalDevices,
        subscribeDeviceNotifications,
        subscribeDeviceAccessLogs,
        markDeviceNotificationRead,
        markAllDeviceNotificationsRead,
        deleteDeviceNotifications,
        clearAllDeviceNotifications,
        deleteDeviceAccessLogs,
        clearAllDeviceAccessLogs,
    };

    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
}
