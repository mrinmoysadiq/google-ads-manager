// Column layout for the Meta / Google change-log and action-item sheets (and their drawers).
// One shared layout per module + sheet: label, order, width, shown in the sheet, shown in the form.
// Built-in columns map to real table columns; custom ones (key `cf_<n>`) keep their values in the
// row's `custom_fields` JSON. Deleting a custom column leaves old values in place (just no longer shown).
const express = require('express');
const jwt = require('jsonwebtoken');
const { db } = require('../db/database');

const router = express.Router();
const SECRET = process.env.JWT_SECRET || 'infinix_secret_key_v2';

const TYPES = ['text', 'longtext', 'number', 'date', 'select', 'check'];

// [key, label, hiddenInSheet, hiddenInForm (defaults to hiddenInSheet)]
const ACTION_BUILTINS = [
  ['ad_account', 'Client'], ['title', 'Action item'], ['added_date', 'Added'], ['due_date', 'Due'], ['details', 'Notes'], ['why', 'Why'], ['requested_date', 'Requested'],
  ['status', 'Status', 1, 0], ['assignee', 'Assigned to', 1], ['priority', 'Priority', 1], ['requested_by', 'Requested by', 1],
  ['created_by', 'Added by', 0, 1], ['completed_by', 'Done by', 0, 1],
];
// Read-only columns filled in by the server: shown in the sheet only, never in a form.
const SHEET_ONLY = ['created_by', 'completed_by'];
const BUILTINS = {
  'meta:changes': [
    ['ad_account', 'Client'], ['what_changed', 'Update'], ['why_changed', 'Why'], ['date', 'Date'], ['media_buyer', 'By'],
    ['changes_made_to', 'Type'], ['change_level', 'Level'], ['campaign_name', 'Campaign'], ['ad_set_name', 'Ad set'], ['ad_name', 'Ad'],
  ],
  'google:changes': [
    ['ad_account', 'Client'], ['what_changed', 'Update'], ['before_value', 'Before'], ['after_value', 'After'], ['why_changed', 'Why'],
    ['date', 'Date'], ['media_buyer', 'By'], ['changes_made_to', 'Type'], ['campaign_type', 'Campaign type'], ['change_level', 'Level'],
    ['campaign_name', 'Campaign'], ['ad_group_name', 'Ad group / asset group'], ['ad_name', 'Ad / keyword'],
  ],
  'meta:actions': ACTION_BUILTINS,
  'google:actions': ACTION_BUILTINS,
};
// Can't be hidden anywhere: a row needs them.
const LOCKED = { changes: ['ad_account', 'what_changed', 'why_changed', 'date'], actions: ['ad_account', 'title', 'why'] };

const VALUE_TABLES = {
  'meta:changes': 'fb_change_log', 'meta:actions': 'fb_action_items',
  'google:changes': 'gads_change_log', 'google:actions': 'gads_action_items',
};

function requireUser(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const p = jwt.verify(token, SECRET);
    req.user = db.prepare('SELECT id, name, role FROM app_users WHERE id = ? AND active = 1').get(p.id);
    if (!req.user) throw new Error('inactive');
    next();
  } catch { res.status(401).json({ error: 'Sign in again' }); }
}
router.use(requireUser);

function scope(src) {
  const { module, sheet } = src;
  if (!BUILTINS[`${module}:${sheet}`]) { const e = new Error('Unknown sheet'); e.status = 400; throw e; }
  return { module, sheet, id: `${module}:${sheet}` };
}

const defaultLabel = r => r.is_builtin ? (BUILTINS[`${r.module}:${r.sheet}`].find(([k]) => k === r.key) || [])[1] || null : null;
const shape = r => ({
  ...r, hidden: !!r.hidden, hidden_form: !!r.hidden_form, is_builtin: !!r.is_builtin, default_label: defaultLabel(r),
  locked: !!r.is_builtin && LOCKED[r.sheet].includes(r.key),
  sheet_only: !!r.is_builtin && SHEET_ONLY.includes(r.key),
  options: r.options ? JSON.parse(r.options) : [],
});

// Adds any built-in column this sheet doesn't have yet (first visit, or a built-in added later) at the end.
function ensureBuiltins(s) {
  const rows = () => db.prepare('SELECT key, sort_order FROM sheet_columns WHERE module = ? AND sheet = ? ORDER BY sort_order, id').all(s.module, s.sheet);
  const have = new Set(rows().map(r => r.key));
  const builtins = BUILTINS[s.id];
  if (builtins.every(([k]) => have.has(k))) return;
  const ins = db.prepare(`INSERT OR IGNORE INTO sheet_columns (module, sheet, key, label, type, sort_order, hidden, hidden_form, is_builtin)
    VALUES (?, ?, ?, ?, 'builtin', ?, ?, ?, 1)`);
  const shift = db.prepare('UPDATE sheet_columns SET sort_order = sort_order + 1 WHERE module = ? AND sheet = ? AND sort_order >= ?');
  // A built-in added later goes right after the built-in before it, not at the end.
  db.transaction(() => builtins.forEach(([k, label, hidden, hiddenForm = hidden], i) => {
    if (have.has(k)) return;
    const current = rows();
    const prevKey = builtins.slice(0, i).reverse().map(([pk]) => pk).find(pk => current.some(r => r.key === pk));
    const prev = current.find(r => r.key === prevKey);
    const order = prev ? prev.sort_order + 1 : (current.length ? current[0].sort_order : 0);
    shift.run(s.module, s.sheet, order);
    ins.run(s.module, s.sheet, k, label, order, hidden ? 1 : 0, hiddenForm ? 1 : 0);
    have.add(k);
  }))();
}

const list = s => db.prepare('SELECT * FROM sheet_columns WHERE module = ? AND sheet = ? ORDER BY sort_order, id').all(s.module, s.sheet).map(shape);

const fail = (res, err, msg) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: msg });
};

function cleanOptions(options) {
  if (!Array.isArray(options)) return null;
  const seen = new Set();
  const out = options.map(o => String(typeof o === 'object' ? o?.value ?? '' : o).trim()).filter(v => v && !seen.has(v) && seen.add(v));
  return JSON.stringify(out);
}

router.get('/', (req, res) => {
  try {
    const s = scope(req.query);
    ensureBuiltins(s);
    res.json(list(s));
  } catch (err) { fail(res, err, 'Failed to load columns'); }
});

router.post('/', (req, res) => {
  try {
    const s = scope(req.body);
    ensureBuiltins(s);
    const label = String(req.body.label || '').trim();
    if (!label) return res.status(400).json({ error: 'Name the column' });
    const type = TYPES.includes(req.body.type) ? req.body.type : 'text';
    const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM sheet_columns WHERE module = ? AND sheet = ?').get(s.module, s.sheet).n;
    const r = db.prepare(`INSERT INTO sheet_columns (module, sheet, key, label, type, options, sort_order, is_builtin)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)`).run(s.module, s.sheet, `tmp_${Date.now()}`, label, type, type === 'select' ? cleanOptions(req.body.options || []) : null, order);
    db.prepare('UPDATE sheet_columns SET key = ? WHERE id = ?').run(`cf_${r.lastInsertRowid}`, r.lastInsertRowid);
    res.status(201).json(list(s));
  } catch (err) { fail(res, err, 'Failed to add column'); }
});

router.patch('/:id', (req, res) => {
  try {
    const col = db.prepare('SELECT * FROM sheet_columns WHERE id = ?').get(req.params.id);
    if (!col) return res.status(404).json({ error: 'Column not found' });
    const locked = col.is_builtin && LOCKED[col.sheet].includes(col.key);
    const b = req.body;
    const next = {
      label: b.label !== undefined ? (String(b.label).trim() || col.label) : col.label,
      width: b.width !== undefined ? (b.width ? Math.max(60, Math.min(800, Math.round(+b.width) || 0)) : null) : col.width,
      hidden: b.hidden !== undefined && !locked ? (b.hidden ? 1 : 0) : col.hidden,
      hidden_form: b.hidden_form !== undefined && !locked ? (b.hidden_form ? 1 : 0) : col.hidden_form,
      options: b.options !== undefined && col.type === 'select' ? cleanOptions(b.options) : col.options,
    };
    db.prepare('UPDATE sheet_columns SET label = ?, width = ?, hidden = ?, hidden_form = ?, options = ? WHERE id = ?')
      .run(next.label, next.width, next.hidden, next.hidden_form, next.options, col.id);
    res.json(list(col));
  } catch (err) { fail(res, err, 'Failed to update column'); }
});

// Body: { module, sheet, ids } — the whole order, first to last.
router.post('/reorder', (req, res) => {
  try {
    const s = scope(req.body);
    const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : [];
    const up = db.prepare('UPDATE sheet_columns SET sort_order = ? WHERE id = ? AND module = ? AND sheet = ?');
    db.transaction(() => ids.forEach((id, i) => up.run(i, id, s.module, s.sheet)))();
    res.json(list(s));
  } catch (err) { fail(res, err, 'Failed to reorder columns'); }
});

router.delete('/:id', (req, res) => {
  try {
    const col = db.prepare('SELECT * FROM sheet_columns WHERE id = ?').get(req.params.id);
    if (!col) return res.status(404).json({ error: 'Column not found' });
    if (col.is_builtin) return res.status(400).json({ error: 'Built-in columns can only be hidden' });
    db.prepare('DELETE FROM sheet_columns WHERE id = ?').run(col.id);
    res.json(list(col));
  } catch (err) { fail(res, err, 'Failed to delete column'); }
});

// Merge custom values into a row. `values` is { cf_<n>: value }; empty values are removed. Unknown keys are ignored.
function applyCustom(module, sheet, rowId, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return;
  const table = VALUE_TABLES[`${module}:${sheet}`];
  const row = db.prepare(`SELECT custom_fields FROM ${table} WHERE id = ?`).get(rowId);
  if (!row) return;
  let current = {};
  try { current = JSON.parse(row.custom_fields || '{}') || {}; } catch { current = {}; }
  Object.entries(values).forEach(([k, v]) => {
    if (!/^cf_\d+$/.test(k)) return;
    const val = typeof v === 'string' ? v.trim() : v;
    if (val === '' || val === null || val === undefined || val === false) delete current[k];
    else current[k] = typeof val === 'object' ? JSON.stringify(val) : val;
  });
  db.prepare(`UPDATE ${table} SET custom_fields = ? WHERE id = ?`).run(Object.keys(current).length ? JSON.stringify(current) : null, rowId);
}

module.exports = router;
module.exports.applyCustom = applyCustom;
