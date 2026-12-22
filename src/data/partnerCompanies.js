import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ref, onValue, set, remove } from 'firebase/database';
import { auth, db } from '../firebase';

export const PARTNER_STORAGE_KEY = 'nkp_selected_partner_company';
export const PARTNER_CACHE_KEY = 'nkp_cached_firebase_partners_v1';
export const PARTNER_DB_PATH = 'hospital_partner_companies';

export const PARTNER_THEME_PRESETS = [
  {
    id: 'blue',
    label: 'น้ำเงิน',
    swatch: '#2563eb',
    gradient: 'linear-gradient(160deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
    shadow: 'rgba(37, 99, 235, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#1d4ed8',
  },
  {
    id: 'emerald',
    label: 'เขียว',
    swatch: '#059669',
    gradient: 'linear-gradient(160deg, #10b981 0%, #059669 55%, #065f46 100%)',
    shadow: 'rgba(5, 150, 105, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#059669',
  },
  {
    id: 'purple',
    label: 'ม่วง',
    swatch: '#7c3aed',
    gradient: 'linear-gradient(160deg, #9333ea 0%, #7c3aed 55%, #4c1d95 100%)',
    shadow: 'rgba(124, 58, 237, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#7c3aed',
  },
  {
    id: 'orange',
    label: 'ส้ม',
    swatch: '#ea580c',
    gradient: 'linear-gradient(160deg, #f97316 0%, #ea580c 55%, #9a3412 100%)',
    shadow: 'rgba(234, 88, 12, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#ea580c',
  },
  {
    id: 'rose',
    label: 'แดง',
    swatch: '#e11d48',
    gradient: 'linear-gradient(160deg, #f43f5e 0%, #e11d48 55%, #9f1239 100%)',
    shadow: 'rgba(225, 29, 72, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#e11d48',
  },
  {
    id: 'cyan',
    label: 'ฟ้าคราม',
    swatch: '#0891b2',
    gradient: 'linear-gradient(160deg, #06b6d4 0%, #0891b2 55%, #155e75 100%)',
    shadow: 'rgba(8, 145, 178, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#0891b2',
  },
  {
    id: 'amber',
    label: 'ทอง',
    swatch: '#d97706',
    gradient: 'linear-gradient(160deg, #f59e0b 0%, #d97706 55%, #92400e 100%)',
    shadow: 'rgba(217, 119, 6, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#d97706',
  },
  {
    id: 'indigo',
    label: 'ครามเข้ม',
    swatch: '#4f46e5',
    gradient: 'linear-gradient(160deg, #6366f1 0%, #4f46e5 55%, #312e81 100%)',
    shadow: 'rgba(79, 70, 229, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#4f46e5',
  },
];

export const PARTNER_COMPANIES = [
  {
    id: 'chichang',
    partnerId: 'NKP-ID01',
    name: 'บริษัทชิชางคอมพิวเตอร์',
    shortTag: 'CHI CHANG',
    subTag: 'COMPUTER',
    gradient: 'linear-gradient(160deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
    shadow: 'rgba(37, 99, 235, 0.38)',
    emblemBg: '#09090b',
    emblemText: '#ffffff',
    emblemType: 'chichang',
  },
  {
    id: 'canon',
    partnerId: 'NKP-ID02',
    name: 'บริษัท Canon',
    shortTag: 'Canon',
    subTag: 'AUTHORIZED',
    gradient: 'linear-gradient(160deg, #ef4444 0%, #dc2626 55%, #991b1b 100%)',
    shadow: 'rgba(220, 38, 38, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#dc2626',
    emblemType: 'canon',
  },
  {
    id: 'medica',
    partnerId: 'NKP-ID03',
    name: 'บริษัทเมดิกา',
    shortTag: 'M',
    subTag: 'MEDICA PACKING CO.,LTD.',
    gradient: 'linear-gradient(160deg, #10b981 0%, #059669 55%, #065f46 100%)',
    shadow: 'rgba(5, 150, 105, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#b45309',
    emblemType: 'medica',
  },
  {
    id: 'others',
    partnerId: 'NKP-ID04',
    name: 'บริษัท อื่นๆ',
    shortTag: 'OTHERS',
    subTag: 'คู่ค้ารายย่อย',
    gradient: 'linear-gradient(160deg, #64748b 0%, #475569 55%, #334155 100%)',
    shadow: 'rgba(71, 85, 105, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#334155',
    emblemType: 'others',
  },
  {
    id: 'goodspeed',
    partnerId: 'NKP-ID05',
    name: 'บริษัท Goodspeed Computer',
    shortTag: 'GOODSPEED',
    subTag: 'COMPUTER',
    gradient: 'linear-gradient(160deg, #6366f1 0%, #4f46e5 55%, #3730a3 100%)',
    shadow: 'rgba(79, 70, 229, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#4f46e5',
    emblemType: 'goodspeed',
  },
  {
    id: 'northern',
    partnerId: 'NKP-ID06',
    name: 'บริษัทนอร์ทเทิร์น',
    shortTag: 'NORTHERN',
    subTag: 'SYSTEMS',
    gradient: 'linear-gradient(160deg, #a855f7 0%, #9333ea 55%, #6b21a8 100%)',
    shadow: 'rgba(147, 51, 234, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#7e22ce',
    emblemType: 'northern',
  },
  {
    id: 'simmaster',
    partnerId: 'NKP-ID07',
    name: 'บริษัทซิมมาสเตอร์',
    shortTag: 'SIM',
    subTag: 'MASTER',
    gradient: 'linear-gradient(160deg, #06b6d4 0%, #0891b2 55%, #155e75 100%)',
    shadow: 'rgba(8, 145, 178, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#0891b2',
    emblemType: 'simmaster',
  },
  {
    id: 'isan',
    partnerId: 'NKP-ID08',
    name: 'บริษัท ISAN',
    shortTag: 'ISAN',
    subTag: 'COMPUTER',
    gradient: 'linear-gradient(160deg, #f59e0b 0%, #d97706 55%, #92400e 100%)',
    shadow: 'rgba(217, 119, 6, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#d97706',
    emblemType: 'isan',
  },
  {
    id: 'atp',
    partnerId: 'NKP-ID09',
    name: 'บริษัท ATP',
    shortTag: 'ATP',
    subTag: 'TECHNOLOGY',
    gradient: 'linear-gradient(160deg, #14b8a6 0%, #0d9488 55%, #115e59 100%)',
    shadow: 'rgba(13, 148, 136, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#0d9488',
    emblemType: 'atp',
  },
  {
    id: 'supatchar',
    partnerId: 'NKP-ID10',
    name: 'ร้านสุพัชรเซอร์วิส',
    shortTag: 'SUPATCHAR',
    subTag: 'SERVICE',
    gradient: 'linear-gradient(160deg, #f97316 0%, #ea580c 55%, #9a3412 100%)',
    shadow: 'rgba(234, 88, 12, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#ea580c',
    emblemType: 'supatchar',
  },
  {
    id: 'tns',
    partnerId: 'NKP-ID11',
    name: 'บริษัท TNS',
    shortTag: 'TNS',
    subTag: 'TELECOM NETWORK',
    gradient: 'linear-gradient(160deg, #334155 0%, #1e3a5f 55%, #0f172a 100%)',
    shadow: 'rgba(30, 58, 95, 0.42)',
    emblemBg: '#ffffff',
    emblemText: '#0369a1',
    emblemType: 'tns',
  },
  {
    id: 'gnet',
    partnerId: 'NKP-ID12',
    name: 'บริษัทจีเน็ต',
    shortTag: 'G-NET',
    subTag: 'SYSTEMS & NETWORK',
    gradient: 'linear-gradient(160deg, #22c55e 0%, #16a34a 55%, #14532d 100%)',
    shadow: 'rgba(22, 163, 74, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#16a34a',
    emblemType: 'gnet',
  },
  {
    id: 'denchai',
    partnerId: 'NKP-ID13',
    name: 'บริษัทเด่นชัย',
    shortTag: 'DENCHAI',
    subTag: 'TRADING',
    gradient: 'linear-gradient(160deg, #f43f5e 0%, #e11d48 55%, #9f1239 100%)',
    shadow: 'rgba(225, 29, 72, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#e11d48',
    emblemType: 'denchai',
  },
  {
    id: 'gotit',
    partnerId: 'NKP-ID14',
    name: 'บริษัทก็อท อิท โซลูชั่นส์',
    shortTag: 'GOT IT',
    subTag: 'SOLUTIONS',
    gradient: 'linear-gradient(160deg, #9333ea 0%, #7e22ce 55%, #4c1d95 100%)',
    shadow: 'rgba(126, 34, 206, 0.38)',
    emblemBg: '#ffffff',
    emblemText: '#7e22ce',
    emblemType: 'gotit',
  },
];

export const DEFAULT_PARTNER_COMPANIES = PARTNER_COMPANIES;

function readCachedCustomPartners() {
  try {
    const raw = localStorage.getItem(PARTNER_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => c && c.id && c.name) : [];
  } catch {
    return [];
  }
}

function writeCachedCustomPartners(list) {
  try {
    localStorage.setItem(PARTNER_CACHE_KEY, JSON.stringify(list || []));
  } catch {
    // Ignore storage error
  }
}

function normalizeCustomPartnerRecord(key, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;
  const theme =
    PARTNER_THEME_PRESETS.find((t) => t.id === raw.themeId) ||
    PARTNER_THEME_PRESETS[0];
  const partnerId = String(raw.partnerId || '').trim().toUpperCase() || 'NKP-ID';
  const shortTag =
    String(raw.shortTag || '').trim() ||
    deriveShortTagFromName(name);
  const subTag = String(raw.subTag || '').trim() || 'PARTNER';

  return {
    id: String(raw.id || key).trim(),
    partnerId,
    name,
    shortTag,
    subTag,
    themeId: theme.id,
    gradient: raw.gradient || theme.gradient,
    shadow: raw.shadow || theme.shadow,
    emblemBg: raw.emblemBg || theme.emblemBg,
    emblemText: raw.emblemText || theme.emblemText,
    emblemType: raw.emblemType || 'custom',
    isCustom: true,
    createdAt: raw.createdAt || '',
    createdBy: raw.createdBy || '',
    timestamp: Number(raw.timestamp) || 0,
  };
}

export function deriveShortTagFromName(name) {
  const clean = String(name || '')
    .replace(/^(บริษัท|ห้างหุ้นส่วนจำกัด|หจก\.?|ร้าน)\s*/i, '')
    .replace(/\s*(จำกัด(\s*\(มหาชน\))?|co\.?,?\s*ltd\.?)$/i, '')
    .trim();
  if (!clean) return 'PARTNER';
  const asciiWords = clean.match(/[A-Za-z0-9&-]+/g);
  if (asciiWords && asciiWords.length > 0) {
    return asciiWords.slice(0, 2).join(' ').slice(0, 12).toUpperCase();
  }
  return clean.slice(0, 10);
}

export function extractPartnerNumber(partnerId) {
  const match = String(partnerId || '').match(/(\d+)\s*$/);
  return match ? parseInt(match[1], 10) : 0;
}

export function getNextPartnerId(companies = PARTNER_COMPANIES) {
  const maxNum = companies.reduce((max, comp) => {
    const n = extractPartnerNumber(comp?.partnerId);
    return n > max ? n : max;
  }, 14);
  const next = maxNum + 1;
  return `NKP-ID${String(next).padStart(2, '0')}`;
}

export function mergePartnerCompanies(customList = []) {
  const byId = new Map();
  DEFAULT_PARTNER_COMPANIES.forEach((comp) => {
    byId.set(comp.id, { ...comp, isCustom: false });
  });
  const sortedCustom = [...customList].sort((a, b) => {
    const numDiff = extractPartnerNumber(a.partnerId) - extractPartnerNumber(b.partnerId);
    if (numDiff !== 0) return numDiff;
    return (a.timestamp || 0) - (b.timestamp || 0);
  });
  sortedCustom.forEach((comp) => {
    if (comp?.id) {
      byId.set(comp.id, { ...comp, isCustom: true });
    }
  });
  return Array.from(byId.values());
}

function buildSafePartnerKey(partnerId, name) {
  const baseId = String(partnerId || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const asciiSlug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  const suffix = Math.random().toString(36).slice(2, 6);
  return [baseId || 'partner', asciiSlug, suffix].filter(Boolean).join('_');
}

export async function addFirebasePartnerCompany(input, meta = {}) {
  const name = String(input?.name || '').trim();
  if (!name) {
    throw new Error('กรุณากรอกชื่อบริษัทคู่ค้า');
  }

  const existing = Array.isArray(meta.existingCompanies)
    ? meta.existingCompanies
    : mergePartnerCompanies(readCachedCustomPartners());

  const partnerId = (String(input?.partnerId || '').trim() || getNextPartnerId(existing)).toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(partnerId)) {
    throw new Error('รหัสบริษัทคู่ค้าต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือขีด (-) ความยาว 3–24 ตัว');
  }

  const normalizedName = name.toLowerCase().replace(/\s+/g, ' ');
  const duplicateName = existing.find(
    (c) => String(c.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === normalizedName
  );
  if (duplicateName) {
    throw new Error(`มีชื่อบริษัท "${duplicateName.name}" (${duplicateName.partnerId}) อยู่ในระบบแล้ว`);
  }

  const duplicateId = existing.find(
    (c) => String(c.partnerId || '').trim().toUpperCase() === partnerId
  );
  if (duplicateId) {
    throw new Error(`รหัส ${partnerId} ถูกใช้งานแล้วโดย ${duplicateId.name}`);
  }

  const theme =
    PARTNER_THEME_PRESETS.find((t) => t.id === input?.themeId) ||
    PARTNER_THEME_PRESETS[existing.length % PARTNER_THEME_PRESETS.length];
  const shortTag = (String(input?.shortTag || '').trim() || deriveShortTagFromName(name)).slice(0, 16);
  const subTag = (String(input?.subTag || '').trim() || 'PARTNER').slice(0, 24);
  const id = buildSafePartnerKey(partnerId, name);
  const now = Date.now();

  const record = {
    id,
    partnerId,
    name,
    shortTag,
    subTag,
    themeId: theme.id,
    gradient: theme.gradient,
    shadow: theme.shadow,
    emblemBg: theme.emblemBg,
    emblemText: theme.emblemText,
    emblemType: 'custom',
    isCustom: true,
    createdAt: new Date(now).toISOString(),
    createdBy: String(meta.createdBy || auth.currentUser?.email || '').trim(),
    timestamp: now,
  };

  await set(ref(db, `${PARTNER_DB_PATH}/${id}`), record);

  // Optimistically update local cache immediately
  const nextCustom = [...readCachedCustomPartners().filter((c) => c.id !== id), record];
  writeCachedCustomPartners(nextCustom);

  return record;
}

export async function deleteFirebasePartnerCompany(companyId) {
  const safeId = String(companyId || '').trim();
  if (!safeId || /[.#$/[\]]/.test(safeId)) {
    throw new Error('ไม่พบรหัสบริษัทคู่ค้าที่ต้องการลบ');
  }
  if (DEFAULT_PARTNER_COMPANIES.some((c) => c.id === safeId)) {
    throw new Error('ไม่สามารถลบบริษัทคู่ค้าค่าเริ่มต้นของระบบได้');
  }
  await remove(ref(db, `${PARTNER_DB_PATH}/${safeId}`));
  const nextCustom = readCachedCustomPartners().filter((c) => c.id !== safeId);
  writeCachedCustomPartners(nextCustom);
  return true;
}

// Shared module-level Firebase store so all components share a single RTDB subscription
let sharedCustomPartners = readCachedCustomPartners();
let sharedMergedPartners = mergePartnerCompanies(sharedCustomPartners);
const partnerSubscribers = new Set();
let activeDbUnsub = null;
let activeAuthUnsub = null;

function notifyPartnerSubscribers() {
  sharedMergedPartners = mergePartnerCompanies(sharedCustomPartners);
  partnerSubscribers.forEach((fn) => {
    try {
      fn(sharedMergedPartners);
    } catch {
      // Ignore subscriber error
    }
  });
}

function attachPartnerDbListener() {
  if (activeDbUnsub) {
    activeDbUnsub();
    activeDbUnsub = null;
  }
  try {
    activeDbUnsub = onValue(
      ref(db, PARTNER_DB_PATH),
      (snapshot) => {
        const val = snapshot.exists() ? snapshot.val() : null;
        const list = val && typeof val === 'object'
          ? Object.entries(val)
              .map(([k, v]) => normalizeCustomPartnerRecord(k, v))
              .filter(Boolean)
          : [];
        sharedCustomPartners = list;
        writeCachedCustomPartners(list);
        notifyPartnerSubscribers();
      },
      () => {
        // Permission denied before login (if rules not yet deployed publicly) -> keep cached list until auth changes
      }
    );
  } catch {
    // Ignore init errors
  }
}

export function subscribePartnerCompanies(listener) {
  partnerSubscribers.add(listener);
  listener(sharedMergedPartners);

  if (partnerSubscribers.size === 1) {
    attachPartnerDbListener();
    activeAuthUnsub = onAuthStateChanged(auth, () => {
      attachPartnerDbListener();
    });
  }

  return () => {
    partnerSubscribers.delete(listener);
    if (partnerSubscribers.size === 0) {
      if (activeDbUnsub) {
        activeDbUnsub();
        activeDbUnsub = null;
      }
      if (activeAuthUnsub) {
        activeAuthUnsub();
        activeAuthUnsub = null;
      }
    }
  };
}

export function usePartnerCompanies() {
  const [companies, setCompanies] = useState(() => sharedMergedPartners);

  useEffect(() => {
    return subscribePartnerCompanies(setCompanies);
  }, []);

  return companies;
}

export function getStoredPartnerCompany() {
  try {
    const raw = localStorage.getItem(PARTNER_STORAGE_KEY) || sessionStorage.getItem(PARTNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const allKnown = mergePartnerCompanies(readCachedCustomPartners());
    return allKnown.find((c) => c.id === parsed?.id) || parsed || null;
  } catch {
    return null;
  }
}

export function setStoredPartnerCompany(company) {
  try {
    if (company) {
      const json = JSON.stringify(company);
      localStorage.setItem(PARTNER_STORAGE_KEY, json);
      sessionStorage.setItem(PARTNER_STORAGE_KEY, json);
    } else {
      localStorage.removeItem(PARTNER_STORAGE_KEY);
      sessionStorage.removeItem(PARTNER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export function clearStoredPartnerCompany() {
  try {
    localStorage.removeItem(PARTNER_STORAGE_KEY);
    sessionStorage.removeItem(PARTNER_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}
