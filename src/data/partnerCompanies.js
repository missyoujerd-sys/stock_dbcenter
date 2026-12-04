export const PARTNER_STORAGE_KEY = 'nkp_selected_partner_company';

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

export function getStoredPartnerCompany() {
  try {
    const raw = localStorage.getItem(PARTNER_STORAGE_KEY) || sessionStorage.getItem(PARTNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return PARTNER_COMPANIES.find((c) => c.id === parsed?.id) || parsed || null;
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
