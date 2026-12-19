// POST /api/visa-request : stores a Dubai visa lead in Supabase.
// Env vars (Vercel): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const TYPES = ['not_sure', '30_single', '60_single', '30_multi', '60_multi'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const b = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});

  // honeypot: pretend success so bots don't retry
  if (clean(b.website, 50)) return res.status(200).json({ ok: true });

  const row = {
    name: clean(b.name, 120),
    email: clean(b.email, 160).toLowerCase(),
    phone: clean(b.phone, 30),
    nationality: clean(b.nationality, 60),
    travellers: parseInt(b.travellers, 10),
    arrive: clean(b.arrive, 10),
    depart: clean(b.depart, 10),
    visa_type: TYPES.includes(b.visa_type) ? b.visa_type : 'not_sure',
    notes: clean(b.notes, 600),
  };

  if (!row.name || !row.nationality) return bad(res, 'Please fill in all required fields.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) return bad(res, 'Please enter a valid email.');
  if (!/^\+?[0-9 ()-]{7,20}$/.test(row.phone)) return bad(res, 'Please enter a valid phone number.');
  if (!(row.travellers >= 1 && row.travellers <= 20)) return bad(res, 'Travellers must be between 1 and 20.');
  if (!isDate(row.arrive) || !isDate(row.depart) || row.depart < row.arrive) return bad(res, 'Please check your dates.');

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(500).json({ error: 'Service not configured.' });

  try {
    const r = await fetch(url.replace(/\/$/, '') + '/rest/v1/dubai_visa_requests', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    });
    if (!r.ok) return res.status(502).json({ error: 'Could not save your request. Please try again.' });
    await notify(row);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ error: 'Could not save your request. Please try again.' });
  }
};

// Email alert via Resend. Env: RESEND_API_KEY, NOTIFY_EMAIL, optional NOTIFY_FROM.
// Fail-soft: the lead is already saved, so an email error never fails the request.
async function notify(row) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL || 'bhardwajrishab000@gmail.com';
  if (!key) return;
  const text = [
    'New Dubai visa request',
    'Name: ' + row.name, 'Email: ' + row.email, 'Phone: ' + row.phone,
    'Nationality: ' + row.nationality, 'Travellers: ' + row.travellers,
    'Dates: ' + row.arrive + ' to ' + row.depart, 'Visa type: ' + row.visa_type,
    'Notes: ' + (row.notes || '-'),
  ].join('\n');
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.NOTIFY_FROM || 'onboarding@resend.dev', to: [to], reply_to: row.email, subject: 'Dubai visa request: ' + row.name + ' (' + row.travellers + ')', text }),
    });
  } catch (e) { /* ignore */ }
}

function safeParse(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
function bad(res, error) { return res.status(400).json({ error }); }
