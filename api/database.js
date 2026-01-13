/*
═══════════════════════════════
            🔰 WANZ OFFICIAL
═══════════════════════════════
 ⚠️  JANGAN HAPUS CREDIT DEVELOPER
═══════════════════════════════
 📱 WhatsApp : wa.me/6283898286223
 📸 Instagram : instagram.com/wan_xzyaa
═══════════════════════════════
*/

const fetch = require('node-fetch');
const QRCode = require('qrcode');
const crypto = require('crypto');

// Konfigurasi Cashify sesuai dokumentasi
const config = {
  // Panel Pterodactyl
  domain: process.env.PTERODACTYL_DOMAIN || 'https://zoroxblank.kantinvps.my.id',
  apikey: process.env.PTERODACTYL_API_KEY || 'ptla_DcAWmgtPL3ybDJfolAchdMZZLsHZN704neMEiwT5zq3',
  capikey: process.env.PTERODACTYL_CLIENT_KEY || 'ptlc_dmBiCdoEojwB0wYhmup4sM2lBTmDCXGQMbcXpEnmgvS',
  eggid: process.env.EGG_ID || '15',
  nestid: process.env.NEST_ID || '5',
  location: process.env.LOCATION_ID || '1',
  
  // Cashify API v2
  licenseKey: process.env.CASHIFY_LICENSE_KEY || 'cashify_dd4b6896be3aca9beca57c8faec3a756330498b189839d687f458aa022d9da61',
  qrisId: process.env.CASHIFY_QRIS_ID || '5aac1f99-4f5d-4352-bdd3-8da5470f4a44',
  packageIds: process.env.CASHIFY_PACKAGE_IDS ? JSON.parse(process.env.CASHIFY_PACKAGE_IDS) : ['id.dana', 'com.ovo.app', 'com.google.android.apps.nbu.paisa.user'],
  
  // API Endpoints (v2)
  qrisEndpoint: 'https://cashify.my.id/api/generate/v2/qris',
  qrisCheck: 'https://cashify.my.id/api/generate/check-status',
  qrisCancel: 'https://cashify.my.id/api/generate/cancel-status',
  qrisList: 'https://cashify.my.id/api/generate/list',
  
  // Settings
  DEFAULT_QRIS_EXPIRE_MINUTES: Number(process.env.QRIS_EXPIRE_MINUTES || 15),
  DEBUG: (process.env.DEBUG === '1' || process.env.DEBUG === 'true') || false,
  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  RATE_LIMIT_MAX: Number(process.env.RATE_LIMIT_MAX || 10),
  
  // Telegram untuk notifikasi
  TELEGRAM_TOKEN: process.env.TELEGRAM_TOKEN || '8385900567:AAGY2tT9NvpHoDDkiLLdWHO-lXoWcyEjJh4',
  TELEGRAM_CHATID: process.env.TELEGRAM_CHATID || '7950114253'
};

const PACKAGES = {
  "1gb":  { ram: 1024,  disk: 10240,   cpu: 100,  name: "1 GB",  price: 1000,  desc: "Paket starter untuk belajar & testing" },
  "2gb":  { ram: 2048,  disk: 20480,   cpu: 200,  name: "2 GB",  price: 2000,  desc: "Cocok untuk bot sederhana & website kecil" },
  "3gb":  { ram: 3072,  disk: 30720,   cpu: 300,  name: "3 GB",  price: 3000,  desc: "Stabil untuk website medium & API" },
  "4gb":  { ram: 4096,  disk: 40960,   cpu: 400,  name: "4 GB",  price: 4000,  desc: "Performa bagus untuk aplikasi yang lebih berat" },
  "5gb":  { ram: 5120,  disk: 51200,   cpu: 500,  name: "5 GB",  price: 5000,  desc: "Powerful untuk server game kecil & aplikasi besar" },
  "6gb":  { ram: 6144,  disk: 61440,   cpu: 600,  name: "6 GB",  price: 5600,  desc: "Tangguh untuk website traffic tinggi" },
  "7gb":  { ram: 7168,  disk: 71680,   cpu: 700,  name: "7 GB",  price: 6700,  desc: "Cocok untuk sistem menengah ke atas" },
  "8gb":  { ram: 8192,  disk: 81920,   cpu: 800,  name: "8 GB",  price: 7800,  desc: "Ideal untuk e-commerce & sistem besar" },
  "9gb":  { ram: 9216,  disk: 92160,   cpu: 900,  name: "9 GB",  price: 8900,  desc: "Performa tinggi untuk project demanding" },
  "10gb": { ram: 10240, disk: 102400,  cpu: 1000, name: "10 GB", price: 9100, desc: "Maximal untuk project enterprise & layanan besar" },
  "unlimited": { ram: 0, disk: 0, cpu: 0, name: "Unlimited", price: 10000, desc: "Paket tanpa batas untuk full performance" },
  "reseller":  { ram: 0, disk: 0, cpu: 0, name: "Reseller",  price: 15000, desc: "Khusus reseller — bisa jualan panel sendiri" }
};

const rateStore = new Map();
const transactions = new Map(); // Untuk simpan transaksi sementara

// Rate Limiting
function checkRateLimit(ip) {
  const now = Date.now();
  const rec = rateStore.get(ip);
  if (!rec) {
    rateStore.set(ip, { count: 1, windowStart: now });
    return { ok: true };
  }
  if (now - rec.windowStart > config.RATE_LIMIT_WINDOW_MS) {
    rateStore.set(ip, { count: 1, windowStart: now });
    return { ok: true };
  }
  if (rec.count >= config.RATE_LIMIT_MAX) {
    return { ok: false, retryAfterMs: rec.windowStart + config.RATE_LIMIT_WINDOW_MS - now };
  }
  rec.count++;
  return { ok: true };
}

// Utility Functions
function timeout(ms) { return new Promise(r => setTimeout(r, ms)); }
function logDebug(...args) { if (config.DEBUG) console.log('[DEBUG]', ...args); }
function maskSecret(s) { if (!s) return '<<empty>>'; if (s.length < 8) return '***'; return s.slice(0,6) + '...' + s.slice(-4); }

function fmtWIB(iso) {
  try {
    return new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  } catch (e) {
    return iso;
  }
}

async function sendToTelegram(msg) {
  if (!config.TELEGRAM_TOKEN || !config.TELEGRAM_CHATID) return;
  try {
    await fetch(`https://api.telegram.org/bot${config.TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({
        chat_id: config.TELEGRAM_CHATID,
        text: msg,
        parse_mode: 'HTML'
      })
    });
  } catch (e) {
    console.error('sendToTelegram error:', e.message);
  }
}

async function fetchWithRetries(url, options = {}, { timeoutMs = 15000, retries = 2, retryDelayMs = 500 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const opts = Object.assign({}, options, { signal: controller.signal });
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      logDebug(`fetch attempt ${attempt+1}/${retries+1} -> ${url}`);
      const res = await fetch(url, opts);
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      logDebug(`fetch error attempt ${attempt+1}:`, err && err.message);
      if (attempt < retries) await timeout(retryDelayMs * (attempt+1));
    }
  }
  throw lastErr;
}

async function safeParseResponse(res) {
  try {
    const json = await res.json();
    return { ok: true, body: json, status: res.status };
  } catch (err) {
    try {
      const txt = await res.text();
      return { ok: true, body: { __rawText: txt }, status: res.status };
    } catch (e) {
      return { ok: false, error: 'parse_failed' };
    }
  }
}

async function generateQrImageDataUrl(qrString) {
  if (!qrString) return null;
  try {
    const buf = await QRCode.toBuffer(qrString, { 
      type: 'png', 
      width: 420, 
      margin: 1,
      color: {
        dark: '#7b61ff',
        light: '#060712'
      }
    });
    return 'data:image/png;base64,' + buf.toString('base64');
  } catch (e) {
    logDebug('QR gen failed:', e && e.message);
    return null;
  }
}

function getField(obj, ...names) { 
  if (!obj) return null; 
  for (const n of names) if (obj[n] !== undefined && obj[n] !== null) return obj[n]; 
  return null; 
}

// ============ CREATE PANEL FUNCTION ============
async function CreatePanel(paketKey, username) {
  if (!paketKey) throw new Error('paketKey required');
  if (!username) throw new Error('username required');

  const key = String(paketKey).toLowerCase();
  const pkg = PACKAGES[key];
  if (!pkg) throw new Error('Paket tidak ditemukan: ' + paketKey);

  if (key === 'reseller') {
    return { reseller: true, message: 'Reseller detected. Manual handling required.' };
  }

  const memory = pkg.ram ? String(pkg.ram) : "0";
  const disk = pkg.disk ? String(pkg.disk) : "0";
  const cpu = pkg.cpu ? String(pkg.cpu) : "0";

  const password = crypto.randomBytes(6).toString('hex');
  const email = `${username}_${Date.now()}@wanzpanel.dev`;

  // Check panel accessibility
  try {
    const ping = await fetchWithRetries(config.domain.replace(/\/$/, '') + "/api/application/nodes", {
      headers: { 'Authorization': 'Bearer ' + config.apikey }
    }, { timeoutMs: 8000, retries: 0 });

    if (!ping.ok) {
      throw new Error('Domain panel tidak bisa diakses, hubungi admin untuk domain baru.');
    }
  } catch (err) {
    throw new Error('Domain panel tidak bisa diakses / timeout: ' + (err.message || err));
  }

  // Check if username already exists
  const checkUrl = `${config.domain.replace(/\/$/, '')}/api/application/users?filter[email]=${encodeURIComponent(email)}`;
  try {
    const checkResp = await fetchWithRetries(checkUrl, {
      headers: { 'Authorization': 'Bearer ' + config.apikey, 'Accept': 'application/json' }
    }, { timeoutMs: 10000, retries: 1 });

    const checkParsed = await safeParseResponse(checkResp);
    if (checkResp.ok && checkParsed.body && checkParsed.body.data && checkParsed.body.data.length > 0) {
      throw new Error('Username sudah digunakan, silakan pilih username lain.');
    }
  } catch (err) {
    if (/Username sudah digunakan/.test(err.message)) throw err;
  }

  // Create user
  const urlUser = `${config.domain.replace(/\/$/, '')}/api/application/users`;
  const userResp = await fetchWithRetries(urlUser, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apikey
    },
    body: JSON.stringify({
      email,
      username,
      first_name: username,
      last_name: username,
      password
    })
  }, { timeoutMs: 20000, retries: 2, retryDelayMs: 600 });

  const parsedUser = await safeParseResponse(userResp);
  if (!userResp.ok) {
    const detail = parsedUser.body || parsedUser.error || 'no details';
    throw new Error('Gagal membuat user: ' + JSON.stringify(detail));
  }

  const userData = parsedUser.body;
  const userObj = getField(userData, 'attributes') || getField(userData, 'data') || userData;
  const userId = getField(userObj, 'id') || getField(userObj, 'user', 'user_id') || null;
  if (!userId) throw new Error('User dibuat, tapi ID tidak ditemukan (konfigurasi panel failed).');

  // Get egg configuration
  let startup_cmd = 'npm start';
  try {
    const eggUrl = `${config.domain.replace(/\/$/, '')}/api/application/nests/${config.nestid}/eggs/${config.eggid}`;
    const eggResp = await fetchWithRetries(eggUrl, {
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + config.apikey }
    }, { timeoutMs: 15000, retries: 1 });

    const parsedEgg = await safeParseResponse(eggResp);
    const eggData = parsedEgg.body || {};
    startup_cmd = getField(eggData, 'attributes')?.startup || 'npm start';
  } catch (err) {
    throw new Error('Gagal mengambil konfigurasi Egg (panel gagal).');
  }

  // Create server
  const serverUrl = `${config.domain.replace(/\/$/, '')}/api/application/servers`;
  const serverBody = {
    name: username,
    user: userId,
    egg: parseInt(config.eggid),
    docker_image: 'ghcr.io/parkervcp/yolks:nodejs_18',
    startup: startup_cmd,
    environment: { INST: 'npm', USER_UPLOAD: '0', AUTO_UPDATE: '0', CMD_RUN: 'npm start' },
    limits: { memory, swap: 0, disk, io: 500, cpu },
    feature_limits: { databases: 0, backups: 0, allocations: 0 },
    deploy: { locations: [parseInt(config.location)], dedicated_ip: false, port_range: [] }
  };

  const serverResp = await fetchWithRetries(serverUrl, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + config.apikey
    },
    body: JSON.stringify(serverBody)
  }, { timeoutMs: 25000, retries: 2, retryDelayMs: 800 });

  const parsedServer = await safeParseResponse(serverResp);
  if (!serverResp.ok) {
    const detail = parsedServer.body || parsedServer.error || 'no details';
    throw new Error('Konfigurasi panel failed saat buat server: ' + JSON.stringify(detail));
  }

  const serverData = parsedServer.body;
  const serverAttrs = getField(serverData, 'attributes') || getField(serverData, 'data')?.attributes || serverData;
  const serverId = getField(serverAttrs, 'id') || getField(serverAttrs, 'identifier') || null;

  // Send notification to Telegram
  const telegramMsg = `
🎉 <b>PANEL BARU DIBUAT</b>

👤 <b>Username</b>: <code>${username}</code>
🔑 <b>Password</b>: <code>${password}</code>
📦 <b>Paket</b>: ${pkg.name}
🌐 <b>Domain</b>: ${config.domain}
🆔 <b>User ID</b>: ${userId}
🖥️ <b>Server ID</b>: ${serverId}

⏰ <b>Waktu (WIB)</b>: ${fmtWIB(new Date().toISOString())}

━━━━━━━━━━━━━━━━━━━━
<i>Notifikasi otomatis dari sistem</i> 💻
`;

  await sendToTelegram(telegramMsg);

  return {
    userId,
    serverId,
    username: getField(userObj, 'username') || username,
    password,
    paket: pkg.name || paketKey,
    domain: config.domain
  };
}

// ============ MAIN HANDLER ============
module.exports = async (req, res) => {
  try {
    // CORS headers
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      return res.status(200).end();
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Rate limiting
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
    const rl = checkRateLimit(ip);
    if (!rl.ok) {
      const retryAfterSec = Math.ceil((rl.retryAfterMs || 0) / 1000) || 30;
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ ok: false, error: 'Too many requests', retryAfterSec });
    }

    const action = req.query?.action ? String(req.query.action) : null;

    // ============ TOTAL ORDERS ============
    if (action === "total-orders") {
      // Simulate total orders from history
      const total = Math.floor(Math.random() * 500) + 100; // Demo data
      return res.json({ total });
    }

    // ============ CHECK SERVER STATUS ============
    if (action === 'status') {
      try {
        // Check if panel is accessible
        const testUrl = `${config.domain}/api/application/users`;
        const testResp = await fetch(testUrl, {
          headers: { 
            'Authorization': `Bearer ${config.apikey}`,
            'Accept': 'application/json'
          },
          timeout: 5000
        }).catch(() => null);

        const isOnline = testResp && testResp.ok;
        
        return res.status(200).json({
          status: isOnline ? 'online' : 'offline',
          timestamp: new Date().toISOString(),
          message: isOnline ? 'Server berjalan normal' : 'Server sedang offline'
        });

      } catch (e) {
        return res.status(200).json({
          status: 'offline',
          timestamp: new Date().toISOString(),
          message: 'Tidak dapat terhubung ke server'
        });
      }
    }

    // ============ CREATE QRIS (v2) ============
    if (action === 'create-qris' && req.method === 'POST') {
      const body = req.body || {};
      const productKey = body.productKey;
      const username = body.username;

      if (!productKey || !username) {
        return res.status(400).json({ ok: false, error: 'productKey and username required' });
      }
      if (!/^[a-zA-Z0-9_]{3,15}$/.test(username)) {
        return res.status(400).json({ ok: false, error: 'username invalid (3-15 a-zA-Z0-9_)' });
      }

      const pkg = PACKAGES[String(productKey).toLowerCase()];
      if (!pkg) return res.status(400).json({ ok: false, error: 'Invalid productKey' });

      if (!config.licenseKey) return res.status(500).json({ ok: false, error: 'Server misconfigured: LICENSE_KEY missing' });
      if (!config.qrisId) return res.status(500).json({ ok: false, error: 'Server misconfigured: QRIS_ID missing' });

      const amount = pkg.price;

      // Payload sesuai dokumentasi Cashify v2
      const payload = {
        qr_id: config.qrisId,
        amount: amount,
        useUniqueCode: true,
        packageIds: config.packageIds,
        expiredInMinutes: config.DEFAULT_QRIS_EXPIRE_MINUTES,
        qrType: "dynamic",
        paymentMethod: "qris",
        useQris: true,
        metadata: { 
          username, 
          productKey,
          productName: pkg.name,
          timestamp: new Date().toISOString()
        }
      };

      logDebug('create-qris v2 payload:', payload);

      let resp;
      try {
        resp = await fetchWithRetries(config.qrisEndpoint, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json', 
            'x-license-key': config.licenseKey 
          },
          body: JSON.stringify(payload)
        }, { timeoutMs: 15000, retries: 2, retryDelayMs: 500 });
      } catch (err) {
        console.error('Cashify generate v2 error:', err && err.message);
        return res.status(502).json({ 
          ok: false, 
          error: 'Cashify generate request failed', 
          details: err && err.message 
        });
      }

      const parsed = await safeParseResponse(resp);
      if (!resp.ok) {
        return res.status(502).json({ 
          ok: false, 
          error: 'Cashify error', 
          status: resp.status, 
          details: parsed.body || parsed.error 
        });
      }

      const data = parsed.body?.data || parsed.body || {};
      
      // Extract data sesuai dokumentasi
      const transactionId = getField(data, 'transactionId', 'trxId', 'transaction_id') || `wanz-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const qr_string = getField(data, 'qr_string', 'qr', 'qrString') || null;
      const originalAmount = getField(data, 'originalAmount', 'amount') || amount;
      const totalAmount = getField(data, 'totalAmount', 'total') || originalAmount;
      const uniqueNominal = getField(data, 'uniqueNominal', 'uniqueCode') || 0;
      const expiredAt = getField(data, 'expiredAt', 'expired_at') || new Date(Date.now() + config.DEFAULT_QRIS_EXPIRE_MINUTES * 60000).toISOString();
      const status = getField(data, 'status') || 'pending';

      // Generate QR image
      let qrImage = null;
      if (data.qrImage) {
        const raw = data.qrImage;
        qrImage = raw && String(raw).startsWith('data:') ? raw : 'data:image/png;base64,' + raw;
      } else if (qr_string) {
        qrImage = await generateQrImageDataUrl(qr_string);
      }

      // Store transaction temporarily
      transactions.set(transactionId, {
        productKey,
        username,
        pkg,
        amount: totalAmount,
        status,
        createdAt: new Date().toISOString(),
        expiresAt: expiredAt
      });

      // Send Telegram notification
      const telegramMsg = `
💰 <b>TRANSAKSI BARU DIBUAT</b>

👤 <b>Username</b>: <code>${username}</code>
📦 <b>Paket</b>: ${pkg.name}
💵 <b>Nominal</b>: Rp ${Number(totalAmount).toLocaleString('id-ID')}
🆔 <b>Trx ID</b>: <code>${transactionId}</code>
⏰ <b>Expired</b>: ${fmtWIB(expiredAt)}

━━━━━━━━━━━━━━━━━━━━
<i>Notifikasi otomatis dari sistem</i> 💻
`;

      await sendToTelegram(telegramMsg);

      return res.status(200).json({
        ok: true,
        transactionId,
        qr_string,
        qr_image: qrImage,
        originalAmount,
        totalAmount,
        uniqueNominal,
        expiredAt,
        status,
        packageIds: config.packageIds,
        useUniqueCode: true,
        metadata: {
          username,
          productKey,
          productName: pkg.name
        }
      });
    }

    // ============ CHECK STATUS ============
    if (action === 'check-status' && req.method === 'POST') {
      const body = req.body || {};
      const transactionId = body.transactionId;
      const productKey = body.productKey;
      const username = body.username;

      if (!transactionId) return res.status(400).json({ ok: false, error: 'transactionId required' });
      if (!config.licenseKey) return res.status(500).json({ ok: false, error: 'Server misconfigured: LICENSE_KEY missing' });

      // First check Cashify API
      let cashifyResponse;
      try {
        const resp = await fetchWithRetries(config.qrisCheck, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json', 
            'x-license-key': config.licenseKey 
          },
          body: JSON.stringify({ transactionId })
        }, { timeoutMs: 10000, retries: 1, retryDelayMs: 300 });

        cashifyResponse = await safeParseResponse(resp);
      } catch (err) {
        console.error('Cashify check-status error:', err && err.message);
        // Fallback to local transaction check
        const localTx = transactions.get(transactionId);
        if (localTx) {
          return res.status(200).json({
            ok: true,
            status: localTx.status || 'pending',
            transactionId,
            amount: localTx.amount,
            local: true
          });
        }
        return res.status(200).json({ 
          ok: true, 
          status: 'pending', 
          transactionId,
          message: 'Menggunakan status lokal' 
        });
      }

      const rawData = cashifyResponse.body || {};
      const data = rawData.data || rawData;
      const status = getField(data, 'status') || 'pending';

      // Update local transaction status
      const localTx = transactions.get(transactionId);
      if (localTx) {
        localTx.status = status;
        localTx.lastChecked = new Date().toISOString();
        transactions.set(transactionId, localTx);
      }

      // If payment is successful, create panel
      if (status === 'paid' || status === 'success') {
        if (!productKey || !username) {
          return res.status(200).json({ 
            ok: true, 
            status, 
            message: 'Pembayaran berhasil, tapi data produk tidak lengkap' 
          });
        }

        // Handle reseller package
        if (String(productKey).toLowerCase() === 'reseller') {
          const resellerMsg = `
🎉 <b>RESELLER BARU</b>

👤 <b>Username</b>: <code>${username}</code>
🆔 <b>Trx ID</b>: <code>${transactionId}</code>
💵 <b>Amount</b>: Rp 15,000
⏰ <b>Waktu</b>: ${fmtWIB(new Date().toISOString())}

━━━━━━━━━━━━━━━━━━━━
<i>Segera hubungi customer untuk proses reseller</i> 📞
`;

          await sendToTelegram(resellerMsg);

          return res.status(200).json({
            ok: true,
            status: 'paid',
            reseller: true,
            resellerGroupLink: "https://chat.whatsapp.com/CcHCBX5pNlWL1cKwagVkNV",
            message: "Reseller payment detected. Please join the reseller group."
          });
        }

        try {
          // Create panel
          const panel = await CreatePanel(productKey, username);
          
          // Send success notification
          const successMsg = `
✅ <b>PEMBAYARAN BERHASIL & PANEL DIBUAT</b>

👤 <b>Username</b>: <code>${username}</code>
🔑 <b>Password</b>: <code>${panel.password}</code>
📦 <b>Paket</b>: ${panel.paket}
🆔 <b>Trx ID</b>: <code>${transactionId}</code>
🌐 <b>Login URL</b>: ${panel.domain}/auth/login

━━━━━━━━━━━━━━━━━━━━
<i>Panel berhasil dibuat otomatis</i> 🎉
`;

          await sendToTelegram(successMsg);

          // Clean up transaction from memory
          transactions.delete(transactionId);

          return res.status(200).json({
            ok: true,
            status: 'paid',
            panel,
            transactionId,
            message: 'Panel berhasil dibuat',
            raw: rawData
          });
        } catch (err) {
          console.error('CreatePanel error:', err && (err.stack || err.message));
          
          const errorMsg = `
❌ <b>PEMBAYARAN BERHASIL TAPI PANEL GAGAL</b>

👤 <b>Username</b>: <code>${username}</code>
🆔 <b>Trx ID</b>: <code>${transactionId}</code>
📦 <b>Paket</b>: ${productKey}
💻 <b>Error</b>: ${err.message}

━━━━━━━━━━━━━━━━━━━━
<i>Segera buat panel manual untuk customer ini!</i> ⚠️
`;

          await sendToTelegram(errorMsg);

          return res.status(500).json({ 
            ok: false, 
            error: 'CreatePanel failed', 
            details: err && err.message,
            transactionId,
            status: 'paid_but_panel_failed'
          });
        }
      }

      // Return status for pending/other states
      return res.status(200).json({
        ok: true,
        status,
        transactionId,
        amount: getField(data, 'amount', 'totalAmount'),
        expiredAt: getField(data, 'expiredAt', 'expired_at'),
        raw: rawData
      });
    }

    // ============ CANCEL TRANSACTION ============
    if (action === 'cancel-transaction' && req.method === 'POST') {
      const body = req.body || {};
      const transactionId = body.transactionId;

      if (!transactionId) return res.status(400).json({ ok: false, error: 'transactionId required' });
      if (!config.licenseKey) return res.status(500).json({ ok: false, error: 'Server misconfigured: LICENSE_KEY missing' });

      try {
        const resp = await fetchWithRetries(config.qrisCancel, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json', 
            'x-license-key': config.licenseKey 
          },
          body: JSON.stringify({ transactionId })
        }, { timeoutMs: 10000, retries: 1 });

        const parsed = await safeParseResponse(resp);
        
        // Remove from local transactions
        transactions.delete(transactionId);

        return res.status(200).json({
          ok: true,
          message: 'Transaksi dibatalkan',
          transactionId,
          data: parsed.body
        });
      } catch (err) {
        console.error('Cancel transaction error:', err);
        return res.status(200).json({
          ok: true,
          message: 'Transaksi dianggap dibatalkan (local)',
          transactionId
        });
      }
    }

    // ============ SEND VISITOR NOTIFICATION ============
    if (action === 'visitor-notification') {
      const visitorIp = ip;
      const ua = req.headers['user-agent'] || 'unknown';
      const timeWIB = fmtWIB(new Date().toISOString());

      const msg = `
👋 <b>Halo kak!</b> ada pengunjung baru nih

🌐 <b>Website</b>: Order Panel
📡 <b>IP Address</b>: <code>${visitorIp}</code>
🖥️ <b>Device/UA</b>: <code>${ua.substring(0, 100)}</code>
📅 <b>Tanggal & Jam (WIB)</b>: ${timeWIB}

━━━━━━━━━━━━━━━━━━━━
<i>Notifikasi otomatis dari sistem</i> 💻
`;

      await sendToTelegram(msg);
      
      return res.status(200).json({ ok: true, message: 'Notification sent' });
    }

    // ============ DEFAULT RESPONSE ============
    return res.status(404).json({ 
      ok: false, 
      error: 'Invalid action', 
      availableActions: [
        'status', 
        'create-qris', 
        'check-status', 
        'cancel-transaction',
        'total-orders',
        'visitor-notification'
      ] 
    });

  } catch (err) {
    console.error('database.js ERROR:', err && (err.stack || err.message || err));
    return res.status(500).json({ 
      ok: false, 
      error: 'Internal server error',
      message: err && err.message ? err.message : 'Unknown error'
    });
  }
};
