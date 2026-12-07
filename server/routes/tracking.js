// Daily conversion tracking check.
// Every workday the tracking specialist runs the active steps for each active tracking client and
// proves each one with at least one screenshot. A broken step opens an issue (trk_issues) that stays
// open until the step is checked Working again or fixed from the Issues page with a screenshot.
// Screenshots are compressed in the browser and stored as files (not in the DB).
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { db } = require('../db/database');

const router = express.Router();
const SECRET = process.env.JWT_SECRET || 'infinix_secret_key_v2';

const SHOT_DIR = process.env.RENDER ? '/var/data/tracking-shots' : path.join(__dirname, '..', 'uploads', 'tracking-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const PLATFORMS = ['site', 'google', 'meta'];
const STATUSES = ['working', 'broken'];
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const KINDS = ['standard', 'phone_match'];

// Phone number match steps: one number + at least one screenshot per source.
const PHONE_SLOTS = [['landing', 'Landing page'], ['ads', 'Google Ads call asset'], ['ghl', 'GHL']];
// Compare on the last 10 digits so "+1 (555) 123-4567" and "555.123.4567" count as the same number.
const phoneKey = v => String(v || '').replace(/\D/g, '').slice(-10);
function cleanNumbers(raw) {
  const out = {};
  PHONE_SLOTS.forEach(([k]) => { out[k] = String(raw?.[k] || '').trim(); });
  return out;
}
const numbersMatch = n => PHONE_SLOTS.every(([k]) => phoneKey(n[k]) && phoneKey(n[k]) === phoneKey(n.landing));
const parseNumbers = v => { if (!v) return null; try { return JSON.parse(v); } catch { return null; } };
const checkOut = (c, shots) => ({ ...c, numbers: parseNumbers(c.numbers), shots });

// ─── helpers ─────────────────────────────────────────────────────────────────

function getRequestUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    return db.prepare('SELECT id, name, role FROM app_users WHERE id = ? AND active = 1').get(payload.id) || null;
  } catch { return null; }
}

const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const nowIso = () => new Date().toISOString();
const clean = v => (typeof v === 'string' ? v.trim() : v) || null;

function settings() {
  const out = {};
  db.prepare('SELECT key, value FROM trk_settings').all().forEach(r => { out[r.key] = r.value; });
  return {
    due_time: out.due_time || '13:00',
    workdays: (out.workdays || '1,2,3,4,5').split(',').filter(Boolean).map(Number),
    retention_days: Number(out.retention_days) || 90,
    inform_name: out.inform_name || 'your manager',
  };
}

// Decode a data: URL from the browser and write it to disk. Returns the trk_shots columns.
function writeImage(dataUrl) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/s.exec(dataUrl || '');
  if (!m) throw Object.assign(new Error('Screenshots must be JPEG, PNG or WebP images'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw Object.assign(new Error('Empty screenshot'), { status: 400 });
  if (buf.length > MAX_IMAGE_BYTES) throw Object.assign(new Error('A screenshot is too large (max 6 MB)'), { status: 400 });
  const ext = m[1] === 'jpeg' || m[1] === 'jpg' ? 'jpg' : m[1];
  const file = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(SHOT_DIR, file), buf);
  return { file, bytes: buf.length };
}

function saveImages(images, cols) {
  const ins = db.prepare(`INSERT INTO trk_shots (check_id, issue_id, kind, status, file, width, height, bytes, uploaded_by, created_at, slot)
    VALUES (@check_id, @issue_id, @kind, @status, @file, @width, @height, @bytes, @uploaded_by, @created_at, @slot)`);
  return images.map(img => {
    const src = typeof img === 'string' ? { data: img } : img || {};
    const { file, bytes } = writeImage(src.data);
    const slot = PHONE_SLOTS.some(([k]) => k === src.slot) ? src.slot : null;
    ins.run({ check_id: null, issue_id: null, status: null, width: Number(src.width) || null, height: Number(src.height) || null, ...cols, file, bytes, slot, created_at: nowIso() });
    return file;
  });
}

const shotOut = s => ({
  id: s.id, kind: s.kind, status: s.status, check_id: s.check_id, issue_id: s.issue_id, slot: s.slot || null,
  url: s.file ? `/tracking/shots/${s.file}` : null, expired: !s.file,
  width: s.width, height: s.height, uploaded_by: s.uploaded_by, created_at: s.created_at,
});

const CLIENT_SELECT = `
  SELECT c.*, a.name AS gads_account_name, f.name AS meta_account_name
  FROM trk_clients c
  LEFT JOIN accounts a ON a.id = c.gads_account_id
  LEFT JOIN fb_ad_accounts f ON f.id = c.meta_account_id`;

function clientOut(c) {
  return {
    ...c,
    active: !!c.active,
    has_google: !!c.gads_account_id,
    has_meta: !!c.meta_account_id,
  };
}

const stepApplies = (step, client) =>
  step.platform === 'site' || (step.platform === 'google' && client.has_google) || (step.platform === 'meta' && client.has_meta);

const ISSUE_SELECT = `
  SELECT i.*, c.name AS client_name, s.label AS step_label, s.platform AS step_platform
  FROM trk_issues i
  LEFT JOIN trk_clients c ON c.id = i.client_id
  LEFT JOIN trk_steps s ON s.id = i.step_id`;

function issuesWithShots(rows) {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const shots = db.prepare(`SELECT * FROM trk_shots WHERE issue_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`).all(...ids);
  return rows.map(r => ({ ...r, shots: shots.filter(s => s.issue_id === r.id).map(shotOut) }));
}

// ─── auth: everything below needs a signed-in user ───────────────────────────

// Screenshot files are served without auth (an <img> can't send a header); names are random UUIDs.
router.get('/shots/:file', (req, res) => {
  const { file } = req.params;
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file)) return res.status(404).end();
  const full = path.join(SHOT_DIR, file);
  if (!fs.existsSync(full)) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(full);
});

router.use((req, res, next) => {
  const user = getRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in again' });
  req.user = user;
  next();
});

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}

function handle(fn) {
  return (req, res) => {
    try { fn(req, res); } catch (e) {
      console.error('[tracking]', e);
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong' });
    }
  };
}

// ─── settings ────────────────────────────────────────────────────────────────

router.get('/settings', handle((req, res) => res.json(settings())));

router.patch('/settings', adminOnly, handle((req, res) => {
  const b = req.body || {};
  const set = db.prepare('INSERT INTO trk_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  if (b.due_time !== undefined) {
    if (!/^\d{2}:\d{2}$/.test(b.due_time)) return res.status(400).json({ error: 'Due time must be HH:MM' });
    set.run('due_time', b.due_time);
  }
  if (b.workdays !== undefined) {
    const days = [...new Set((b.workdays || []).map(Number).filter(d => d >= 0 && d <= 6))].sort();
    if (!days.length) return res.status(400).json({ error: 'Pick at least one workday' });
    set.run('workdays', days.join(','));
  }
  if (b.retention_days !== undefined) {
    const n = Math.round(Number(b.retention_days));
    if (!(n >= 7 && n <= 3650)) return res.status(400).json({ error: 'Keep screenshots between 7 and 3650 days' });
    set.run('retention_days', String(n));
  }
  if (b.inform_name !== undefined) {
    if (!clean(b.inform_name)) return res.status(400).json({ error: 'Who should be informed?' });
    set.run('inform_name', clean(b.inform_name));
  }
  res.json(settings());
}));

// ─── accounts to link ────────────────────────────────────────────────────────

router.get('/accounts', handle((req, res) => {
  res.json({
    google: db.prepare('SELECT id, name FROM accounts WHERE active = 1 ORDER BY name COLLATE NOCASE').all(),
    meta: db.prepare('SELECT id, name FROM fb_ad_accounts WHERE active = 1 ORDER BY name COLLATE NOCASE').all(),
  });
}));

// ─── clients ─────────────────────────────────────────────────────────────────

router.get('/clients', handle((req, res) => {
  res.json(db.prepare(`${CLIENT_SELECT} ORDER BY c.active DESC, c.name COLLATE NOCASE`).all().map(clientOut));
}));

function clientFields(b, current = {}) {
  const pick = (k) => (b[k] !== undefined ? b[k] : current[k]);
  const out = {
    name: clean(pick('name')),
    gads_account_id: pick('gads_account_id') ? Number(pick('gads_account_id')) : null,
    meta_account_id: pick('meta_account_id') ? Number(pick('meta_account_id')) : null,
    website: clean(pick('website')),
    test_notes: clean(pick('test_notes')),
    active: pick('active') === undefined ? 1 : (pick('active') ? 1 : 0),
  };
  if (!out.name) throw Object.assign(new Error('Client name is required'), { status: 400 });
  if (!out.gads_account_id && !out.meta_account_id) throw Object.assign(new Error('Link a Google Ads or a Meta ad account'), { status: 400 });
  return out;
}

router.post('/clients', adminOnly, handle((req, res) => {
  const list = Array.isArray(req.body?.clients) ? req.body.clients : [req.body || {}];
  const ins = db.prepare(`INSERT INTO trk_clients (name, gads_account_id, meta_account_id, website, test_notes, active)
    VALUES (@name, @gads_account_id, @meta_account_id, @website, @test_notes, @active)`);
  const ids = db.transaction(() => list.map(b => ins.run(clientFields(b)).lastInsertRowid))();
  const rows = db.prepare(`${CLIENT_SELECT} WHERE c.id IN (${ids.map(() => '?').join(',')})`).all(...ids).map(clientOut);
  res.status(201).json(Array.isArray(req.body?.clients) ? rows : rows[0]);
}));

router.patch('/clients/:id', adminOnly, handle((req, res) => {
  const cur = db.prepare('SELECT * FROM trk_clients WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Client not found' });
  const f = clientFields(req.body || {}, cur);
  db.prepare(`UPDATE trk_clients SET name=@name, gads_account_id=@gads_account_id, meta_account_id=@meta_account_id,
    website=@website, test_notes=@test_notes, active=@active WHERE id=@id`).run({ ...f, id: cur.id });
  res.json(clientOut(db.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).get(cur.id)));
}));

router.delete('/clients/:id', adminOnly, handle((req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS n FROM trk_checks WHERE client_id = ?').get(req.params.id).n;
  if (used) return res.status(409).json({ error: 'This client has check history — turn it off instead' });
  db.prepare('DELETE FROM trk_clients WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
}));

// ─── steps ───────────────────────────────────────────────────────────────────

router.get('/steps', handle((req, res) => {
  res.json(db.prepare('SELECT * FROM trk_steps ORDER BY sort_order, id').all().map(s => ({ ...s, active: !!s.active })));
}));

router.post('/steps', adminOnly, handle((req, res) => {
  const b = req.body || {};
  if (!clean(b.label)) return res.status(400).json({ error: 'Step name is required' });
  if (!PLATFORMS.includes(b.platform)) return res.status(400).json({ error: 'Pick where the step is checked' });
  const max = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM trk_steps').get().m;
  const kind = KINDS.includes(b.kind) ? b.kind : 'standard';
  const id = db.prepare('INSERT INTO trk_steps (label, platform, help, sort_order, kind) VALUES (?, ?, ?, ?, ?)')
    .run(clean(b.label), b.platform, clean(b.help), max + 1, kind).lastInsertRowid;
  const s = db.prepare('SELECT * FROM trk_steps WHERE id = ?').get(id);
  res.status(201).json({ ...s, active: !!s.active });
}));

router.patch('/steps/:id', adminOnly, handle((req, res) => {
  const cur = db.prepare('SELECT * FROM trk_steps WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Step not found' });
  const b = req.body || {};
  const next = {
    label: b.label !== undefined ? clean(b.label) : cur.label,
    platform: b.platform !== undefined ? b.platform : cur.platform,
    help: b.help !== undefined ? clean(b.help) : cur.help,
    active: b.active !== undefined ? (b.active ? 1 : 0) : cur.active,
    kind: KINDS.includes(b.kind) ? b.kind : cur.kind || 'standard',
  };
  if (!next.label) return res.status(400).json({ error: 'Step name is required' });
  if (!PLATFORMS.includes(next.platform)) return res.status(400).json({ error: 'Pick where the step is checked' });
  db.prepare('UPDATE trk_steps SET label=@label, platform=@platform, help=@help, active=@active, kind=@kind WHERE id=@id').run({ ...next, id: cur.id });
  const s = db.prepare('SELECT * FROM trk_steps WHERE id = ?').get(cur.id);
  res.json({ ...s, active: !!s.active });
}));

router.post('/steps/reorder', adminOnly, handle((req, res) => {
  const ids = (req.body?.ids || []).map(Number);
  const upd = db.prepare('UPDATE trk_steps SET sort_order = ? WHERE id = ?');
  db.transaction(() => ids.forEach((id, i) => upd.run(i + 1, id)))();
  res.json({ ok: true });
}));

router.delete('/steps/:id', adminOnly, handle((req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS n FROM trk_checks WHERE step_id = ?').get(req.params.id).n;
  if (used) return res.status(409).json({ error: 'This step has check history — turn it off instead' });
  db.prepare('DELETE FROM trk_steps WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
}));

// ─── one day: everything the check and the overview need ─────────────────────

router.get('/day', handle((req, res) => {
  const date = req.query.date;
  if (!isDate(date)) return res.status(400).json({ error: 'date is required (YYYY-MM-DD)' });
  const steps = db.prepare('SELECT * FROM trk_steps WHERE active = 1 ORDER BY sort_order, id').all();
  const clients = db.prepare(`${CLIENT_SELECT} WHERE c.active = 1 ORDER BY c.name COLLATE NOCASE`).all().map(clientOut)
    .map(c => ({ ...c, step_ids: steps.filter(s => stepApplies(s, c)).map(s => s.id) }));
  const checks = db.prepare('SELECT * FROM trk_checks WHERE date = ? ORDER BY checked_at').all(date);
  const shots = checks.length
    ? db.prepare(`SELECT * FROM trk_shots WHERE check_id IN (${checks.map(() => '?').join(',')}) ORDER BY created_at`).all(...checks.map(c => c.id))
    : [];
  const openIssues = issuesWithShots(db.prepare(`${ISSUE_SELECT} WHERE i.status = 'open' ORDER BY i.opened_at`).all());
  // A broken check whose issue was fixed since (from the Issues page) says so, instead of just "Broken".
  const issueIds = [...new Set(checks.map(c => c.issue_id).filter(Boolean))];
  const fixedById = new Map(issueIds.length
    ? db.prepare(`SELECT id, fixed_at, fixed_by, fix_note FROM trk_issues WHERE status = 'fixed' AND id IN (${issueIds.map(() => '?').join(',')})`)
      .all(...issueIds).map(i => [i.id, { fixed_at: i.fixed_at, fixed_by: i.fixed_by, fix_note: i.fix_note }])
    : []);
  // Issues fixed on this day, so the overview can show "fixed today".
  const fixedToday = db.prepare(`${ISSUE_SELECT} WHERE i.status = 'fixed' AND substr(i.fixed_at, 1, 10) = ?`).all(date);
  res.json({
    date,
    settings: settings(),
    steps: steps.map(s => ({ ...s, active: !!s.active })),
    clients,
    checks: checks.map(c => ({ ...checkOut(c, shots.filter(s => s.check_id === c.id).map(shotOut)), issue_fixed: fixedById.get(c.issue_id) || null })),
    open_issues: openIssues,
    fixed_today: fixedToday,
  });
}));

// ─── save one step's result ──────────────────────────────────────────────────

router.put('/checks', handle((req, res) => {
  const b = req.body || {};
  const user = req.user;
  if (!isDate(b.date)) return res.status(400).json({ error: 'date is required' });
  if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'Mark the step Working or Broken' });
  const client = db.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).get(b.client_id);
  const step = db.prepare('SELECT * FROM trk_steps WHERE id = ?').get(b.step_id);
  if (!client || !step) return res.status(404).json({ error: 'Client or step not found' });
  const images = Array.isArray(b.images) ? b.images : [];
  let note = clean(b.note);

  const existing = db.prepare('SELECT * FROM trk_checks WHERE date = ? AND client_id = ? AND step_id = ?').get(b.date, client.id, step.id);
  const savedShots = existing ? db.prepare('SELECT COUNT(*) AS n FROM trk_shots WHERE check_id = ?').get(existing.id).n : 0;
  if (!images.length && !savedShots) return res.status(400).json({ error: 'Add at least one screenshot' });
  if (existing && existing.status !== b.status && !images.length) {
    return res.status(400).json({ error: `Add a new screenshot that shows it's ${b.status === 'working' ? 'working now' : 'broken'}` });
  }

  let numbers = null;
  if (step.kind === 'phone_match') {
    numbers = cleanNumbers(b.numbers || parseNumbers(existing?.numbers));
    const missing = PHONE_SLOTS.find(([k]) => phoneKey(numbers[k]).length < 7);
    if (missing) return res.status(400).json({ error: `Enter the ${missing[1]} number` });
    const saved = existing ? db.prepare('SELECT slot FROM trk_shots WHERE check_id = ?').all(existing.id).map(r => r.slot) : [];
    const noShot = PHONE_SLOTS.find(([k]) => !saved.includes(k) && !images.some(i => i?.slot === k));
    if (noShot) return res.status(400).json({ error: `Add a screenshot of the ${noShot[1]} number` });
    const match = numbersMatch(numbers);
    if (b.status === 'working' && !match) return res.status(400).json({ error: "The numbers don't match — mark it Broken" });
    if (b.status === 'broken' && !note && !match) {
      note = `Numbers don't match: ${PHONE_SLOTS.map(([k, label]) => `${label} ${numbers[k]}`).join(' · ')}`;
    }
  }
  if (b.status === 'broken' && !note) return res.status(400).json({ error: "Say what's broken" });

  const openIssue = db.prepare("SELECT * FROM trk_issues WHERE client_id = ? AND step_id = ? AND status = 'open'").get(client.id, step.id);
  const at = nowIso();

  const result = db.transaction(() => {
    let checkId;
    if (existing) {
      db.prepare('UPDATE trk_checks SET status = ?, note = ?, numbers = ?, checked_by = ?, checked_by_id = ?, checked_at = ? WHERE id = ?')
        .run(b.status, note, numbers ? JSON.stringify(numbers) : existing.numbers, user.name, user.id, existing.status !== b.status || images.length ? at : existing.checked_at, existing.id);
      checkId = existing.id;
    } else {
      checkId = db.prepare(`INSERT INTO trk_checks (date, client_id, step_id, status, note, numbers, checked_by, checked_by_id, checked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(b.date, client.id, step.id, b.status, note, numbers ? JSON.stringify(numbers) : null, user.name, user.id, at).lastInsertRowid;
    }

    let issueId = null;
    let opened = false;
    let closed = null;
    if (b.status === 'broken') {
      if (openIssue) issueId = openIssue.id;
      else {
        issueId = db.prepare(`INSERT INTO trk_issues (client_id, step_id, status, opened_date, opened_at, opened_by, note)
          VALUES (?, ?, 'open', ?, ?, ?, ?)`).run(client.id, step.id, b.date, at, user.name, note).lastInsertRowid;
        opened = true;
      }
      db.prepare('UPDATE trk_checks SET issue_id = ? WHERE id = ?').run(issueId, checkId);
    } else {
      db.prepare('UPDATE trk_checks SET issue_id = NULL WHERE id = ?').run(checkId);
      if (openIssue) {
        db.prepare("UPDATE trk_issues SET status = 'fixed', fixed_at = ?, fixed_by = ?, fix_note = ? WHERE id = ?")
          .run(at, user.name, note || 'Checked working on the daily check', openIssue.id);
        closed = openIssue.id;
      }
    }

    if (images.length) {
      saveImages(images, {
        check_id: checkId,
        issue_id: issueId || closed,
        kind: closed ? 'fix' : 'check',
        status: b.status,
        uploaded_by: user.name,
      });
    }
    return { checkId, issueId, opened, closed };
  })();

  const check = db.prepare('SELECT * FROM trk_checks WHERE id = ?').get(result.checkId);
  const shots = db.prepare('SELECT * FROM trk_shots WHERE check_id = ? ORDER BY created_at').all(check.id).map(shotOut);
  const issueRow = result.issueId || result.closed
    ? issuesWithShots([db.prepare(`${ISSUE_SELECT} WHERE i.id = ?`).get(result.issueId || result.closed)])[0]
    : null;
  res.json({ check: checkOut(check, shots), issue: issueRow, issue_opened: result.opened, issue_closed: !!result.closed });
}));

// ─── clean up (test submissions) ─────────────────────────────────────────────
// Deletes checks with their screenshots. Issues a deleted check opened are deleted too; issues a deleted
// check closed are reopened. In range mode, issues fixed in the range from the Issues page are reopened
// and their fix screenshots removed. Returns counts; dry_run only counts.
function purgeChecks({ checkIds, from, to, clientId, dryRun }) {
  const checks = checkIds
    ? checkIds.map(id => db.prepare('SELECT * FROM trk_checks WHERE id = ?').get(id)).filter(Boolean)
    : db.prepare(`SELECT * FROM trk_checks WHERE date BETWEEN ? AND ?${clientId ? ' AND client_id = ?' : ''}`).all(...[from, to, clientId].filter(Boolean));
  const ids = new Set(checks.map(c => c.id));

  const deleteIssues = new Set();
  checks.forEach(c => {
    db.prepare('SELECT id FROM trk_issues WHERE client_id = ? AND step_id = ? AND opened_date = ?').all(c.client_id, c.step_id, c.date)
      .forEach(i => deleteIssues.add(i.id));
  });
  const reopen = new Set();
  if (ids.size) {
    db.prepare(`SELECT DISTINCT issue_id FROM trk_shots WHERE kind = 'fix' AND issue_id IS NOT NULL AND check_id IN (${[...ids].join(',')})`).all()
      .forEach(r => { if (!deleteIssues.has(r.issue_id)) reopen.add(r.issue_id) });
  }
  const fixShots = []
  if (!checkIds) {
    db.prepare(`SELECT id, fixed_at FROM trk_issues WHERE status = 'fixed' AND substr(fixed_at, 1, 10) BETWEEN ? AND ?${clientId ? ' AND client_id = ?' : ''}`)
      .all(...[from, to, clientId].filter(Boolean))
      .forEach(i => { if (!deleteIssues.has(i.id)) { reopen.add(i.id); fixShots.push(i.id) } });
  }

  const shotRows = [
    ...(ids.size ? db.prepare(`SELECT id, file FROM trk_shots WHERE check_id IN (${[...ids].join(',')})`).all() : []),
    ...(deleteIssues.size ? db.prepare(`SELECT id, file FROM trk_shots WHERE issue_id IN (${[...deleteIssues].join(',')})`).all() : []),
    ...(fixShots.length ? db.prepare(`SELECT id, file FROM trk_shots WHERE kind = 'fix' AND check_id IS NULL AND issue_id IN (${fixShots.join(',')})`).all() : []),
  ];
  const shots = [...new Map(shotRows.map(r => [r.id, r])).values()];
  const counts = { checks: ids.size, screenshots: shots.length, issues_deleted: deleteIssues.size, issues_reopened: reopen.size };
  if (dryRun) return counts;

  db.transaction(() => {
    const delShot = db.prepare('DELETE FROM trk_shots WHERE id = ?');
    shots.forEach(r => delShot.run(r.id));
    const delCheck = db.prepare('DELETE FROM trk_checks WHERE id = ?');
    ids.forEach(id => delCheck.run(id));
    deleteIssues.forEach(id => {
      db.prepare('UPDATE trk_checks SET issue_id = NULL WHERE issue_id = ?').run(id);
      db.prepare('DELETE FROM trk_issues WHERE id = ?').run(id);
    });
    reopen.forEach(id => db.prepare("UPDATE trk_issues SET status = 'open', fixed_at = NULL, fixed_by = NULL, fix_note = NULL WHERE id = ?").run(id));
  })();
  shots.forEach(r => { if (r.file) { try { fs.unlinkSync(path.join(SHOT_DIR, r.file)); } catch { /* already gone */ } } });
  return counts;
}

router.post('/cleanup', adminOnly, handle((req, res) => {
  const b = req.body || {};
  const all = b.all === true;
  const from = all ? '0000-01-01' : b.from;
  const to = all ? '9999-12-31' : b.to;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'Pick a date range' });
  if (from > to) return res.status(400).json({ error: 'The start date is after the end date' });
  const clientId = b.client_id ? Number(b.client_id) : null;
  res.json(purgeChecks({ from, to, clientId, dryRun: !!b.dry_run }));
}));

router.delete('/checks/:id', adminOnly, handle((req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT 1 FROM trk_checks WHERE id = ?').get(id)) return res.status(404).json({ error: 'Check not found' });
  res.json(purgeChecks({ checkIds: [id] }));
}));

// ─── issues ──────────────────────────────────────────────────────────────────

router.get('/issues', handle((req, res) => {
  const status = req.query.status === 'fixed' ? 'fixed' : req.query.status === 'all' ? null : 'open';
  const limit = Math.min(Number(req.query.limit) || 200, 500);
  const rows = status
    ? db.prepare(`${ISSUE_SELECT} WHERE i.status = ? ORDER BY ${status === 'open' ? 'i.opened_at' : 'i.fixed_at DESC'} LIMIT ?`).all(status, limit)
    : db.prepare(`${ISSUE_SELECT} ORDER BY i.opened_at DESC LIMIT ?`).all(limit);
  res.json(issuesWithShots(rows));
}));

router.patch('/issues/:id/informed', handle((req, res) => {
  const issue = db.prepare('SELECT * FROM trk_issues WHERE id = ?').get(req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const informed = req.body?.informed !== false;
  db.prepare('UPDATE trk_issues SET informed_at = ?, informed_by = ? WHERE id = ?')
    .run(informed ? nowIso() : null, informed ? req.user.name : null, issue.id);
  res.json(issuesWithShots([db.prepare(`${ISSUE_SELECT} WHERE i.id = ?`).get(issue.id)])[0]);
}));

router.post('/issues/:id/fix', handle((req, res) => {
  const issue = db.prepare('SELECT * FROM trk_issues WHERE id = ?').get(req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  if (issue.status !== 'open') return res.status(400).json({ error: 'This issue is already fixed' });
  const images = Array.isArray(req.body?.images) ? req.body.images : [];
  if (!images.length) return res.status(400).json({ error: "Add a screenshot that shows it's working again" });
  db.transaction(() => {
    db.prepare("UPDATE trk_issues SET status = 'fixed', fixed_at = ?, fixed_by = ?, fix_note = ? WHERE id = ?")
      .run(nowIso(), req.user.name, clean(req.body?.note), issue.id);
    saveImages(images, { issue_id: issue.id, kind: 'fix', status: 'working', uploaded_by: req.user.name });
  })();
  res.json(issuesWithShots([db.prepare(`${ISSUE_SELECT} WHERE i.id = ?`).get(issue.id)])[0]);
}));

// ─── history (calendar) ──────────────────────────────────────────────────────

router.get('/history', handle((req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to)) return res.status(400).json({ error: 'from and to are required' });
  const steps = db.prepare('SELECT * FROM trk_steps WHERE active = 1').all();
  const clients = db.prepare(`${CLIENT_SELECT} WHERE c.active = 1 ORDER BY c.name COLLATE NOCASE`).all().map(clientOut)
    .map(c => ({ id: c.id, name: c.name, has_google: c.has_google, has_meta: c.has_meta, created_at: c.created_at,
      expected: steps.filter(s => stepApplies(s, c)).length }));
  const days = db.prepare(`
    SELECT client_id, date, COUNT(*) AS done,
      SUM(status = 'working') AS working, SUM(status = 'broken') AS broken,
      MIN(checked_at) AS first_at, MAX(checked_at) AS last_at,
      GROUP_CONCAT(DISTINCT checked_by) AS checked_by
    FROM trk_checks WHERE date BETWEEN ? AND ? GROUP BY client_id, date`).all(from, to);
  res.json({ settings: settings(), clients, days });
}));

// ─── screenshot retention ────────────────────────────────────────────────────
// Screenshots older than the retention period are deleted from disk unless they belong to an issue.
// The row stays (url → null) so history still shows that a screenshot was attached.
function cleanupShots() {
  try {
    const days = settings().retention_days;
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    const old = db.prepare('SELECT id, file FROM trk_shots WHERE file IS NOT NULL AND issue_id IS NULL AND created_at < ?').all(cutoff);
    const clear = db.prepare('UPDATE trk_shots SET file = NULL WHERE id = ?');
    old.forEach(s => {
      try { fs.unlinkSync(path.join(SHOT_DIR, s.file)); } catch { /* already gone */ }
      clear.run(s.id);
    });
    if (old.length) console.log(`[tracking] removed ${old.length} expired screenshots`);
  } catch (e) { console.error('[tracking] cleanup failed', e); }
}
setTimeout(cleanupShots, 30 * 1000);
setInterval(cleanupShots, 12 * 60 * 60 * 1000).unref();

module.exports = router;
