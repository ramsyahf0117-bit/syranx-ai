// Proxy kecil untuk Feed TikTok di Syranx (hanya meneruskan feed/list dan feed/search ke tikwm.com).
// Taruh di folder api/ repo kamu: api/tikwm.js, lalu deploy ulang ke Vercel.
export default async function handler(req, res) {
  try {
    const { path = '', ...rest } = req.query || {};
    if (path !== 'feed/search' && path !== 'feed/list') {
      res.status(400).json({ code: -1, msg: 'path tidak diizinkan' });
      return;
    }
    const qs = new URLSearchParams();
    for (const k of Object.keys(rest)) qs.set(k, String(Array.isArray(rest[k]) ? rest[k][0] : rest[k]).slice(0, 200));
    const r = await fetch('https://www.tikwm.com/api/' + path + '?' + qs.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
        'Accept': 'application/json'
      }
    });
    const text = await r.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(text);
  } catch (e) {
    res.status(502).json({ code: -1, msg: 'proxy gagal menghubungi layanan' });
  }
}
