/**
 * Helpers for persistent per-device identification, Computer Name (FQDN), and accurate OS/Model detection.
 */

const DEVICE_ID_STORAGE_KEY = 'app_device_id';
const COMPUTER_NAME_STORAGE_KEY = 'app_computer_name';
const MAC_ADDRESS_STORAGE_KEY = 'app_device_mac';
const IP_ADDRESS_STORAGE_KEY = 'app_device_ip';
const OPERATOR_NAME_STORAGE_KEY = 'app_operator_name';
const MOBILE_BRAND_STORAGE_KEY = 'app_mobile_brand';
const OPERATOR_BLOCK_UNTIL_KEY = 'app_operator_block_until';
const OPERATOR_STRIKES_KEY = 'app_operator_strikes';
export const OPERATOR_BLOCK_DURATION_MS = 5 * 60 * 1000;
export const OPERATOR_MAX_STRIKES = 3;

export const MOBILE_PHONE_BRANDS = [
  'Apple',
  'Samsung',
  'Xiaomi',
  'OPPO',
  'vivo',
  'realme',
  'HUAWEI',
  'HONOR',
  'OnePlus',
  'Nothing',
  'Sony',
  'ASUS',
  'ZTE',
  'Infinix',
  'Nokia',
];

const THAI_SHORT_MONTHS = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

/**
 * Returns formatted access date/time in Asia/Bangkok (UTC+7) + ISO & SQL formats
 * ready for display and direct storage into Hospital DB / Firebase RTDB.
 */
export function getAccessTimestampInfo(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const iso = safeDate.toISOString();
  const timestampMs = safeDate.getTime();

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(safeDate);

    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }

    const year = map.year || String(safeDate.getFullYear());
    const month = map.month || String(safeDate.getMonth() + 1).padStart(2, '0');
    const day = map.day || String(safeDate.getDate()).padStart(2, '0');
    const hour = map.hour === '24' ? '00' : (map.hour || String(safeDate.getHours()).padStart(2, '0'));
    const minute = map.minute || String(safeDate.getMinutes()).padStart(2, '0');
    const second = map.second || String(safeDate.getSeconds()).padStart(2, '0');

    const localDate = `${year}-${month}-${day}`;
    const localTime = `${hour}:${minute}:${second}`;
    const sqlDateTime = `${localDate} ${localTime}`;
    const monthIdx = Math.max(0, Math.min(11, parseInt(month, 10) - 1));
    const beYear = parseInt(year, 10) + 543;
    const thaiDateTime = `${parseInt(day, 10)} ${THAI_SHORT_MONTHS[monthIdx]} ${beYear} • ${localTime} น.`;

    return {
      iso,
      timestampMs,
      localDate,
      localTime,
      sqlDateTime,
      thaiDateTime,
    };
  } catch {
    const pad = (n) => String(n).padStart(2, '0');
    const localDate = `${safeDate.getFullYear()}-${pad(safeDate.getMonth() + 1)}-${pad(safeDate.getDate())}`;
    const localTime = `${pad(safeDate.getHours())}:${pad(safeDate.getMinutes())}:${pad(safeDate.getSeconds())}`;
    const beYear = safeDate.getFullYear() + 543;
    return {
      iso,
      timestampMs,
      localDate,
      localTime,
      sqlDateTime: `${localDate} ${localTime}`,
      thaiDateTime: `${safeDate.getDate()} ${THAI_SHORT_MONTHS[safeDate.getMonth()]} ${beYear} • ${localTime} น.`,
    };
  }
}

function generateUuidFallback() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatMacInput(value = '') {
  const hex = String(value || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase().slice(0, 12);
  const parts = hex.match(/.{1,2}/g);
  return parts ? parts.join('-') : '';
}

export function normalizeMacAddress(value = '') {
  const raw = String(value || '').trim();
  const formatted = /^[0-9a-fA-F]{12}$/.test(raw) ? formatMacInput(raw) : raw.replace(/:/g, '-').toUpperCase();
  if (!/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(formatted)) return '';
  if (formatted === '00-00-00-00-00-00' || formatted === 'FF-FF-FF-FF-FF-FF') return '';
  return formatted;
}

export function getSavedMacAddress() {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = normalizeMacAddress(params.get('mac') || params.get('macAddress') || '');
      if (fromUrl) {
        localStorage.setItem(MAC_ADDRESS_STORAGE_KEY, fromUrl);
        return fromUrl;
      }
    }
    const stored = normalizeMacAddress(localStorage.getItem(MAC_ADDRESS_STORAGE_KEY) || '');
    return stored;
  } catch {
    return '';
  }
}

export function saveLockedMacAddress(mac) {
  const clean = normalizeMacAddress(mac);
  if (!clean) return;
  try {
    localStorage.setItem(MAC_ADDRESS_STORAGE_KEY, clean);
  } catch {
    // Ignore storage restriction
  }
}

export function getSavedOperatorName() {
  try {
    return (localStorage.getItem(OPERATOR_NAME_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveOperatorName(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  try {
    localStorage.setItem(OPERATOR_NAME_STORAGE_KEY, clean);
  } catch {
    // Ignore storage restriction
  }
}

export function clearOperatorSessionData() {
  try {
    localStorage.removeItem(OPERATOR_NAME_STORAGE_KEY);
    localStorage.removeItem(MOBILE_BRAND_STORAGE_KEY);
  } catch {
    // Ignore storage restriction
  }
}

const THAI_KEYBOARD_SEQUENCES = [
  'ๆไำพะัีรนยบล',
  'ฟหกดเ่าสวง',
  'ผปแอิืทมใฝ',
  'ภถุึคตจขช',
  'ฤฆฏโฌ็๋ษศซ',
  'ณฯญฐฅ',
];

/**
 * Strictly validates that an operator name is genuine Thai text (not English, numbers, symbols, or keyboard gibberish).
 */
export function validateThaiOperatorName(rawName = '') {
  const normalized = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { valid: false, reason: 'กรุณากรอกชื่อผู้ใช้งานเป็นภาษาไทย *', isGibberish: false };
  }

  // Only Thai characters (\u0E01-\u0E4E) and spaces allowed
  if (!/^[\u0E01-\u0E4E ]+$/.test(normalized)) {
    return {
      valid: false,
      reason: 'ชื่อผู้ใช้งานต้องใช้ชื่อภาษาไทยเท่านั้น (ห้ามภาษาอังกฤษ ตัวเลข หรือสัญลักษณ์)',
      isGibberish: true,
    };
  }

  const compact = normalized.replace(/\s+/g, '');
  // Must have at least 2 Thai characters and at least 1 Thai consonant (ก-ฮ)
  const consonants = normalized.match(/[\u0E01-\u0E2E]/g) || [];
  if (compact.length < 2 || consonants.length < 1) {
    return {
      valid: false,
      reason: 'กรุณาระบุชื่อผู้ใช้งานภาษาไทยให้ถูกต้อง (อย่างน้อย 2 ตัวอักษร)',
      isGibberish: true,
    };
  }
  if (compact.length > 60) {
    return { valid: false, reason: 'ชื่อผู้ใช้งานยาวเกินไป (ไม่เกิน 60 ตัวอักษร)', isGibberish: true };
  }

  // Reject 3+ consecutive identical characters (e.g., กกก, ฟฟฟ, าาา)
  if (/(.)\1{2,}/.test(compact)) {
    return {
      valid: false,
      reason: 'ตรวจพบการพิมพ์ตัวอักษรซ้ำผิดปกติ กรุณากรอกชื่อจริงภาษาไทย',
      isGibberish: true,
    };
  }

  // Reject repeated 2-3 char syllable spam (e.g., กากากา, ฟหฟหฟห)
  if (/(.{2,3})\1{2,}/.test(compact)) {
    return {
      valid: false,
      reason: 'ตรวจพบการพิมพ์ข้อความซ้ำผิดปกติ กรุณากรอกชื่อจริงภาษาไทย',
      isGibberish: true,
    };
  }

  // Reject consecutive tone marks or combining vowels
  if (/[\u0E48-\u0E4C]{2,}/.test(compact) || /[\u0E31\u0E34-\u0E3A]{2,}/.test(compact)) {
    return {
      valid: false,
      reason: 'รูปแบบสระหรือวรรณยุกต์ภาษาไทยไม่ถูกต้อง กรุณากรอกชื่อจริง',
      isGibberish: true,
    };
  }

  // Reject words starting with combining vowels, tone marks, or punctuation signs (ๆ ฯ ะ า ำ)
  const words = normalized.split(' ');
  if (words.length > 4) {
    return { valid: false, reason: 'รูปแบบชื่อ-นามสกุลไม่ถูกต้อง', isGibberish: true };
  }
  for (const w of words) {
    if (!w || /^[\u0E30-\u0E3A\u0E45-\u0E4E]/.test(w)) {
      return {
        valid: false,
        reason: 'คำขึ้นต้นด้วยสระตามหรือวรรณยุกต์ไม่ถูกต้อง กรุณากรอกชื่อจริงภาษาไทย',
        isGibberish: true,
      };
    }
    const wConsonants = w.match(/[\u0E01-\u0E2E]/g) || [];
    if (wConsonants.length < 1) {
      return { valid: false, reason: 'กรุณากรอกชื่อ-นามสกุลภาษาไทยให้ถูกต้อง', isGibberish: true };
    }
  }

  // Reject Thai Kedmanee keyboard mashing (3+ adjacent keys in forward or reverse order)
  for (const row of THAI_KEYBOARD_SEQUENCES) {
    const rev = row.split('').reverse().join('');
    for (let i = 0; i <= row.length - 3; i += 1) {
      const seq = row.slice(i, i + 3);
      const revSeq = rev.slice(i, i + 3);
      if (compact.includes(seq) || compact.includes(revSeq)) {
        return {
          valid: false,
          reason: 'ตรวจพบการพิมพ์อักษรเรียงติดกันแบบสุ่ม (ใส่มั่ว) กรุณากรอกชื่อจริงภาษาไทย',
          isGibberish: true,
        };
      }
    }
  }

  return { valid: true, cleanName: normalized, isGibberish: false };
}

/**
 * Validates split Thai first name and last name fields separately, returning combined "ชื่อ นามสกุล".
 */
export function validateThaiFullNameParts(rawFirstName = '', rawLastName = '') {
  const firstRaw = String(rawFirstName || '').trim();
  const lastRaw = String(rawLastName || '').trim();

  if (!firstRaw) {
    return {
      valid: false,
      field: 'first',
      reason: 'กรุณากรอก "ชื่อ" ภาษาไทย *',
      isGibberish: false,
    };
  }
  const firstCheck = validateThaiOperatorName(firstRaw);
  if (!firstCheck.valid) {
    return {
      valid: false,
      field: 'first',
      reason: `ช่องชื่อ: ${firstCheck.reason}`,
      isGibberish: firstCheck.isGibberish,
    };
  }

  if (!lastRaw) {
    return {
      valid: false,
      field: 'last',
      reason: 'กรุณากรอก "นามสกุล" ภาษาไทย *',
      isGibberish: false,
    };
  }
  const lastCheck = validateThaiOperatorName(lastRaw);
  if (!lastCheck.valid) {
    return {
      valid: false,
      field: 'last',
      reason: `ช่องนามสกุล: ${lastCheck.reason}`,
      isGibberish: lastCheck.isGibberish,
    };
  }

  return {
    valid: true,
    firstName: firstCheck.cleanName,
    lastName: lastCheck.cleanName,
    cleanName: `${firstCheck.cleanName} ${lastCheck.cleanName}`,
    isGibberish: false,
  };
}

const THAI_GIVEN_NAME_SUFFIX_RE =
  /^(วุฒิ|พงศ์|พงษ์|ศักดิ์|พร|วัฒน์|กานต์|ทกานต์|ริน|มาศ|รีย์|ชัย|ชาติ|พล|กร|พจน์|กิจ|เดช|นันท์|รัตน์|วรรณ|ทิพย์|สุดา|ณี|ลดา|กมล|ธิดา|สินี|วิทย์|ภัทร|พิชญ์|นนท์|ภูมิ|ภพ|ชา|จา)$/;

/**
 * Automatically inserts a clean space between Thai first name and surname
 * when typed continuously without a space, while preserving any explicit space the user typed.
 */
export function autoFormatThaiFullName(raw = '') {
  let text = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!text) return '';

  // Handle "นาย สมชายใจดี" where only the prefix was separated
  const prefixWithSpace = text.match(/^(นางสาว|นาย|นาง|คุณ)\s+([^\s]+)$/);
  if (prefixWithSpace) {
    const splitRest = autoFormatThaiFullName(prefixWithSpace[2]);
    return `${prefixWithSpace[1]}${splitRest}`;
  }

  // Respect user's explicit space between first name and surname
  if (text.includes(' ')) {
    return text;
  }

  // Extract optional Thai title prefix (pure Thai characters)
  let prefix = '';
  const pm = text.match(/^(นางสาว|นาย|นาง|คุณ)/);
  if (pm) {
    prefix = pm[1];
    text = text.slice(prefix.length);
  }

  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') {
    return prefix + text;
  }

  try {
    const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
    const segs = [...segmenter.segment(text)].map((s) => s.segment).filter(Boolean);
    if (segs.length < 2) {
      return prefix + text;
    }

    // Avoid splitting a standalone compound first name (e.g. "ณัฐวุฒิ")
    if (segs.length === 2 && segs[0].length <= 4 && THAI_GIVEN_NAME_SUFFIX_RE.test(segs[1])) {
      return prefix + text;
    }

    let first = segs[0];
    let i = 1;
    while (i < segs.length - 1) {
      const cur = segs[i];
      const restLen = segs.slice(i + 1).join('').length;
      if (/^[\u0E30-\u0E3A\u0E47-\u0E4E]/.test(cur)) {
        first += cur;
        i += 1;
        continue;
      }
      if (restLen >= 4 && first.length <= 6 && THAI_GIVEN_NAME_SUFFIX_RE.test(cur)) {
        first += cur;
        i += 1;
        continue;
      }
      if (restLen >= 5 && first.length <= 3) {
        first += cur;
        i += 1;
        continue;
      }
      break;
    }

    const last = segs.slice(i).join('');
    if (first.length < 2 || last.length < 2) {
      return prefix + text;
    }
    return `${prefix}${first} ${last}`;
  } catch {
    return prefix + text;
  }
}

/**
 * Validates a single-field Thai full name ("ชื่อ นามสกุล"), auto-spacing continuous input before checking.
 */
export function validateThaiFullNameSingle(rawFullName = '') {
  const formatted = autoFormatThaiFullName(rawFullName);
  if (!formatted) {
    return {
      valid: false,
      field: 'full',
      reason: 'กรุณากรอก "ชื่อ-นามสกุล" ภาษาไทย *',
      isGibberish: false,
      formatted: '',
    };
  }

  const parts = formatted.split(' ').filter(Boolean);
  if (parts.length < 2) {
    const singleCheck = validateThaiOperatorName(parts[0] || formatted);
    if (!singleCheck.valid) {
      return {
        valid: false,
        field: 'full',
        reason: singleCheck.reason,
        isGibberish: singleCheck.isGibberish,
        formatted,
      };
    }
    return {
      valid: false,
      field: 'full',
      reason: 'กรุณากรอกทั้ง "ชื่อ" และ "นามสกุล" ภาษาไทยให้ครบถ้วน *',
      isGibberish: false,
      formatted,
    };
  }

  const firstPart = parts[0];
  const lastPart = parts.slice(1).join(' ');
  const check = validateThaiFullNameParts(firstPart, lastPart);
  return {
    ...check,
    formatted,
  };
}

export function getOperatorBlockState() {
  try {
    const until = Number(localStorage.getItem(OPERATOR_BLOCK_UNTIL_KEY) || '0');
    const now = Date.now();
    if (until > now) {
      return {
        blocked: true,
        until,
        remainingMs: until - now,
        strikes: Number(localStorage.getItem(OPERATOR_STRIKES_KEY) || '0'),
      };
    }
    if (until > 0 && until <= now) {
      localStorage.removeItem(OPERATOR_BLOCK_UNTIL_KEY);
      localStorage.removeItem(OPERATOR_STRIKES_KEY);
    }
    return {
      blocked: false,
      until: 0,
      remainingMs: 0,
      strikes: Number(localStorage.getItem(OPERATOR_STRIKES_KEY) || '0'),
    };
  } catch {
    return { blocked: false, until: 0, remainingMs: 0, strikes: 0 };
  }
}

export function recordInvalidOperatorAttempt() {
  try {
    const current = getOperatorBlockState();
    if (current.blocked) return current;
    const nextStrikes = (current.strikes || 0) + 1;
    if (nextStrikes >= OPERATOR_MAX_STRIKES) {
      const until = Date.now() + OPERATOR_BLOCK_DURATION_MS;
      localStorage.setItem(OPERATOR_BLOCK_UNTIL_KEY, String(until));
      localStorage.setItem(OPERATOR_STRIKES_KEY, String(nextStrikes));
      return {
        blocked: true,
        until,
        remainingMs: OPERATOR_BLOCK_DURATION_MS,
        strikes: nextStrikes,
      };
    }
    localStorage.setItem(OPERATOR_STRIKES_KEY, String(nextStrikes));
    return {
      blocked: false,
      until: 0,
      remainingMs: 0,
      strikes: nextStrikes,
      remainingAttempts: OPERATOR_MAX_STRIKES - nextStrikes,
    };
  } catch {
    return { blocked: false, until: 0, remainingMs: 0, strikes: 1, remainingAttempts: 2 };
  }
}

export function clearOperatorBlock() {
  try {
    localStorage.removeItem(OPERATOR_BLOCK_UNTIL_KEY);
    localStorage.removeItem(OPERATOR_STRIKES_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export function formatCountdownMs(ms = 0) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function getSavedMobileBrand() {
  try {
    const stored = (localStorage.getItem(MOBILE_BRAND_STORAGE_KEY) || '').trim();
    return MOBILE_PHONE_BRANDS.includes(stored) ? stored : '';
  } catch {
    return '';
  }
}

export function saveMobileBrand(brand) {
  const clean = String(brand || '').trim();
  if (!MOBILE_PHONE_BRANDS.includes(clean)) return;
  try {
    localStorage.setItem(MOBILE_BRAND_STORAGE_KEY, clean);
  } catch {
    // Ignore storage restriction
  }
}

export function isGenericDeviceLabel(value = '') {
  const clean = String(value || '').trim();
  if (!clean) return true;
  return /^(windows(\s+[\d./]+)?\s*pc(\s*\([^)]+\))?|mac(\s*\([^)]+\))?|linux\s*pc(\s*\([^)]+\))?|chromeos|unknown(\s+os|\s+device)?|android\s+device)$/i.test(clean);
}

export function getAutoFallbackComputerName(deviceId = '') {
  const hex = String(deviceId || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  return `NKP-PC-${hex || '000000'}`;
}

export function getSavedComputerName() {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('pc') || params.get('computerName') || '').trim();
      if (fromUrl && !isGenericDeviceLabel(fromUrl)) {
        localStorage.setItem(COMPUTER_NAME_STORAGE_KEY, fromUrl);
        return fromUrl;
      }
    }
    const stored = (localStorage.getItem(COMPUTER_NAME_STORAGE_KEY) || '').trim();
    if (stored && isGenericDeviceLabel(stored)) {
      // Purge previously saved generic OS label so real Device Name can be detected/saved
      localStorage.removeItem(COMPUTER_NAME_STORAGE_KEY);
      return '';
    }
    return stored;
  } catch {
    return '';
  }
}

export function saveLockedComputerName(name) {
  const clean = String(name || '').trim();
  if (!clean || isGenericDeviceLabel(clean)) return;
  try {
    localStorage.setItem(COMPUTER_NAME_STORAGE_KEY, clean);
  } catch {
    // Ignore storage restriction
  }
}

function inferAppleIphoneModel() {
  if (typeof window === 'undefined' || !window.screen) return 'iPhone';
  const w = Math.min(window.screen.width, window.screen.height);
  const h = Math.max(window.screen.width, window.screen.height);
  const dpr = Math.round(window.devicePixelRatio || 1);

  if (w === 440 && h === 956 && dpr === 3) return 'iPhone 16 Pro Max';
  if (w === 402 && h === 874 && dpr === 3) return 'iPhone 16 Pro';
  if (w === 430 && h === 932 && dpr === 3) return 'iPhone 14/15/16 Plus / Pro Max';
  if (w === 393 && h === 852 && dpr === 3) return 'iPhone 14/15/16 / Pro';
  if (w === 428 && h === 926 && dpr === 3) return 'iPhone 12/13/14 Pro Max / Plus';
  if (w === 390 && h === 844 && dpr === 3) return 'iPhone 12/13/14';
  if (w === 414 && h === 896 && dpr === 3) return 'iPhone XS Max / 11 Pro Max';
  if (w === 414 && h === 896 && dpr === 2) return 'iPhone XR / 11 / mini';
  if (w === 375 && h === 812 && dpr === 3) return 'iPhone Pro Max ';
  if (w === 414 && h === 736 && dpr === 3) return 'iPhone 6/7/8 Plus';
  if (w === 375 && h === 667 && dpr === 2) return 'iPhone SE / 8';
  return 'iPhone';
}

function mapAndroidBrand(rawModel = '', userAgent = '') {
  const m = String(rawModel || '').trim();
  const combined = `${m} ${userAgent || ''}`.trim();
  if (!combined) return { brand: '', model: '', matched: false };
  const combinedUpper = combined.toUpperCase();

  // Exact checks across all 15 supported mobile phone brands
  if (/(?:^|[\s;(/])(SM-|GT-|SCH-|SGH-|SC-)|SAMSUNG|GALAXY/i.test(combinedUpper)) return { brand: 'Samsung', model: m, matched: true };
  if (/NOTHING|\bA063\b|\bA065\b|\bA142\b|\bA015\b|\bAIN065\b/i.test(combinedUpper)) return { brand: 'Nothing', model: m, matched: true };
  if (/INFINIX|\bX6\d{3}\b|\bX6\d{2}[A-Z]\b/i.test(combinedUpper)) return { brand: 'Infinix', model: m, matched: true };
  if (/\bZTE\b|NUBIA|REDMAGIC|\bNX\d{3}[A-Z]?\b/i.test(combinedUpper)) return { brand: 'ZTE', model: m, matched: true };
  if (/ONEPLUS|\bLE\d{4}\b|\bNE\d{4}\b|\bIN\d{4}\b|\bKB\d{4}\b|\bDN\d{4}\b|\bCPH2449\b|\bCPH2581\b|\bCPH2653\b/i.test(combinedUpper)) return { brand: 'OnePlus', model: m, matched: true };
  if (/REALME|\bRMX\d+/i.test(combinedUpper)) return { brand: 'realme', model: m, matched: true };
  if (/OPPO|\bCPH\d+|\bP[A-Z]{2}\d{2}\b/i.test(combinedUpper)) return { brand: 'OPPO', model: m, matched: true };
  if (/VIVO|IQOO|\bV\d{4}[A-Z]?\b/i.test(combinedUpper)) return { brand: 'vivo', model: m, matched: true };
  if (/XIAOMI|REDMI|POCO|\bMI\s|\b2\d{3}[0-9A-Z]{5,}\b|\bM\d{4}[A-Z0-9]+\b/i.test(combinedUpper)) return { brand: 'Xiaomi', model: m, matched: true };
  if (/HONOR|\bANY-|\bALI-|\bREA-|\bPGT-|\bBVL-|\bRMO-|\bCRT-|\bELP-|\bVER-|\bCLK-/i.test(combinedUpper)) return { brand: 'HONOR', model: m, matched: true };
  if (/HUAWEI|\bELS-|\bANA-|\bVOG-|\bELE-|\bMAR-|\bJNY-|\bNOH-|\bLIO-|\bALN-|\bDCO-|\bCET-|\bBAL-/i.test(combinedUpper)) return { brand: 'HUAWEI', model: m, matched: true };
  if (/SONY|XPERIA|\bXQ-|\bSO-\d|\bSOG\d|\bSOV\d/i.test(combinedUpper)) return { brand: 'Sony', model: m, matched: true };
  if (/ASUS|ZENFONE|ROG\s*PHONE|\bAI\d{4}\b|\bZS\d{3}/i.test(combinedUpper)) return { brand: 'ASUS', model: m, matched: true };
  if (/NOKIA|\bTA-\d{4}\b/i.test(combinedUpper)) return { brand: 'Nokia', model: m, matched: true };

  return { brand: '', model: m, matched: false };
}

function parseDeviceSpecs(userAgent = '', platform = '', hints = null, localOs = null) {
  const ua = userAgent || '';
  const uaLower = ua.toLowerCase();

  let deviceType = 'desktop';
  let deviceBrand = '';
  let deviceBrandAuto = false;
  let deviceModel = '';
  let osName = platform || 'Unknown OS';

  // 0. Exact Local OS Info (Electron / Localhost Vite OS middleware / Local Agent)
  if (localOs?.available && localOs.osName) {
    deviceType = 'desktop';
    osName = localOs.osName;
    if (/windows/i.test(localOs.osName)) {
      deviceBrand = 'Windows';
      deviceBrandAuto = true;
      deviceModel = localOs.arch ? `${localOs.osName} PC (${localOs.arch})` : `${localOs.osName} PC`;
    } else if (/macos/i.test(localOs.osName)) {
      deviceBrand = 'Apple';
      deviceBrandAuto = true;
      deviceModel = localOs.arch ? `Mac (${localOs.arch})` : 'Mac';
    } else {
      deviceBrand = localOs.osName;
      deviceBrandAuto = true;
      deviceModel = localOs.arch ? `${localOs.osName} PC (${localOs.arch})` : `${localOs.osName} PC`;
    }
  }

  // 1. High-entropy Client Hints (Chrome/Edge on Windows/Android/macOS)
  if (!deviceModel && hints) {
    const hintPlatform = (hints.platform || '').trim();
    const hintVersion = (hints.platformVersion || '').trim();
    const hintModel = (hints.model || '').trim();
    const hintArch = (hints.architecture || '').trim();
    const hintBits = (hints.bitness || '').trim();

    if (/windows/i.test(hintPlatform)) {
      const major = parseInt(hintVersion.split('.')[0] || '0', 10);
      const winVer = major >= 13 ? 'Windows 11' : 'Windows 10';
      const archTag = hintBits === '64' ? 'x64' : hintBits === '32' ? 'x86' : hintArch || '';
      deviceType = 'desktop';
      deviceBrand = 'Windows';
      deviceBrandAuto = true;
      deviceModel = archTag ? `${winVer} PC (${archTag})` : `${winVer} PC`;
      osName = winVer;
    } else if (/android/i.test(hintPlatform)) {
      const mapped = mapAndroidBrand(hintModel, ua);
      deviceType = /tablet|tab|pad/i.test(hintModel || ua) ? 'tablet' : 'mobile';
      deviceBrand = mapped.brand;
      deviceBrandAuto = mapped.matched;
      deviceModel = mapped.brand || mapped.model || 'Android';
      osName = 'Android';
    } else if (/macos/i.test(hintPlatform)) {
      deviceType = 'desktop';
      deviceBrand = 'Apple';
      deviceBrandAuto = true;
      deviceModel = hintArch === 'arm' ? 'Mac (Apple Silicon)' : 'Mac (Intel)';
      osName = hintVersion ? `macOS ${hintVersion.split('.').slice(0, 2).join('.')}` : 'macOS';
    } else if (/chrome os/i.test(hintPlatform)) {
      deviceType = 'desktop';
      deviceBrand = 'Chromebook';
      deviceBrandAuto = true;
      deviceModel = hintModel || 'ChromeOS';
      osName = 'ChromeOS';
    } else if (/linux/i.test(hintPlatform)) {
      deviceType = 'desktop';
      deviceBrand = 'Linux';
      deviceBrandAuto = true;
      deviceModel = hintBits ? `Linux PC (${hintBits}-bit)` : 'Linux PC';
      osName = 'Linux';
    }
  }

  // 2. User-Agent fallback & Apple iOS/iPadOS detection
  if (!deviceModel) {
    if (uaLower.includes('iphone')) {
      deviceType = 'mobile';
      deviceBrand = 'Apple';
      deviceBrandAuto = true;
      deviceModel = 'Apple';
      osName = 'iOS';
    } else if (uaLower.includes('ipad') || (uaLower.includes('macintosh') && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) {
      deviceType = 'tablet';
      deviceBrand = 'Apple';
      deviceBrandAuto = true;
      deviceModel = 'Apple';
      osName = 'iOS';
    } else if (uaLower.includes('android')) {
      const modelMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|[;)])/i);
      const rawModel = modelMatch && modelMatch[1] && modelMatch[1].trim() !== 'K' ? modelMatch[1].trim() : '';
      const mapped = mapAndroidBrand(rawModel, ua);
      deviceType = /tablet|tab|pad/i.test(rawModel || ua) || !uaLower.includes('mobile') ? 'tablet' : 'mobile';
      deviceBrand = mapped.brand;
      deviceBrandAuto = mapped.matched;
      deviceModel = mapped.brand || mapped.model || 'Android';
      osName = 'Android';
    } else if (uaLower.includes('windows nt')) {
      const ntMatch = ua.match(/Windows NT ([\d.]+)/i);
      const nt = ntMatch ? ntMatch[1] : '';
      const winLabel = nt === '10.0' ? 'Windows 10' : nt === '6.3' ? 'Windows 8.1' : nt === '6.1' ? 'Windows 7' : 'Windows';
      const is64 = /Win64|WOW64|x64/i.test(ua);
      deviceType = 'desktop';
      deviceBrand = 'Windows';
      deviceBrandAuto = true;
      deviceModel = is64 ? `${winLabel} PC (x64)` : `${winLabel} PC`;
      osName = winLabel;
    } else if (uaLower.includes('mac os x') || uaLower.includes('macintosh')) {
      const macMatch = ua.match(/Mac OS X ([\d_]+)/i);
      const macVer = macMatch ? macMatch[1].replace(/_/g, '.').split('.').slice(0, 2).join('.') : '';
      deviceType = 'desktop';
      deviceBrand = 'Apple';
      deviceBrandAuto = true;
      deviceModel = 'Mac';
      osName = macVer ? `macOS ${macVer}` : 'macOS';
    } else if (uaLower.includes('linux')) {
      deviceType = 'desktop';
      deviceBrand = 'Linux';
      deviceBrandAuto = true;
      deviceModel = 'Linux PC';
      osName = 'Linux';
    } else {
      deviceType = 'desktop';
      deviceBrand = platform || 'Device';
      deviceBrandAuto = false;
      deviceModel = platform || 'Unknown Device';
      osName = platform || 'Unknown OS';
    }
  }

  let primaryTitle = '';
  if (deviceType !== 'desktop') {
    primaryTitle = deviceBrand || osName || 'Mobile';
  } else if (deviceBrand && deviceModel && !deviceModel.toLowerCase().includes(deviceBrand.toLowerCase())) {
    primaryTitle = `${deviceBrand} ${deviceModel}`;
  } else {
    primaryTitle = deviceModel || deviceBrand;
  }

  const accurateDeviceName = primaryTitle;

  return {
    deviceType,
    deviceBrand,
    deviceBrandAuto,
    deviceModel,
    osName,
    accurateDeviceName,
  };
}

export function getFriendlyDeviceLabel(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  platform = typeof navigator !== 'undefined' ? navigator.platform : ''
) {
  return parseDeviceSpecs(userAgent, platform, null, null).accurateDeviceName;
}

export const getDeviceInfo = () => {
  let deviceId = '';
  try {
    deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
    if (!deviceId) {
      deviceId = generateUuidFallback();
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    }
  } catch {
    deviceId = generateUuidFallback();
  }

  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = (typeof navigator !== 'undefined' && navigator.platform) || 'Unknown OS';
  const specs = parseDeviceSpecs(userAgent, platform, null, null);
  const savedComputer = getSavedComputerName();
  const savedMac = getSavedMacAddress();
  const savedIp = getSavedIpAddress();
  const savedOperator = getSavedOperatorName();
  const savedMobileBrand = specs.deviceType !== 'desktop' ? (specs.deviceBrand || getSavedMobileBrand()) : specs.deviceBrand;
  const resolvedBrand = savedMobileBrand || specs.deviceBrand;
  const resolvedAccurateName = specs.deviceType !== 'desktop' ? (resolvedBrand || specs.osName || 'Mobile') : specs.accurateDeviceName;

  return {
    deviceId,
    macAddress: savedMac,
    macAddressAuto: false,
    ipAddress: savedIp,
    ipAddressAuto: false,
    userName: savedOperator,
    userAgent,
    platform,
    computerName: savedComputer,
    computerNameAuto: false,
    ...specs,
    deviceBrand: resolvedBrand,
    accurateDeviceName: resolvedAccurateName,
    friendlyName: resolvedAccurateName,
    lastLogin: new Date().toISOString(),
  };
};

async function fetchLocalSystemDeviceInfo() {
  if (typeof window === 'undefined') return null;

  // 1. Electron desktop preload hook if available
  try {
    const electronName =
      (await window.electronAPI?.getComputerName?.()) ||
      (await window.electron?.getComputerName?.()) ||
      '';
    const electronMac = normalizeMacAddress(
      (await window.electronAPI?.getMacAddress?.()) ||
      (await window.electron?.getMacAddress?.()) ||
      ''
    );
    if (electronName || electronMac) {
      return {
        available: true,
        computerName: String(electronName).trim(),
        macAddress: electronMac,
        source: 'electron',
      };
    }
  } catch {
    // Ignore
  }

  // 2. Localhost / Hospital LAN Vite OS & Native getnameinfo/ARP middleware (/api/system-device-info)
  const host = (window.location?.hostname || '').toLowerCase();
  const isLocalOrLanHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    !host.includes('.') ||
    host.endsWith('.nkpmis') ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

  if (isLocalOrLanHost) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      const res = await fetch('/api/system-device-info', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        const resolvedName = (json?.hostname || json?.computerName || '').trim();
        const resolvedMac = normalizeMacAddress(json?.macAddress || '');
        const resolvedIp = normalizeIpAddress(json?.ipAddress || '');
        if (json?.available && (resolvedName || resolvedMac || resolvedIp)) {
          return {
            ...json,
            computerName: resolvedName,
            macAddress: resolvedMac,
            ipAddress: resolvedIp,
            source: json.source || 'local-os',
          };
        }
      }
    } catch {
      // Not available in static production host
    } finally {
      clearTimeout(timer);
    }
  }

  // 3. Local Windows Hospital Device Agent on IPv4 loopback (127.0.0.1:47891 only;
  //    both nkp-device-agent.mjs and nkp-device-agent.ps1 bind strictly to 127.0.0.1,
  //    never ::1/localhost, and mobile devices never run a local Windows agent).
  const uaStr = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isMobileUa = /iphone|ipad|ipod|android/i.test(uaStr);
  if (isMobileUa) return null;

  const AGENT_SKIP_KEY = 'nkp_local_agent_absent_until';
  try {
    const skipUntil = Number(sessionStorage.getItem(AGENT_SKIP_KEY) || '0');
    if (skipUntil > Date.now()) {
      return null;
    }
  } catch {
    // Ignore storage restriction
  }

  const agentController = new AbortController();
  const agentTimer = setTimeout(() => agentController.abort(), 450);
  try {
    const res = await fetch('http://127.0.0.1:47891/api/system-device-info', {
      cache: 'no-store',
      signal: agentController.signal,
    });
    if (res.ok) {
      const json = await res.json();
      const resolvedName = (json?.hostname || json?.computerName || '').trim();
      const resolvedMac = normalizeMacAddress(json?.macAddress || '');
      const resolvedIp = normalizeIpAddress(json?.ipAddress || '');
      if (json?.available && (resolvedName || resolvedMac || resolvedIp)) {
        try {
          sessionStorage.removeItem(AGENT_SKIP_KEY);
        } catch {
          // Ignore
        }
        return {
          ...json,
          computerName: resolvedName,
          macAddress: resolvedMac,
          ipAddress: resolvedIp,
          source: json.source || 'local-agent',
        };
      }
    }
  } catch {
    // Agent not running on this desktop -> back off for 10 min in this tab to avoid repeated probes
    try {
      sessionStorage.setItem(AGENT_SKIP_KEY, String(Date.now() + 10 * 60 * 1000));
    } catch {
      // Ignore
    }
  } finally {
    clearTimeout(agentTimer);
  }

  return null;
}

export function normalizeIpAddress(raw = '') {
  const clean = String(raw || '')
    .split(',')[0]
    .trim()
    .replace(/^::ffff:/i, '')
    .replace(/%.*$/, '');
  if (!clean || clean === '127.0.0.1' || clean === '::1' || clean === '0.0.0.0') return '';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(':')) {
    return clean;
  }
  return '';
}

export function isPrivateLanIp(ip = '') {
  const clean = normalizeIpAddress(ip);
  if (!clean) return false;
  return (
    /^10\./.test(clean) ||
    /^192\.168\./.test(clean) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)
  );
}

export function getSavedIpAddress() {
  try {
    return normalizeIpAddress(localStorage.getItem(IP_ADDRESS_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveIpAddress(ipAddress) {
  const clean = normalizeIpAddress(ipAddress);
  if (!clean) return;
  try {
    const existing = getSavedIpAddress();
    // Never overwrite a verified local LAN IP (e.g. 192.168.7.199) with a public WAN IP
    if (existing && isPrivateLanIp(existing) && !isPrivateLanIp(clean)) {
      return;
    }
    localStorage.setItem(IP_ADDRESS_STORAGE_KEY, clean);
  } catch {
    // Ignore storage restriction
  }
}

async function detectWebRtcLanIp(timeoutMs = 600) {
  if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
    return '';
  }
  return new Promise((resolve) => {
    let settled = false;
    let pc = null;
    const finish = (ip = '') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        pc?.close();
      } catch {
        // Ignore
      }
      resolve(ip);
    };
    const timer = setTimeout(() => finish(''), timeoutMs);
    try {
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('');
      pc.onicecandidate = (evt) => {
        const cand = evt?.candidate?.candidate || '';
        if (!cand) return;
        const match = cand.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
        const ip = match ? normalizeIpAddress(match[1]) : '';
        if (ip && isPrivateLanIp(ip)) {
          finish(ip);
        }
      };
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => finish(''));
    } catch {
      finish('');
    }
  });
}

async function fetchJsonWithTimeout(url, timeoutMs = 1800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAccurateIpAddress(localOs = null) {
  const localIp = normalizeIpAddress(localOs?.ipAddress || '');
  if (localIp) {
    saveIpAddress(localIp);
    return localIp;
  }

  if (typeof window === 'undefined') return '';

  const savedLanIp = getSavedIpAddress();
  if (savedLanIp && isPrivateLanIp(savedLanIp)) {
    return savedLanIp;
  }

  // Probe WebRTC LAN IP and Vercel Edge IP in parallel for minimal latency
  const [webRtcIp, edgeJson] = await Promise.all([
    detectWebRtcLanIp(350),
    fetchJsonWithTimeout('/api/client-ip', 1000),
  ]);

  if (webRtcIp) {
    saveIpAddress(webRtcIp);
    return webRtcIp;
  }

  const edgeIp = normalizeIpAddress(edgeJson?.ipAddress || edgeJson?.ip || '');
  if (edgeIp) {
    saveIpAddress(edgeIp);
    return edgeIp;
  }

  const ipifyResults = await Promise.all([
    fetchJsonWithTimeout('https://api.ipify.org?format=json', 1200),
    fetchJsonWithTimeout('https://api4.ipify.org?format=json', 1200),
  ]);
  for (const json of ipifyResults) {
    const ip = normalizeIpAddress(json?.ip || '');
    if (ip) {
      saveIpAddress(ip);
      return ip;
    }
  }

  return '';
}

let cachedAccurateDevice = null;
let cachedAccurateDeviceAt = 0;
let inflightAccurateDevicePromise = null;
const ACCURATE_DEVICE_CACHE_TTL_MS = 30000;

/**
 * High-accuracy async detector combining:
 * 1) Local OS Computer Name, Physical MAC Address & Windows build (when running locally / LAN / Electron)
 * 2) Client Hints High-Entropy Values (Windows 11 vs Windows 10, exact Android model)
 * 3) Accurate IP Address (LAN IP from local OS/agent or Public IP from Vercel Edge / ipify)
 */
export async function detectAccurateDeviceInfo() {
  const now = Date.now();
  if (cachedAccurateDevice && now - cachedAccurateDeviceAt < ACCURATE_DEVICE_CACHE_TTL_MS) {
    return {
      ...cachedAccurateDevice,
      userName: getSavedOperatorName(),
      lastLogin: new Date().toISOString(),
    };
  }
  if (inflightAccurateDevicePromise) {
    const shared = await inflightAccurateDevicePromise;
    return {
      ...shared,
      userName: getSavedOperatorName(),
      lastLogin: new Date().toISOString(),
    };
  }

  inflightAccurateDevicePromise = (async () => {
    const base = getDeviceInfo();

    const [localOs, hints] = await Promise.all([
      fetchLocalSystemDeviceInfo(),
      (async () => {
        try {
          if (
            typeof navigator !== 'undefined' &&
            navigator.userAgentData &&
            typeof navigator.userAgentData.getHighEntropyValues === 'function'
          ) {
            return await navigator.userAgentData.getHighEntropyValues([
              'model',
              'platform',
              'platformVersion',
              'architecture',
              'bitness',
            ]);
          }
        } catch {
          // Ignore
        }
        return null;
      })(),
    ]);

    const specs = parseDeviceSpecs(base.userAgent, base.platform, hints, localOs);
    const detectedComputerName = (localOs?.computerName || '').trim();
    const savedComputerName = getSavedComputerName();
    const computerName = detectedComputerName || savedComputerName || '';
    if (detectedComputerName) {
      saveLockedComputerName(detectedComputerName);
    }

    const detectedMacAddress = normalizeMacAddress(localOs?.macAddress || '');
    const savedMacAddress = getSavedMacAddress();
    const macAddress = detectedMacAddress || savedMacAddress || '';
    if (detectedMacAddress) {
      saveLockedMacAddress(detectedMacAddress);
    }

    const detectedIpAddress = await fetchAccurateIpAddress(localOs);
    const savedIpAddress = getSavedIpAddress();
    const ipAddress = detectedIpAddress || savedIpAddress || '';
    if (detectedIpAddress) {
      saveIpAddress(detectedIpAddress);
    }

    const savedMobileBrand = getSavedMobileBrand();
    const resolvedMobileBrand = specs.deviceType !== 'desktop'
      ? (specs.deviceBrand || savedMobileBrand || '')
      : specs.deviceBrand;
    if (specs.deviceType !== 'desktop' && specs.deviceBrand) {
      saveMobileBrand(specs.deviceBrand);
    }
    const resolvedAccurateName = specs.deviceType !== 'desktop'
      ? (resolvedMobileBrand || specs.osName || 'Mobile')
      : specs.accurateDeviceName;

    const result = {
      ...base,
      ...specs,
      deviceBrand: resolvedMobileBrand,
      accurateDeviceName: resolvedAccurateName,
      userName: getSavedOperatorName(),
      computerName,
      computerNameAuto: Boolean(detectedComputerName),
      macAddress,
      macAddressAuto: Boolean(detectedMacAddress),
      ipAddress,
      ipAddressAuto: Boolean(detectedIpAddress),
      hostname: localOs?.hostname || '',
      domain: localOs?.domain || '',
      friendlyName: resolvedAccurateName,
      lastLogin: new Date().toISOString(),
    };
    cachedAccurateDevice = result;
    cachedAccurateDeviceAt = Date.now();
    return result;
  })();

  try {
    return await inflightAccurateDevicePromise;
  } finally {
    inflightAccurateDevicePromise = null;
  }
}
