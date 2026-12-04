// Vercel serverless: pemulihan password tanpa email (pertanyaan keamanan).
// Env wajib: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (jangan pernah ditaruh di HTML).
const crypto = require('crypto');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';
const URL_ = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || (() => { try { const ref = JSON.parse(Buffer.from(KEY.split('.')[1], 'base64').toString()).ref; return ref ? 'https://' + ref + '.supabase.co' : ''; } catch (e) { return ''; } })()).replace(/\/$/, '');
const missing = () => [!KEY && 'SUPABASE_SERVICE_ROLE_KEY', !URL_ && 'SUPABASE_URL'].filter(Boolean).join(' + ');
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const norm = s => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');
const hash = (a, salt) => crypto.scryptSync(norm(a), salt, 32).toString('hex');
async function rest(path, opt) { const r = await fetch(URL_ + path, Object.assign({ headers: H }, opt)); const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} return { ok: r.ok, status: r.status, j }; }
async function uidOf(username) {
  if (!/^[a-z0-9_.-]{3,20}$/.test(username)) return null;
  const r = await rest('/rest/v1/profiles?username=eq.' + encodeURIComponent(username) + '&select=id&limit=1');
  return r.ok && r.j && r.j[0] ? r.j[0].id : null;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!URL_ || !KEY) return res.status(503).json({ error: 'not_configured', missing: missing() });
  const b = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch (e) { return {}; } })() : (req.body || {});
  const NF = { error: 'Username tidak ditemukan atau belum mengatur pemulihan' };
  try {
    if (b.action === 'set') {
      const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
      const u = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: KEY, Authorization: 'Bearer ' + tok } });
      if (!u.ok) return res.status(401).json({ error: 'Sesi tidak valid, masuk ulang' });
      const id = (await u.json()).id, q = String(b.question || '').trim(), a = norm(b.answer);
      if (q.length < 5 || q.length > 120) return res.status(400).json({ error: 'Pertanyaan 5-120 karakter' });
      if (a.length < 3 || a.length > 80) return res.status(400).json({ error: 'Jawaban 3-80 karakter' });
      const salt = crypto.randomBytes(16).toString('hex');
      const r = await rest('/rest/v1/recovery?on_conflict=user_id', { method: 'POST', headers: Object.assign({}, H, { Prefer: 'resolution=merge-duplicates' }), body: JSON.stringify({ user_id: id, question: q, salt, hash: hash(a, salt), attempts: 0, locked_until: null }) });
      return r.ok ? res.json({ ok: true }) : res.status(500).json({ error: 'Gagal menyimpan' });
    }
    const username = String(b.username || '').trim().toLowerCase(), id = await uidOf(username);
    if (!id) return res.status(404).json(NF);
    const rr = await rest('/rest/v1/recovery?user_id=eq.' + id + '&select=*&limit=1'), rec = rr.ok && rr.j && rr.j[0];
    if (!rec) return res.status(404).json(NF);
    if (b.action === 'question') return res.json({ question: rec.question });
    if (b.action === 'reset') {
      if (rec.locked_until && new Date(rec.locked_until) > new Date()) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
      const pw = String(b.password || ''); if (pw.length < 6 || pw.length > 72) return res.status(400).json({ error: 'Password baru 6-72 karakter' });
      const got = Buffer.from(hash(b.answer, rec.salt), 'hex'), want = Buffer.from(rec.hash, 'hex');
      if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
        const n = (rec.attempts || 0) + 1, lock = n >= 5;
        await rest('/rest/v1/recovery?user_id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ attempts: lock ? 0 : n, locked_until: lock ? new Date(Date.now() + 15 * 60000).toISOString() : null }) });
        return res.status(403).json({ error: lock ? 'Terlalu banyak percobaan. Dikunci 15 menit.' : 'Jawaban salah (' + n + '/5)' });
      }
      const up = await fetch(URL_ + '/auth/v1/admin/users/' + id, { method: 'PUT', headers: H, body: JSON.stringify({ password: pw }) });
      if (!up.ok) return res.status(500).json({ error: 'Gagal mengganti password' });
      await rest('/rest/v1/recovery?user_id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ attempts: 0, locked_until: null }) });
      return res.json({ ok: true });
    }
    return res.status(400).json({ error: 'action' });
  } catch (e) { return res.status(500).json({ error: 'Server error' }); }
};
