import http from 'http';
import os from 'os';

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

  return {
    available: true,
    hostname,
    domain: dnsDomain,
    computerName: hostname,
    fullComputerName,
    macAddress,
    ipAddress,
    osName,
    release,
    arch,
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
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getDevicePayload()));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ available: false }));
  });
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isDirectRun) {
  const server = createAgentServer();
  server.listen(PORT, HOST, () => {
    const info = getDevicePayload();
    console.log(`[NKP Device Agent] Listening on http://${HOST}:${PORT}/api/system-device-info`);
    console.log(`[NKP Device Agent] Device Name: ${info.computerName} | MAC: ${info.macAddress} | OS: ${info.osName}`);
  });
}
