// Google Ads module: client folders, change log, action items and saved campaign / ad group / ad names.
// Client accounts are the Google audit's `accounts` table and people are `team_members`, so the daily
// checklist and the change log share one list. History rows reference accounts by name.
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { db } = require('../db/database');
const { applyCustom } = require('./sheet-columns');

const SECRET = process.env.JWT_SECRET || 'infinix_secret_key_v2';

function getRequestUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    return db.prepare('SELECT id, name, role FROM app_users WHERE id = ? AND active = 1').get(payload.id) || null;
  } catch { return null; }
}

const fail = (res, err, msg) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.message && err.message.includes('UNIQUE')) return res.status(409).json({ error: msg.unique || 'That name is already taken' });
  console.error(err);
  res.status(500).json({ error: msg.error || msg });
};
const badRequest = message => Object.assign(new Error(message), { status: 400 });

// ─── PEOPLE (team members) ────────────────────────────────────────────────────

router.get('/people', (req, res) => {
  try {
    res.json(db.prepare('SELECT id, name FROM team_members WHERE active = 1 ORDER BY name COLLATE NOCASE').all());
  } catch (err) { fail(res, err, 'Failed to fetch people'); }
});

router.post('/people', (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) throw badRequest('Name is required');
    const existing = db.prepare('SELECT * FROM team_members WHERE LOWER(name) = LOWER(?)').get(name);
    if (existing) {
      if (!existing.active) db.prepare('UPDATE team_members SET active = 1 WHERE id = ?').run(existing.id);
      return res.json({ id: existing.id, name: existing.name });
    }
    const r = db.prepare('INSERT INTO team_members (name) VALUES (?)').run(name);
    res.status(201).json({ id: r.lastInsertRowid, name });
  } catch (err) { fail(res, err, 'Failed to add person'); }
});

// ─── CLIENT FOLDERS ───────────────────────────────────────────────────────────

const folderRow = id => db.prepare(`
  SELECT f.*, (SELECT COUNT(*) FROM accounts a WHERE a.folder_id = f.id AND a.active = 1) AS account_count
  FROM gads_folders f WHERE f.id = ?`).get(id);

router.get('/folders', (req, res) => {
  try {
    res.json(db.prepare(`
      SELECT f.*, (SELECT COUNT(*) FROM accounts a WHERE a.folder_id = f.id AND a.active = 1) AS account_count
      FROM gads_folders f ORDER BY f.sort_order ASC, f.name COLLATE NOCASE ASC
    `).all());
  } catch (err) { fail(res, err, 'Failed to fetch folders'); }
});

router.post('/folders', (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) throw badRequest('Name is required');
    const max = db.prepare('SELECT MAX(sort_order) AS m FROM gads_folders').get().m || 0;
    const r = db.prepare('INSERT INTO gads_folders (name, color, notes, sort_order) VALUES (?, ?, ?, ?)')
      .run(name, req.body.color || null, req.body.notes || null, max + 1);
    res.status(201).json(folderRow(r.lastInsertRowid));
  } catch (err) { fail(res, err, { error: 'Failed to create folder', unique: 'A folder with this name already exists' }); }
});

router.patch('/folders/:id', (req, res) => {
  try {
    const folder = db.prepare('SELECT * FROM gads_folders WHERE id = ?').get(req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    const name = req.body.name !== undefined ? String(req.body.name).trim() : folder.name;
    if (!name) throw badRequest('Name is required');
    db.prepare('UPDATE gads_folders SET name = ?, color = ?, notes = ?, sort_order = ? WHERE id = ?').run(
      name,
      req.body.color !== undefined ? (req.body.color || null) : folder.color,
      req.body.notes !== undefined ? (req.body.notes || null) : folder.notes,
      req.body.sort_order !== undefined ? req.body.sort_order : folder.sort_order,
      folder.id,
    );
    res.json(folderRow(folder.id));
  } catch (err) { fail(res, err, { error: 'Failed to update folder', unique: 'A folder with this name already exists' }); }
});

// Deleting a folder never deletes accounts — they just leave the folder.
router.delete('/folders/:id', (req, res) => {
  try {
    const folder = db.prepare('SELECT id FROM gads_folders WHERE id = ?').get(req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    db.transaction(() => {
      db.prepare('UPDATE accounts SET folder_id = NULL WHERE folder_id = ?').run(folder.id);
      db.prepare('DELETE FROM gads_folders WHERE id = ?').run(folder.id);
    })();
    res.json({ success: true });
  } catch (err) { fail(res, err, 'Failed to delete folder'); }
});

// ─── CLIENT ACCOUNTS ──────────────────────────────────────────────────────────

const ACCOUNT_SELECT = `
  SELECT a.*, f.name AS folder_name, f.color AS folder_color,
    (SELECT MAX(c.date) FROM gads_change_log c WHERE c.ad_account = a.name) AS last_change_date,
    (SELECT COUNT(*) FROM gads_change_log c WHERE c.ad_account = a.name) AS change_count,
    (SELECT COUNT(*) FROM gads_action_items ai WHERE ai.ad_account = a.name AND ai.status != 'done') AS open_actions,
    (SELECT MAX(s.date) FROM sessions s WHERE s.account_name = a.name) AS last_audit_date
  FROM accounts a LEFT JOIN gads_folders f ON f.id = a.folder_id`;

function folderIdOrNull(value) {
  if (value === undefined || value === null || value === '' || value === 'none') return null;
  const folder = db.prepare('SELECT id FROM gads_folders WHERE id = ?').get(value);
  if (!folder) throw badRequest('Folder not found');
  return folder.id;
}

router.get('/accounts', (req, res) => {
  try {
    const where = req.query.all === '1' ? '' : 'WHERE a.active = 1';
    res.json(db.prepare(`${ACCOUNT_SELECT} ${where} ORDER BY a.name COLLATE NOCASE`).all());
  } catch (err) { fail(res, err, 'Failed to fetch accounts'); }
});

router.post('/accounts', (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) throw badRequest('Name is required');
    const folderId = folderIdOrNull(req.body.folder_id);
    const existing = db.prepare('SELECT * FROM accounts WHERE LOWER(name) = LOWER(?)').get(name);
    if (existing) {
      // Adding a name that exists (maybe turned off) brings it back rather than failing.
      db.prepare('UPDATE accounts SET active = 1, folder_id = COALESCE(?, folder_id) WHERE id = ?').run(folderId, existing.id);
      return res.json(db.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).get(existing.id));
    }
    const r = db.prepare('INSERT INTO accounts (name, folder_id) VALUES (?, ?)').run(name, folderId);
    res.status(201).json(db.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).get(r.lastInsertRowid));
  } catch (err) { fail(res, err, { error: 'Failed to create account', unique: 'Account name already exists' }); }
});

// Rename carries the name across the audit history and every Google table that stores it.
router.patch('/accounts/:id', (req, res) => {
  try {
    const acct = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id);
    if (!acct) return res.status(404).json({ error: 'Account not found' });
    const name = req.body.name !== undefined ? String(req.body.name).trim() : acct.name;
    if (!name) throw badRequest('Name is required');
    const folderId = req.body.folder_id !== undefined ? folderIdOrNull(req.body.folder_id) : acct.folder_id;
    const active = req.body.active !== undefined ? (req.body.active ? 1 : 0) : acct.active;
    db.transaction(() => {
      db.prepare('UPDATE accounts SET name = ?, folder_id = ?, active = ? WHERE id = ?').run(name, folderId, active, acct.id);
      if (name !== acct.name) {
        db.prepare('UPDATE sessions SET account_name = ? WHERE account_name = ?').run(name, acct.name);
        db.prepare('UPDATE change_log SET account_name = ? WHERE account_name = ?').run(name, acct.name);
        db.prepare('UPDATE gads_change_log SET ad_account = ? WHERE ad_account = ?').run(name, acct.name);
        db.prepare('UPDATE gads_action_items SET ad_account = ? WHERE ad_account = ?').run(name, acct.name);
        db.prepare('UPDATE OR IGNORE gads_saved_names SET ad_account = ? WHERE ad_account = ?').run(name, acct.name);
      }
    })();
    res.json(db.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).get(acct.id));
  } catch (err) { fail(res, err, { error: 'Failed to update account', unique: 'Account name already exists' }); }
});

router.post('/accounts/move', (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    if (!ids.length) throw badRequest('Pick at least one account');
    const folderId = folderIdOrNull(req.body.folder_id);
    const up = db.prepare('UPDATE accounts SET folder_id = ? WHERE id = ?');
    db.transaction(() => ids.forEach(id => up.run(folderId, id)))();
    res.json({ success: true });
  } catch (err) { fail(res, err, 'Failed to move accounts'); }
});

// ─── CHANGE LOG ───────────────────────────────────────────────────────────────

const CHANGE_FIELDS = ['date', 'change_level', 'campaign_type', 'media_buyer', 'ad_account', 'campaign_name', 'ad_group_name', 'ad_name',
  'changes_made_to', 'what_changed', 'before_value', 'after_value', 'why_changed'];
const SEARCH_COLS = ['campaign_name', 'ad_group_name', 'ad_name', 'what_changed', 'why_changed', 'before_value', 'after_value', 'ad_account', 'media_buyer'];

// `skip` lets the stats endpoint leave out one filter so its own chips keep showing every option's count.
function buildChangeLogFilter(query, skip = []) {
  const { ad_account, media_buyer, date_from, date_to, change_level, changes_made_to, campaign_type, search, folder_id } = query;
  const conds = [];
  const params = [];
  const use = key => !skip.includes(key);
  if (ad_account && use('ad_account')) { conds.push('c.ad_account = ?'); params.push(ad_account); }
  if (folder_id && use('folder_id')) {
    if (folder_id === 'none') conds.push('(c.ad_account IS NULL OR c.ad_account NOT IN (SELECT name FROM accounts WHERE folder_id IS NOT NULL))');
    else { conds.push('c.ad_account IN (SELECT name FROM accounts WHERE folder_id = ?)'); params.push(folder_id); }
  }
  if (media_buyer && use('media_buyer')) { conds.push('c.media_buyer = ?'); params.push(media_buyer); }
  if (date_from && use('date')) { conds.push('c.date >= ?'); params.push(date_from); }
  if (date_to && use('date')) { conds.push('c.date <= ?'); params.push(date_to); }
  if (change_level && use('change_level')) { conds.push('c.change_level = ?'); params.push(change_level); }
  if (changes_made_to && use('changes_made_to')) { conds.push('c.changes_made_to = ?'); params.push(changes_made_to); }
  if (campaign_type && use('campaign_type')) { conds.push('c.campaign_type = ?'); params.push(campaign_type); }
  if (search && use('search')) {
    conds.push('(' + SEARCH_COLS.map(col => `c.${col} LIKE ?`).join(' OR ') + ')');
    SEARCH_COLS.forEach(() => params.push(`%${search}%`));
  }
  return { where: conds.length ? 'WHERE ' + conds.join(' AND ') : '', params };
}

const CHANGE_SELECT = `
  SELECT c.*, a.id AS account_id, a.folder_id, f.name AS folder_name, f.color AS folder_color,
    (SELECT ai.id FROM gads_action_items ai WHERE ai.change_log_id = c.id LIMIT 1) AS action_item_id,
    (SELECT ai.title FROM gads_action_items ai WHERE ai.change_log_id = c.id LIMIT 1) AS action_item_title
  FROM gads_change_log c
  LEFT JOIN accounts a ON a.name = c.ad_account
  LEFT JOIN gads_folders f ON f.id = a.folder_id`;

const changeValues = c => CHANGE_FIELDS.map(k => k === 'change_level' ? (c[k] || '') : (c[k] ?? null));
const changeRow = id => db.prepare(`${CHANGE_SELECT} WHERE c.id = ?`).get(id);
const INSERT_CHANGE = `INSERT INTO gads_change_log (${CHANGE_FIELDS.join(', ')}, logged_by) VALUES (${CHANGE_FIELDS.map(() => '?').join(', ')}, ?)`;
const UPDATE_CHANGE = `UPDATE gads_change_log SET ${CHANGE_FIELDS.map(k => `${k} = ?`).join(', ')} WHERE id = ?`;

function cleanChange(body) {
  const out = {};
  CHANGE_FIELDS.forEach(k => {
    if (k in body) out[k] = typeof body[k] === 'string' ? (body[k].trim() || null) : (body[k] ?? null);
  });
  return out;
}

// Why is required. Edits only check it when they touch it, so older entries without one stay editable.
function validateChange(c, { why = true } = {}) {
  if (!c.date) throw badRequest('date is required');
  if (!c.what_changed) throw badRequest('Add the update');
  if (why && !c.why_changed) throw badRequest('Add the why');
}

// Save the campaign / ad group / ad names on a change so they can be picked next time.
// A campaign also remembers its campaign type, so picking it fills the type in.
const NAME_KINDS = [['campaign', 'campaign_name', null], ['ad_group', 'ad_group_name', 'campaign_name'], ['ad', 'ad_name', 'ad_group_name']];
function rememberNames(c) {
  if (!c.ad_account) return;
  const up = db.prepare(`
    INSERT INTO gads_saved_names (ad_account, kind, name, parent, campaign_type, last_used_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(ad_account, kind, name) DO UPDATE SET hidden = 0,
      parent = COALESCE(excluded.parent, parent),
      campaign_type = COALESCE(excluded.campaign_type, campaign_type),
      last_used_at = MAX(COALESCE(last_used_at, ''), excluded.last_used_at)
  `);
  NAME_KINDS.forEach(([kind, col, parentCol]) => {
    const name = c[col] && String(c[col]).trim();
    if (!name) return;
    up.run(c.ad_account, kind, name, parentCol ? (c[parentCol] || null) : null,
      kind === 'campaign' ? (c.campaign_type || null) : null, c.date || new Date().toISOString().slice(0, 10));
  });
}

router.get('/change-log/stats', (req, res) => {
  try {
    const count = (skip, group) => {
      const { where, params } = buildChangeLogFilter(req.query, skip);
      return db.prepare(`SELECT ${group} AS k, COUNT(*) AS cnt FROM gads_change_log c ${where} GROUP BY ${group}`).all(...params);
    };
    const toMap = rows => Object.fromEntries(rows.filter(r => r.k).map(r => [r.k, r.cnt]));
    const { where, params } = buildChangeLogFilter(req.query);
    res.json({
      total: db.prepare(`SELECT COUNT(*) AS cnt FROM gads_change_log c ${where}`).get(...params).cnt,
      byLevel: toMap(count(['change_level'], 'c.change_level')),
      byType: toMap(count(['changes_made_to'], 'c.changes_made_to')),
      byCampaignType: toMap(count(['campaign_type'], 'c.campaign_type')),
      byBuyer: toMap(count(['media_buyer'], 'c.media_buyer')),
    });
  } catch (err) { fail(res, err, 'Failed to fetch stats'); }
});

router.get('/change-log/account-counts', (req, res) => {
  try {
    const { where, params } = buildChangeLogFilter(req.query, ['ad_account', 'folder_id']);
    res.json(db.prepare(`
      SELECT c.ad_account AS name, COUNT(*) AS cnt, MAX(c.date) AS last_date
      FROM gads_change_log c ${where} GROUP BY c.ad_account
    `).all(...params));
  } catch (err) { fail(res, err, 'Failed to fetch counts'); }
});

router.get('/change-log/suggestions', (req, res) => {
  try {
    const { ad_account } = req.query;
    if (!ad_account) return res.json({ items: [] });
    res.json({
      items: db.prepare(`
        SELECT kind, name, parent, campaign_type, last_used_at FROM gads_saved_names
        WHERE ad_account = ? AND hidden = 0 ORDER BY last_used_at DESC, name COLLATE NOCASE
      `).all(ad_account),
    });
  } catch (err) { fail(res, err, 'Failed to fetch suggestions'); }
});

router.post('/saved-names/hide', (req, res) => {
  try {
    const { ad_account, kind, name } = req.body || {};
    if (!ad_account || !kind || !name) throw badRequest('ad_account, kind and name are required');
    db.prepare('UPDATE gads_saved_names SET hidden = 1 WHERE ad_account = ? AND kind = ? AND name = ?').run(ad_account, kind, name);
    res.json({ success: true });
  } catch (err) { fail(res, err, 'Failed to remove name'); }
});

router.get('/change-log', (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(500, parseInt(req.query.limit) || 25);
    const { where, params } = buildChangeLogFilter(req.query);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM gads_change_log c ${where}`).get(...params).total;
    const data = db.prepare(`${CHANGE_SELECT} ${where} ORDER BY c.date DESC, c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, (page - 1) * limit);
    res.json({ data, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) { fail(res, err, 'Failed to fetch change log'); }
});

router.post('/change-log', (req, res) => {
  try {
    const c = cleanChange(req.body);
    validateChange(c);
    const r = db.prepare(INSERT_CHANGE).run(...changeValues(c), getRequestUser(req)?.name || null);
    rememberNames(c);
    applyCustom('google', 'changes', r.lastInsertRowid, req.body.custom_fields);
    res.status(201).json(changeRow(r.lastInsertRowid));
  } catch (err) { fail(res, err, 'Failed to create change log entry'); }
});

router.patch('/change-log/:id', (req, res) => {
  try {
    const entry = db.prepare('SELECT * FROM gads_change_log WHERE id = ?').get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    const next = { ...entry, ...cleanChange(req.body) };
    validateChange(next, { why: 'why_changed' in req.body });
    db.prepare(UPDATE_CHANGE).run(...changeValues(next), entry.id);
    rememberNames(next);
    applyCustom('google', 'changes', entry.id, req.body.custom_fields);
    // Keep the Why of the action item that logged this change in step.
    if ('why_changed' in req.body) db.prepare('UPDATE gads_action_items SET why = ? WHERE change_log_id = ?').run(next.why_changed ?? null, entry.id);
    res.json(changeRow(entry.id));
  } catch (err) { fail(res, err, 'Failed to update change log entry'); }
});

router.delete('/change-log/:id', (req, res) => {
  try {
    const entry = db.prepare('SELECT id FROM gads_change_log WHERE id = ?').get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    db.transaction(() => {
      db.prepare('UPDATE gads_action_items SET change_log_id = NULL WHERE change_log_id = ?').run(entry.id);
      db.prepare('DELETE FROM gads_change_log WHERE id = ?').run(entry.id);
    })();
    res.json({ success: true });
  } catch (err) { fail(res, err, 'Failed to delete change log entry'); }
});

router.get('/change-log/export', (req, res) => {
  try {
    const { Parser } = require('json2csv');
    const { where, params } = buildChangeLogFilter(req.query);
    const fields = ['id', 'date', 'client_folder', 'ad_account', 'campaign_type', 'change_level', 'changes_made_to', 'campaign_name', 'ad_group_name',
      'ad_name', 'what_changed', 'before_value', 'after_value', 'why_changed', 'media_buyer', 'logged_by', 'created_at'];
    const data = db.prepare(`
      SELECT c.*, f.name AS client_folder FROM gads_change_log c
      LEFT JOIN accounts a ON a.name = c.ad_account LEFT JOIN gads_folders f ON f.id = a.folder_id
      ${where} ORDER BY c.date DESC, c.created_at DESC`).all(...params);
    if (!data.length) return res.status(204).send();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=google-ads-change-log.csv');
    res.send(new Parser({ fields }).parse(data));
  } catch (err) { fail(res, err, 'Failed to export'); }
});

// ─── ACTION ITEMS ─────────────────────────────────────────────────────────────
// Client requests to work through. Completing one writes (or updates) its change-log entry.

const ACTION_STATUSES = ['todo', 'in_progress', 'done'];
const ACTION_PRIORITIES = ['low', 'normal', 'high'];
const ACTION_FIELDS = ['ad_account', 'title', 'details', 'requested_by', 'requested_date', 'due_date', 'priority', 'assignee', 'added_date', 'why'];

const ACTION_SELECT = `
  SELECT ai.*, a.id AS account_id, a.folder_id, f.name AS folder_name, f.color AS folder_color,
    c.date AS change_date, c.what_changed AS change_what
  FROM gads_action_items ai
  LEFT JOIN accounts a ON a.name = ai.ad_account
  LEFT JOIN gads_folders f ON f.id = a.folder_id
  LEFT JOIN gads_change_log c ON c.id = ai.change_log_id`;

const actionRow = id => db.prepare(`${ACTION_SELECT} WHERE ai.id = ?`).get(id);

function cleanAction(body) {
  const out = {};
  ACTION_FIELDS.forEach(k => {
    if (k in body) out[k] = typeof body[k] === 'string' ? (body[k].trim() || null) : (body[k] ?? null);
  });
  if ('priority' in out && !ACTION_PRIORITIES.includes(out.priority)) out.priority = 'normal';
  return out;
}

router.get('/action-items', (req, res) => {
  try {
    const { ad_account, folder_id, status, assignee, search } = req.query;
    const conds = [];
    const params = [];
    if (ad_account) { conds.push('ai.ad_account = ?'); params.push(ad_account); }
    if (folder_id === 'none') conds.push('a.folder_id IS NULL');
    else if (folder_id) { conds.push('a.folder_id = ?'); params.push(folder_id); }
    if (status && ACTION_STATUSES.includes(status)) { conds.push('ai.status = ?'); params.push(status); }
    if (assignee) { conds.push('ai.assignee = ?'); params.push(assignee); }
    if (search) {
      const like = `%${search}%`;
      conds.push('(ai.title LIKE ? OR ai.details LIKE ? OR ai.why LIKE ? OR ai.ad_account LIKE ? OR ai.requested_by LIKE ? OR ai.assignee LIKE ?)');
      params.push(like, like, like, like, like, like);
    }
    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
    res.json(db.prepare(`${ACTION_SELECT} ${where}
      ORDER BY CASE ai.status WHEN 'done' THEN 1 ELSE 0 END,
        CASE ai.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
        CASE WHEN ai.due_date IS NULL THEN 1 ELSE 0 END, ai.due_date,
        ai.completed_at DESC, ai.created_at DESC
      LIMIT 1000`).all(...params));
  } catch (err) { fail(res, err, 'Failed to fetch action items'); }
});

router.post('/action-items', (req, res) => {
  try {
    const a = cleanAction(req.body);
    if (!a.title) throw badRequest('Describe what needs doing');
    if (!a.why) throw badRequest('Add the why');
    const status = ACTION_STATUSES.includes(req.body.status) && req.body.status !== 'done' ? req.body.status : 'todo';
    const r = db.prepare(`
      INSERT INTO gads_action_items (ad_account, title, details, requested_by, requested_date, due_date, priority, assignee, status, created_by, added_date, why)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(a.ad_account ?? null, a.title, a.details ?? null, a.requested_by ?? null, a.requested_date ?? null,
      a.due_date ?? null, a.priority || 'normal', a.assignee ?? null, status, getRequestUser(req)?.name || null,
      a.added_date || new Date().toISOString().slice(0, 10), a.why ?? null);
    applyCustom('google', 'actions', r.lastInsertRowid, req.body.custom_fields);
    res.status(201).json(actionRow(r.lastInsertRowid));
  } catch (err) { fail(res, err, 'Failed to create action item'); }
});

router.patch('/action-items/:id', (req, res) => {
  try {
    const item = db.prepare('SELECT * FROM gads_action_items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Action item not found' });
    const next = { ...item, ...cleanAction(req.body) };
    if (!next.added_date) next.added_date = item.added_date || (item.created_at || '').slice(0, 10) || null;
    if (!next.title) throw badRequest('Describe what needs doing');
    if ('why' in req.body && !next.why) throw badRequest('Add the why');
    let status = item.status;
    if (req.body.status !== undefined) {
      if (!ACTION_STATUSES.includes(req.body.status)) throw badRequest('Invalid status');
      if (req.body.status === 'done' && item.status !== 'done') throw badRequest('Use complete to mark an item done');
      status = req.body.status;
    }
    const reopened = item.status === 'done' && status !== 'done' ? 1 : 0;
    // Reopening undoes the completion: the change it logged comes out of the change log.
    const removedChangeId = reopened ? item.change_log_id : null;
    db.transaction(() => {
      db.prepare(`
        UPDATE gads_action_items SET ad_account = ?, title = ?, details = ?, requested_by = ?, requested_date = ?, due_date = ?,
          priority = ?, assignee = ?, added_date = ?, why = ?, status = ?, updated_at = CURRENT_TIMESTAMP,
          completed_at = CASE WHEN ? THEN NULL ELSE completed_at END,
          completed_by = CASE WHEN ? THEN NULL ELSE completed_by END,
          change_log_id = CASE WHEN ? THEN NULL ELSE change_log_id END
        WHERE id = ?
      `).run(...ACTION_FIELDS.map(k => next[k] ?? null), status, reopened, reopened, reopened, item.id);
      if (removedChangeId) db.prepare('DELETE FROM gads_change_log WHERE id = ?').run(removedChangeId);
      // The item and the change it logged share one Why.
      else if ('why' in req.body && (next.why ?? null) !== (item.why ?? null) && item.change_log_id) db.prepare('UPDATE gads_change_log SET why_changed = ? WHERE id = ?').run(next.why ?? null, item.change_log_id);
      applyCustom('google', 'actions', item.id, req.body.custom_fields);
    })();
    res.json({ ...actionRow(item.id), removed_change_id: removedChangeId || null });
  } catch (err) { fail(res, err, 'Failed to update action item'); }
});

// Mark done. With `change` it also logs the change (or updates the entry logged the last time it was completed).
router.post('/action-items/:id/complete', (req, res) => {
  try {
    const item = db.prepare('SELECT * FROM gads_action_items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Action item not found' });
    const user = getRequestUser(req);
    const changeId = db.transaction(() => {
      let id = item.change_log_id && db.prepare('SELECT id FROM gads_change_log WHERE id = ?').get(item.change_log_id) ? item.change_log_id : null;
      if (req.body.change) {
        const c = { ad_account: item.ad_account, ...cleanChange(req.body.change) };
        if (!('why_changed' in req.body.change)) c.why_changed = item.why ?? null;
        validateChange(c);
        if (id) db.prepare(UPDATE_CHANGE).run(...changeValues(c), id);
        else id = db.prepare(INSERT_CHANGE).run(...changeValues(c), user?.name || null).lastInsertRowid;
        rememberNames(c);
        applyCustom('google', 'changes', id, req.body.change.custom_fields);
        db.prepare('UPDATE gads_action_items SET why = ? WHERE id = ?').run(c.why_changed ?? null, item.id);
      } else {
        // Closed without logging a change: the item still needs its Why.
        const why = (typeof req.body.why === 'string' && req.body.why.trim()) || item.why;
        if (!why) throw badRequest('Add the why');
        db.prepare('UPDATE gads_action_items SET why = ? WHERE id = ?').run(why, item.id);
      }
      db.prepare(`UPDATE gads_action_items SET status = 'done', change_log_id = ?, completed_at = CURRENT_TIMESTAMP,
        completed_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id, user?.name || null, item.id);
      return id;
    })();
    res.json({ item: actionRow(item.id), change: changeId ? changeRow(changeId) : null });
  } catch (err) { fail(res, err, 'Failed to complete action item'); }
});

router.delete('/action-items/:id', (req, res) => {
  try {
    const r = db.prepare('DELETE FROM gads_action_items WHERE id = ?').run(req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Action item not found' });
    res.json({ success: true });
  } catch (err) { fail(res, err, 'Failed to delete action item'); }
});

module.exports = router;
