import http from 'http';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';

// ---------- High-accuracy hardware info (WMI/CIM via PowerShell, cached) ----------
const OEM_PLACEHOLDER =
  /^(to be filled.*|system (manufacturer|product name|serial number|version)|default string|o\.?e\.?m\.?.*|not applicable|not specified|none|n\/a|unknown|base board.*|chassis.*|0+|123456789|x+)$/i;

function cleanWmi(value = '') {
  const v = String(value || '').replace(/\s+/g, ' ').trim();
  if (!v || OEM_PLACEHOLDER.test(v)) return '';
  return v;
}

function shortBrand(manufacturer = '') {
  const m = cleanWmi(manufacturer);
  if (!m) return '';
  const map = [
    [/^dell/i, 'Dell'], [/^hewlett|^hp\b/i, 'HP'], [/^lenovo/i, 'Lenovo'], [/^asus/i, 'ASUS'],
    [/^acer/i, 'Acer'], [/^micro-star|^msi/i, 'MSI'], [/^gigabyte/i, 'GIGABYTE'], [/^asrock/i, 'ASRock'],
    [/^microsoft/i, 'Microsoft'], [/^apple/i, 'Apple'], [/^samsung/i, 'Samsung'], [/^toshiba|^dynabook/i, 'Toshiba'],
    [/^fujitsu/i, 'Fujitsu'], [/^intel/i, 'Intel'], [/^vmware/i, 'VMware'], [/^innotek|^oracle/i, 'VirtualBox'],
  ];
  for (const [re, name] of map) if (re.test(m)) return name;
  return m.replace(/\b(inc\.?|corp(oration)?\.?|co\.?,? ?ltd\.?|computer|technology|international)\b/gi, '').replace(/[,.\s]+$/, '').trim();
}

const HW_PS_SCRIPT = `
$ErrorActionPreference='SilentlyContinue'
$cs=Get-CimInstance Win32_ComputerSystem
$csp=Get-CimInstance Win32_ComputerSystemProduct
$bb=Get-CimInstance Win32_BaseBoard
$bios=Get-CimInstance Win32_BIOS
$os=Get-CimInstance Win32_OperatingSystem
$cpu=Get-CimInstance Win32_Processor | Select-Object -First 1
$disp=(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion').DisplayVersion
[ordered]@{
  csManufacturer=$cs.Manufacturer; csModel=$cs.Model; systemFamily=$cs.SystemFamily
  productVersion=$csp.Version; uuid=$csp.UUID
  boardManufacturer=$bb.Manufacturer; boardProduct=$bb.Product; boardSerial=$bb.SerialNumber
  biosSerial=$bios.SerialNumber
  osCaption=$os.Caption; osBuild=$os.BuildNumber; osDisplayVersion=$disp
  cpu=$cpu.Name; ramGB=[math]::Round($cs.TotalPhysicalMemory/1GB)
  pcSystemType=$cs.PCSystemType
} | ConvertTo-Json -Compress`;

let hardwareCache = null;
let hardwareCacheAt = 0;

function readHardwareInfo() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', HW_PS_SCRIPT],
      { windowsHide: true, timeout: 15000, maxBuffer: 1024 * 1024 },
      (err, stdout) => {
        if (err) return resolve(null);
        try {
          resolve(JSON.parse(String(stdout || '').trim()));
        } catch {
          resolve(null);
        }
      }
    );
  });
}

function buildHardwarePayload(raw) {
  if (!raw) return {};
  const sysBrand = shortBrand(raw.csManufacturer);
  const sysModel = cleanWmi(raw.csModel);
  const lenovoFriendly = /lenovo/i.test(raw.csManufacturer || '') ? cleanWmi(raw.productVersion) : '';
  const boardBrand = shortBrand(raw.boardManufacturer);
  const boardModel = cleanWmi(raw.boardProduct);

  // Prefer OEM system model (Dell OptiPlex 7090, HP ProDesk 400 G7...). Lenovo stores friendly name in Version.
  // Custom-built PCs have placeholders -> fall back to motherboard (ASUS H110M-K).
  let manufacturer = sysBrand;
  let model = lenovoFriendly || sysModel;
  let modelSource = 'system';
  if (!manufacturer || !model) {
    manufacturer = boardBrand || manufacturer;
    model = boardModel ? `${boardModel} (Custom PC)` : model;
    modelSource = 'baseboard';
  }
  if (model && manufacturer && model.toLowerCase().startsWith(manufacturer.toLowerCase())) {
    model = model.slice(manufacturer.length).trim();
  }
  const hardwareName = [manufacturer, model].filter(Boolean).join(' ').trim();

  const caption = String(raw.osCaption || '').replace(/^Microsoft\s+/i, '').trim();
  const build = parseInt(raw.osBuild || '0', 10);
  // Windows 11 still reports "Windows 10" in some captions -> correct by build number
  const osCaption = build >= 22000 ? caption.replace(/Windows 10/i, 'Windows 11') : caption;
  const osFull = [osCaption, raw.osDisplayVersion, build ? `(Build ${build})` : ''].filter(Boolean).join(' ');

  return {
    manufacturer,
    model,
    modelSource,
    hardwareName,
    serialNumber: cleanWmi(raw.biosSerial) || cleanWmi(raw.boardSerial),
    uuid: cleanWmi(raw.uuid),
    isLaptop: Number(raw.pcSystemType) === 2,
    cpu: String(raw.cpu || '').replace(/\s+/g, ' ').trim(),
    ramGB: Number(raw.ramGB) || 0,
    osCaption,
    osBuild: build || 0,
    osFull,
  };
}

async function refreshHardwareCache(force = false) {
  const stale = Date.now() - hardwareCacheAt > 10 * 60 * 1000;
  if (!force && hardwareCache && !stale) return hardwareCache;
  const raw = await readHardwareInfo();
  if (raw) {
    hardwareCache = buildHardwarePayload(raw);
    hardwareCacheAt = Date.now();
  }
  return hardwareCache || {};
}

const PORT = Number(process.env.NKP_AGENT_PORT || 47891);
const HOST = '127.0.0.1';

function formatMacAddress(raw = '') {
  const clean = String(raw || '').trim().replace(/:/g, '-').toUpperCase();
  if (!/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(clean)) return '';
  if (clean === '00-00-00-00-00-00' || clean === 'FF-FF-FF-FF-FF-FF') return '';
  return clean;
}

function getLocalPhysicalMacAddress() {
  const interfaces = os.networkInterfaces();
  const virtualPattern =
    /virtual|vmware|vbox|hyper-v|vethernet|tailscale|wireguard|docker|wsl|loopback|bluetooth|zerotier|hamachi/i;

  let fallbackMac = '';
  for (const [name, list] of Object.entries(interfaces)) {
    const isVirtual = virtualPattern.test(name);
    for (const iface of list || []) {
      if (iface.internal) continue;
      const mac = formatMacAddress(iface.mac);
      if (!mac) continue;
      const isIpv4 = iface.family === 'IPv4' || iface.family === 4;
      if (isIpv4 && !isVirtual) {
        return mac;
      }
      if (!fallbackMac && isIpv4) {
        fallbackMac = mac;
      }
    }
  }

  if (!fallbackMac) {
    for (const list of Object.values(interfaces)) {
      for (const iface of list || []) {
        if (iface.internal) continue;
        const mac = formatMacAddress(iface.mac);
        if (mac) return mac;
      }
    }
  }

  return fallbackMac;
}

function getLocalPhysicalIpAddress() {
  const interfaces = os.networkInterfaces();
  const virtualPattern =
    /virtual|vmware|vbox|hyper-v|vethernet|tailscale|wireguard|docker|wsl|loopback|bluetooth|zerotier|hamachi/i;

  let fallbackIp = '';
  for (const [name, list] of Object.entries(interfaces)) {
    const isVirtual = virtualPattern.test(name);
    for (const iface of list || []) {
      if (iface.internal) continue;
      const isIpv4 = iface.family === 'IPv4' || iface.family === 4;
      if (!isIpv4) continue;
      const ip = String(iface.address || '').trim();
      if (!ip || ip.startsWith('169.254.')) continue;
      if (!isVirtual) {
        return ip;
      }
      if (!fallbackIp) {
        fallbackIp = ip;
      }
    }
  }

  return fallbackIp;
}

function getDevicePayload() {
  const hostname = os.hostname().trim();
  const dnsDomain = (process.env.USERDNSDOMAIN || '').trim().toLowerCase();
  const fullComputerName =
    dnsDomain && !hostname.toLowerCase().endsWith(`.${dnsDomain}`)
      ? `${hostname}.${dnsDomain}`
      : hostname;
  const macAddress = getLocalPhysicalMacAddress();
  const ipAddress = getLocalPhysicalIpAddress();
  const release = os.release();
  const arch = os.arch() === 'x64' ? 'x64' : os.arch() === 'arm64' ? 'ARM64' : os.arch();

  let osName = os.type();
  if (process.platform === 'win32') {
    const parts = release.split('.');
    const major = parseInt(parts[0] || '10', 10);
    const build = parseInt(parts[2] || '0', 10);
    if (major >= 10) {
      osName = build >= 22000 ? 'Windows 11' : 'Windows 10';
    } else if (major === 6 && parts[1] === '3') {
      osName = 'Windows 8.1';
    } else if (major === 6 && parts[1] === '1') {
      osName = 'Windows 7';
    } else {
      osName = 'Windows';
    }
  } else if (process.platform === 'darwin') {
    osName = 'macOS';
  } else if (process.platform === 'linux') {
    osName = 'Linux';
  }

  // Keep original hostname casing so existing trusted-device records still match
  const computerName = hostname || String(process.env.COMPUTERNAME || '').trim();

  return {
    available: true,
    hostname: computerName,
    domain: dnsDomain,
    computerName,
    fullComputerName,
    macAddress,
    ipAddress,
    osName,
    release,
    arch,
    ...(hardwareCache || {}),
    source: 'local-agent',
  };
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Cache-Control', 'no-store');
}

export function createAgentServer() {
  return http.createServer((req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const pathname = String(req.url || '').split('?')[0];
    if (pathname === '/api/system-device-info' || pathname === '/device-info' || pathname === '/health') {
      refreshHardwareCache()
        .catch(() => {})
        .finally(() => {
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(getDevicePayload()));
        });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ available: false }));
  });
}

// Compare real file paths (import.meta.url is percent-encoded, so Thai folder names broke the old check)
const isDirectRun = (() => {
  try {
    if (typeof process === 'undefined' || !process.argv[1]) return false;
    const self = path.resolve(fileURLToPath(import.meta.url)).toLowerCase();
    const entry = path.resolve(process.argv[1]).toLowerCase();
    return self === entry;
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  const server = createAgentServer();
  server.on('error', (err) => {
    if (err?.code === 'EADDRINUSE') {
      console.log(`[NKP Device Agent] Port ${PORT} is already in use (agent probably already running).`);
    } else {
      console.error('[NKP Device Agent] Server error:', err?.message || err);
    }
    process.exit(1);
  });
  refreshHardwareCache(true).finally(() => {
    server.listen(PORT, HOST, () => {
      const info = getDevicePayload();
      console.log(`[NKP Device Agent] Listening on http://${HOST}:${PORT}/api/system-device-info`);
      console.log(`[NKP Device Agent] Computer Name : ${info.computerName}`);
      console.log(`[NKP Device Agent] Hardware      : ${info.hardwareName || '-'}${info.serialNumber ? ` | S/N ${info.serialNumber}` : ''}`);
      console.log(`[NKP Device Agent] OS            : ${info.osFull || info.osName}`);
      console.log(`[NKP Device Agent] IP / MAC      : ${info.ipAddress || '-'} / ${info.macAddress || '-'}`);
    });
  });
}
