import os from 'os'
import dns from 'dns'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function normalizeIp(remoteAddress = '') {
  return String(remoteAddress || '')
    .trim()
    .replace(/^::ffff:/i, '')
    .replace(/%.*$/, '')
    .toLowerCase()
}

function isSameMachineAddress(remoteAddress = '') {
  const clean = normalizeIp(remoteAddress)
  if (!clean) return false
  if (clean === '127.0.0.1' || clean === '::1') return true
  const interfaces = os.networkInterfaces()
  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (normalizeIp(iface.address) === clean) {
        return true
      }
    }
  }
  return false
}

function extractShortDeviceName(rawHost = '') {
  const clean = String(rawHost || '').trim().replace(/\.$/, '')
  if (!clean) return ''
  // Ignore raw IPv4/IPv6 addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(':')) return ''
  const dotIdx = clean.indexOf('.')
  return dotIdx > 0 ? clean.slice(0, dotIdx) : clean
}

function getLocalWindowsDevicePayload() {
  const hostname = os.hostname().trim()
  const dnsDomain = (process.env.USERDNSDOMAIN || '').trim().toLowerCase()
  const fullComputerName = dnsDomain && !hostname.toLowerCase().endsWith(`.${dnsDomain}`)
    ? `${hostname}.${dnsDomain}`
    : hostname
  const release = os.release()
  const arch = os.arch() === 'x64' ? 'x64' : os.arch() === 'arm64' ? 'ARM64' : os.arch()
  let osName = os.type()
  if (process.platform === 'win32') {
    const parts = release.split('.')
    const major = parseInt(parts[0] || '10', 10)
    const build = parseInt(parts[2] || '0', 10)
    if (major >= 10) {
      osName = build >= 22000 ? 'Windows 11' : 'Windows 10'
    } else if (major === 6 && parts[1] === '3') {
      osName = 'Windows 8.1'
    } else if (major === 6 && parts[1] === '1') {
      osName = 'Windows 7'
    } else {
      osName = 'Windows'
    }
  } else if (process.platform === 'darwin') {
    osName = 'macOS'
  } else if (process.platform === 'linux') {
    osName = 'Linux'
  }
  return {
    available: true,
    hostname,
    domain: dnsDomain,
    computerName: hostname,
    fullComputerName,
    osName,
    release,
    arch,
    source: 'local-os',
  }
}

async function resolveLanClientHostname(remoteAddress = '') {
  const cleanIp = normalizeIp(remoteAddress)
  if (!cleanIp || cleanIp === '127.0.0.1' || cleanIp === '::1') return null

  const withTimeout = (promise, ms = 1200) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ])

  // 1. Native OS getnameinfo (resolves Windows AD DNS, LLMNR & NetBIOS Device Names on LAN)
  try {
    const looked = await withTimeout(dns.promises.lookupService(cleanIp, 0), 1200)
    const fqdn = String(looked?.hostname || '').trim().replace(/\.$/, '')
    const shortName = extractShortDeviceName(fqdn)
    if (shortName) {
      const dotIdx = fqdn.indexOf('.')
      return {
        available: true,
        computerName: shortName,
        hostname: shortName,
        fullComputerName: fqdn,
        domain: dotIdx > 0 ? fqdn.slice(dotIdx + 1).toLowerCase() : '',
        source: 'lan-lookup',
      }
    }
  } catch {
    // Fallback to reverse DNS
  }

  // 2. Reverse DNS PTR fallback
  try {
    const hosts = await withTimeout(dns.promises.reverse(cleanIp), 800)
    const fqdn = Array.isArray(hosts) && hosts[0] ? String(hosts[0]).trim().replace(/\.$/, '') : ''
    const shortName = extractShortDeviceName(fqdn)
    if (shortName) {
      const dotIdx = fqdn.indexOf('.')
      return {
        available: true,
        computerName: shortName,
        hostname: shortName,
        fullComputerName: fqdn,
        domain: dotIdx > 0 ? fqdn.slice(dotIdx + 1).toLowerCase() : '',
        source: 'lan-dns',
      }
    }
  } catch {
    // Unavailable
  }

  return null
}

async function localDeviceInfoMiddleware(req, res, next) {
  const pathname = String(req.url || '').split('?')[0]
  if (pathname !== '/api/system-device-info') return next()
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (isSameMachineAddress(req.socket?.remoteAddress)) {
    res.end(JSON.stringify(getLocalWindowsDevicePayload()))
    return
  }
  const lanInfo = await resolveLanClientHostname(req.socket?.remoteAddress)
  res.end(JSON.stringify(lanInfo || { available: false }))
}

function localDeviceInfoPlugin() {
  return {
    name: 'nkp-local-device-info',
    configureServer(server) {
      server.middlewares.use(localDeviceInfoMiddleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(localDeviceInfoMiddleware)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    localDeviceInfoPlugin(),
  ],
  server: {
    host: true, // เปิดให้ bind กับ IP ทุกตัวในเครื่อง (0.0.0.0)
    port: 5173, // เปลี่ยน port ได้ตามต้องการ
  },
})
