// Proxy kecil untuk Feed TikTok di Syranx: meneruskan feed/list dan feed/search ke tikwm.com
// (browser tidak boleh memanggil feed/search langsung karena diblokir CORS).
// Dipanggil: /api/tikwm?path=feed/search&keywords=...&count=12&cursor=0&hd=1
const UA = 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {}, path = String(Array.isArray(q.path) ? q.path[0] : q.path || '');
  if (path !== 'feed/search' && path !== 'feed/list') return res.status(400).send(JSON.stringify({ code: -1, msg: 'path tidak diizinkan' }));
  const qs = new URLSearchParams();
  Object.keys(q).forEach(k => { if (k !== 'path') qs.set(k, String(Array.isArray(q[k]) ? q[k][0] : q[k]).slice(0, 200)); });
  const call = async method => {
    const opt = { method, headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://www.tikwm.com/', Origin: 'https://www.tikwm.com' } };
    let u = 'https://www.tikwm.com/api/' + path;
    if (method === 'GET') u += '?' + qs.toString(); else { opt.headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'; opt.body = qs.toString(); }
    const r = await fetch(u, opt), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { status: r.status, j, t };
  };
  const order = path === 'feed/search' ? ['POST', 'GET'] : ['GET'];
  let last = null;
  try {
    for (let i = 0; i < order.length; i++) {
      if (i) await sleep(1100);
      last = await call(order[i]);
      if (last.j && last.j.code === 0 && last.j.data) return res.status(200).send(last.t);
    }
    const why = last && last.j && last.j.msg ? last.j.msg : (last ? 'HTTP ' + last.status + ' ' + String(last.t).replace(/\s+/g, ' ').slice(0, 60) : 'tanpa jawaban');
    return res.status(502).send(JSON.stringify({ code: -1, msg: 'tikwm menolak: ' + why }));
  } catch (e) {
    return res.status(502).send(JSON.stringify({ code: -1, msg: 'server gagal menghubungi tikwm' }));
  }
};
