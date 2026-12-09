import os from 'os'
import fs from 'fs'
import path from 'path'
import dns from 'dns'
import { execFile } from 'child_process'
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

function formatMacAddress(raw = '') {
  const clean = String(raw || '').trim().replace(/:/g, '-').toUpperCase()
  if (!/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/.test(clean)) return ''
  if (clean === '00-00-00-00-00-00' || clean === 'FF-FF-FF-FF-FF-FF') return ''
  return clean
}

function getLocalPhysicalMacAddress(remoteAddress = '') {
  const targetIp = normalizeIp(remoteAddress)
  const interfaces = os.networkInterfaces()
  const virtualPattern = /virtual|vmware|vbox|hyper-v|vethernet|tailscale|wireguard|docker|wsl|loopback|bluetooth|zerotier|hamachi/i

  // 1. Exact adapter matching the connected local IP (e.g. 192.168.7.199)
  if (targetIp && targetIp !== '127.0.0.1' && targetIp !== '::1') {
    for (const list of Object.values(interfaces)) {
      for (const iface of list || []) {
        if (!iface.internal && normalizeIp(iface.address) === targetIp) {
          const mac = formatMacAddress(iface.mac)
          if (mac) return mac
        }
      }
    }
  }

  // 2. Primary physical non-internal IPv4 adapter (Ethernet / Wi-Fi first)
  let fallbackMac = ''
  for (const [name, list] of Object.entries(interfaces)) {
    const isVirtual = virtualPattern.test(name)
    for (const iface of list || []) {
      if (iface.internal) continue
      const mac = formatMacAddress(iface.mac)
      if (!mac) continue
      const isIpv4 = iface.family === 'IPv4' || iface.family === 4
      if (isIpv4 && !isVirtual) {
        return mac
      }
      if (!fallbackMac && isIpv4) {
        fallbackMac = mac
      }
    }
  }

  // 3. Any remaining non-internal interface with valid MAC
  if (!fallbackMac) {
    for (const list of Object.values(interfaces)) {
      for (const iface of list || []) {
        if (iface.internal) continue
        const mac = formatMacAddress(iface.mac)
        if (mac) return mac
      }
    }
  }

  return fallbackMac
}

function getLocalPhysicalIpAddress(remoteAddress = '') {
  const targetIp = normalizeIp(remoteAddress)
  if (targetIp && targetIp !== '127.0.0.1' && targetIp !== '::1') {
    return targetIp
  }

  const interfaces = os.networkInterfaces()
  const virtualPattern = /virtual|vmware|vbox|hyper-v|vethernet|tailscale|wireguard|docker|wsl|loopback|bluetooth|zerotier|hamachi/i

  let fallbackIp = ''
  for (const [name, list] of Object.entries(interfaces)) {
    const isVirtual = virtualPattern.test(name)
    for (const iface of list || []) {
      if (iface.internal) continue
      const isIpv4 = iface.family === 'IPv4' || iface.family === 4
      if (!isIpv4) continue
      const ip = normalizeIp(iface.address)
      if (!ip || ip.startsWith('169.254.')) continue
      if (!isVirtual) {
        return ip
      }
      if (!fallbackIp) {
        fallbackIp = ip
      }
    }
  }

  return fallbackIp
}

function resolveLanClientMac(remoteAddress = '') {
  const cleanIp = normalizeIp(remoteAddress)
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanIp)) return Promise.resolve('')
  if (cleanIp === '127.0.0.1') return Promise.resolve('')

  return new Promise((resolve) => {
    execFile('arp', ['-a', cleanIp], { timeout: 900, windowsHide: true }, (err, stdout = '') => {
      if (err || !stdout) {
        resolve('')
        return
      }
      const escapedIp = cleanIp.replace(/\./g, '\\.')
      const lineRegex = new RegExp(`(?:^|\\s)${escapedIp}\\s+([0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5})`, 'm')
      const match = String(stdout).match(lineRegex)
      resolve(match ? formatMacAddress(match[1]) : '')
    })
  })
}

function getLocalWindowsDevicePayload(remoteAddress = '') {
  const hostname = os.hostname().trim()
  const dnsDomain = (process.env.USERDNSDOMAIN || '').trim().toLowerCase()
  const fullComputerName = dnsDomain && !hostname.toLowerCase().endsWith(`.${dnsDomain}`)
    ? `${hostname}.${dnsDomain}`
    : hostname
  const macAddress = getLocalPhysicalMacAddress(remoteAddress)
  const ipAddress = getLocalPhysicalIpAddress(remoteAddress)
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
    macAddress,
    ipAddress,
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

  // 3. Windows NetBIOS fallback (nbtstat -A <ip>) - resolves Computer Name, Workgroup/Domain, and MAC
  if (process.platform === 'win32' && /^\d{1,3}(\.\d{1,3}){3}$/.test(cleanIp)) {
    const nbtResult = await new Promise((resolve) => {
      execFile('nbtstat', ['-A', cleanIp], { timeout: 1400, windowsHide: true }, (err, stdout = '') => {
        if (err || !stdout) {
          resolve(null)
          return
        }
        const text = String(stdout)
        const nameMatch = text.match(/^\s*([^\s<]+)\s+<00>\s+UNIQUE\b/m)
        const groupMatch = text.match(/^\s*([^\s<]+)\s+<00>\s+GROUP\b/m)
        const macMatch = text.match(/MAC Address\s*=\s*([0-9A-Fa-f]{2}(?:-[0-9A-Fa-f]{2}){5})/i)
        const shortName = extractShortDeviceName(nameMatch?.[1] || '')
        const domain = groupMatch?.[1] ? String(groupMatch[1]).trim().toLowerCase() : ''
        const macAddress = macMatch?.[1] ? formatMacAddress(macMatch[1]) : ''
        if (!shortName && !macAddress) {
          resolve(null)
          return
        }
        resolve({
          available: true,
          ...(shortName
            ? {
                computerName: shortName,
                hostname: shortName,
                fullComputerName: domain ? `${shortName}.${domain}` : shortName,
                domain,
              }
            : {}),
          ...(macAddress ? { macAddress } : {}),
          source: 'lan-nbtstat',
        })
      })
    })
    if (nbtResult) return nbtResult
  }

  return null
}

function escapeSingleQuotedLiteral(str = '') {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function updateSourceQrDefaults(username, password) {
  const safeUser = escapeSingleQuotedLiteral(username)
  const safePass = escapeSingleQuotedLiteral(password)
  const updatedFiles = []

  const loginPath = path.resolve(process.cwd(), 'src/pages/Login.jsx')
  if (fs.existsSync(loginPath)) {
    let loginCode = fs.readFileSync(loginPath, 'utf8')
    const nextLogin = loginCode
      .replace(
        /const DEFAULT_QR_CREDS = \{ username: '[^']*', password: '[^']*' \};/,
        `const DEFAULT_QR_CREDS = { username: '${safeUser}', password: '${safePass}' };`
      )
    if (nextLogin !== loginCode) {
      fs.writeFileSync(loginPath, nextLogin, 'utf8')
      updatedFiles.push('src/pages/Login.jsx')
    }
  }

  const qrPath = path.resolve(process.cwd(), 'src/pages/QrAutoLogin.jsx')
  if (fs.existsSync(qrPath)) {
    let qrCode = fs.readFileSync(qrPath, 'utf8')
    const nextQr = qrCode
      .replace(
        /const DEFAULT_QR_USER = '[^']*';/,
        `const DEFAULT_QR_USER = '${safeUser}';`
      )
      .replace(
        /const DEFAULT_QR_PASS = '[^']*';/,
        `const DEFAULT_QR_PASS = '${safePass}';`
      )
    if (nextQr !== qrCode) {
      fs.writeFileSync(qrPath, nextQr, 'utf8')
      updatedFiles.push('src/pages/QrAutoLogin.jsx')
    }
  }

  return updatedFiles
}

async function localDeviceInfoMiddleware(req, res, next) {
  const pathname = String(req.url || '').split('?')[0]
  if (pathname === '/api/sync-qr-credentials' && req.method === 'POST') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameMachineAddress(req.socket?.remoteAddress)) {
      res.statusCode = 403
      res.end(JSON.stringify({ ok: false, error: 'Forbidden' }))
      return
    }
    let rawBody = ''
    req.on('data', (chunk) => {
      rawBody += chunk
      if (rawBody.length > 4096) rawBody = rawBody.slice(0, 4096)
    })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(rawBody || '{}')
        const u = String(parsed.username || '').trim()
        const p = String(parsed.password || '')
        if (!u || !p) {
          res.statusCode = 400
          res.end(JSON.stringify({ ok: false, error: 'Missing credentials' }))
          return
        }
        const updatedFiles = updateSourceQrDefaults(u, p)
        res.end(JSON.stringify({ ok: true, updatedFiles }))
      } catch (err) {
        res.statusCode = 500
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Sync failed' }))
      }
    })
    return
  }

  if (pathname !== '/api/system-device-info') return next()
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  const remoteAddr = req.socket?.remoteAddress
  if (isSameMachineAddress(remoteAddr)) {
    res.end(JSON.stringify(getLocalWindowsDevicePayload(remoteAddr)))
    return
  }
  const lanIp = normalizeIp(remoteAddr)
  const [lanHost, lanMac] = await Promise.all([
    resolveLanClientHostname(remoteAddr),
    resolveLanClientMac(remoteAddr),
  ])
  if (lanHost || lanMac || (lanIp && lanIp !== '127.0.0.1' && lanIp !== '::1')) {
    res.end(
      JSON.stringify({
        available: true,
        ...(lanHost || {}),
        ...(lanMac ? { macAddress: lanMac } : {}),
        ...(lanIp && lanIp !== '127.0.0.1' && lanIp !== '::1' ? { ipAddress: lanIp } : {}),
        source: lanHost?.source || (lanMac ? 'lan-arp' : 'lan-ip'),
      })
    )
    return
  }
  res.end(JSON.stringify({ available: false }))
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
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'firebase-vendor'
          if (id.includes('/exceljs/')) return 'exceljs-vendor'
          if (id.includes('/xlsx/')) return 'xlsx-vendor'
          if (id.includes('/jspdf') || id.includes('/html2canvas/')) return 'pdf-vendor'
          if (id.includes('/recharts/') || id.includes('/d3-')) return 'charts-vendor'
          if (id.includes('/tesseract.js/')) return 'ocr-vendor'
          if (id.includes('/lucide-react/') || id.includes('/react-icons/')) return 'icons-vendor'
          if (id.includes('/react-dom/') || id.includes('/react-router') || id.includes('/react/')) return 'react-vendor'
        },
      },
    },
  },
  server: {
    host: true, // เปิดให้ bind กับ IP ทุกตัวในเครื่อง (0.0.0.0)
    port: 5173, // เปลี่ยน port ได้ตามต้องการ
  },
})
