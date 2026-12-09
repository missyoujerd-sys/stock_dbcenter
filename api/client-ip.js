function normalizeIp(raw = '') {
  return String(raw || '')
    .split(',')[0]
    .trim()
    .replace(/^::ffff:/i, '')
    .replace(/%.*$/, '');
}

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  const rawIp =
    req.headers['x-vercel-forwarded-for'] ||
    req.headers['x-forwarded-for'] ||
    req.headers['x-real-ip'] ||
    req.socket?.remoteAddress ||
    '';

  const ipAddress = normalizeIp(rawIp);
  res.status(200).json({
    available: Boolean(ipAddress),
    ipAddress,
    source: 'vercel-edge',
  });
}
