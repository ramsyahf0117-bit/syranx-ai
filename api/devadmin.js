// Vercel serverless: aksi admin khusus role developer (reset password / hapus akun).
// Env wajib: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';
const URL_ = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || (() => { try { const ref = JSON.parse(Buffer.from(KEY.split('.')[1], 'base64').toString()).ref; return ref ? 'https://' + ref + '.supabase.co' : ''; } catch (e) { return ''; } })()).replace(/\/$/, '');
const missing = () => [!KEY && 'SUPABASE_SERVICE_ROLE_KEY', !URL_ && 'SUPABASE_URL'].filter(Boolean).join(' + ');
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function rest(path, opt) { const r = await fetch(URL_ + path, Object.assign({ headers: H }, opt)); const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} return { ok: r.ok, j }; }
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!URL_ || !KEY) return res.status(503).json({ error: 'not_configured', missing: missing() });
  const b = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch (e) { return {}; } })() : (req.body || {});
  try {
    const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const u = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + tok } });
    if (!u.ok) return res.status(401).json({ error: 'Sesi tidak valid' });
    const me = (await u.json()).id;
    const mr = await rest('/rest/v1/profiles?id=eq.' + me + '&select=role&limit=1');
    if (!(mr.ok && mr.j && mr.j[0] && mr.j[0].role === 'developer')) return res.status(403).json({ error: 'Khusus developer' });
    const t = String(b.target || ''); if (!UUID.test(t)) return res.status(400).json({ error: 'target' });
    if (t === me) return res.status(400).json({ error: 'Tidak bisa pada akun sendiri' });
    const tr = await rest('/rest/v1/profiles?id=eq.' + t + '&select=role,username&limit=1');
    if (tr.ok && tr.j && tr.j[0] && tr.j[0].role === 'developer') return res.status(403).json({ error: 'Akun developer dilindungi' });
    if (b.action === 'reset') {
      const pw = String(b.password || ''); if (pw.length < 6 || pw.length > 72) return res.status(400).json({ error: 'Password 6-72 karakter' });
      const up = await fetch(URL_ + '/auth/v1/admin/users/' + t, { method: 'PUT', headers: H, body: JSON.stringify({ password: pw }) });
      return up.ok ? res.json({ ok: true }) : res.status(500).json({ error: 'Gagal reset password' });
    }
    if (b.action === 'delete') {
      let d = await fetch(URL_ + '/auth/v1/admin/users/' + t, { method: 'DELETE', headers: H });
      if (!d.ok) { await rest('/rest/v1/profiles?id=eq.' + t, { method: 'DELETE' }); d = await fetch(URL_ + '/auth/v1/admin/users/' + t, { method: 'DELETE', headers: H }); }
      if (!d.ok) return res.status(500).json({ error: 'Gagal hapus akun (ada data terkait)' });
      await rest('/rest/v1/profiles?id=eq.' + t, { method: 'DELETE' });
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: 'action' });
  } catch (e) { return res.status(500).json({ error: 'Server error' }); }
};
