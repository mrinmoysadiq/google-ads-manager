const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { db } = require('../db/database');
const { applyCustom } = require('./sheet-columns');

const SECRET = process.env.JWT_SECRET || 'infinix_secret_key_v2';

// Signed-in app user from the JWT (or null). Routes here are not hard-gated; this is for attribution and scoping.
function getRequestUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    return db.prepare('SELECT id, name, role FROM app_users WHERE id = ? AND active = 1').get(payload.id) || null;
  } catch { return null; }
}

function buyerForUser(user) {
  if (!user) return null;
  return db.prepare('SELECT id, name FROM fb_media_buyers WHERE LOWER(name) = LOWER(?) AND active = 1').get(user.name) || null;
}

// ─── MEDIA BUYERS ─────────────────────────────────────────────────────────────

router.get('/media-buyers', (req, res) => {
  try {
    const buyers = db.prepare('SELECT * FROM fb_media_buyers WHERE active = 1 ORDER BY name ASC').all();
    res.json(buyers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch media buyers' });
  }
});

router.post('/media-buyers', (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required' });
    const result = db.prepare('INSERT INTO fb_media_buyers (name) VALUES (?)').run(name.trim());
    const created = db.prepare('SELECT * FROM fb_media_buyers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'A media buyer with this name already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create media buyer' });
  }
});

router.patch('/media-buyers/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { name, active } = req.body;
    const existing = db.prepare('SELECT * FROM fb_media_buyers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Media buyer not found' });
    db.prepare('UPDATE fb_media_buyers SET name = COALESCE(?, name), active = COALESCE(?, active) WHERE id = ?')
      .run(name || null, active !== undefined ? active : null, id);
    const updated = db.prepare('SELECT * FROM fb_media_buyers WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'A media buyer with this name already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to update media buyer' });
  }
});

router.delete('/media-buyers/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM fb_media_buyers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Media buyer not found' });
    db.prepare('DELETE FROM fb_media_buyers WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete media buyer' });
  }
});

// ─── AD ACCOUNTS ──────────────────────────────────────────────────────────────

function enrichAccountWithFieldValues(account) {
  const values = db.prepare('SELECT field_key, value FROM fb_account_field_values WHERE account_id = ?').all(account.id);
  const custom = {};
  values.forEach(v => { custom[v.field_key] = v.value; });
  return { ...account, custom_fields: custom };
}

router.get('/ad-accounts', (req, res) => {
  try {
    const { all, my_only } = req.query;
    let conditions = ['a.deleted_at IS NULL'];
    if (all !== '1') conditions.push('a.active = 1');

    const params = [];
    // Non-admin: filter to accounts explicitly assigned to this buyer
    if (my_only === '1') {
      const buyerId = buyerForUser(getRequestUser(req))?.id;
      if (buyerId) {
        conditions.push('a.id IN (SELECT account_id FROM fb_account_buyers WHERE buyer_id = ?)');
        params.push(buyerId);
      } else {
        return res.json([]); // no matching buyer → no accounts
      }
    }

    const where = 'WHERE ' + conditions.join(' AND ');
    const accounts = db.prepare(`
      SELECT a.*, f.name AS folder_name, f.color AS folder_color,
        (SELECT MAX(s.date) FROM fb_audit_sessions s WHERE s.ad_account = a.name AND s.deleted_at IS NULL) AS last_audit_date,
        (SELECT MAX(c.date) FROM fb_change_log c WHERE c.ad_account = a.name) AS last_change_date,
        (SELECT COUNT(*) FROM fb_change_log c WHERE c.ad_account = a.name) AS change_count,
        (SELECT s.performance_data FROM fb_audit_sessions s WHERE s.ad_account = a.name AND s.performance_data IS NOT NULL ORDER BY s.date DESC, s.created_at DESC LIMIT 1) AS last_performance_data,
        (SELECT s.id FROM fb_audit_sessions s WHERE s.ad_account = a.name AND s.performance_data IS NOT NULL ORDER BY s.date DESC, s.created_at DESC LIMIT 1) AS last_performance_session_id
      FROM fb_ad_accounts a
      LEFT JOIN fb_folders f ON f.id = a.folder_id
      ${where}
      ORDER BY a.name COLLATE NOCASE ASC
    `).all(...params).map(a => {
      const enriched = enrichAccountWithFieldValues(a);
      return { ...enriched, last_performance_data: a.last_performance_data ? JSON.parse(a.last_performance_data) : null };
    });

    // Attach assigned buyers from junction table
    const buyerRows = db.prepare(`
      SELECT ab.account_id, b.name FROM fb_account_buyers ab
      JOIN fb_media_buyers b ON b.id = ab.buyer_id
    `).all();
    const buyerMap = {};
    buyerRows.forEach(r => {
      if (!buyerMap[r.account_id]) buyerMap[r.account_id] = [];
      buyerMap[r.account_id].push(r.name);
    });

    res.json(accounts.map(a => ({ ...a, assigned_buyers: buyerMap[a.id] || [] })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch ad accounts' });
  }
});

function folderIdOrNull(value) {
  if (value === undefined || value === null || value === '' || value === 'none') return null;
  const folder = db.prepare('SELECT id FROM fb_folders WHERE id = ?').get(value);
  if (!folder) throw Object.assign(new Error('Folder not found'), { status: 400 });
  return folder.id;
}

function accountRow(id) {
  const row = db.prepare(`
    SELECT a.*, f.name AS folder_name, f.color AS folder_color
    FROM fb_ad_accounts a LEFT JOIN fb_folders f ON f.id = a.folder_id WHERE a.id = ?
  `).get(id);
  if (!row) return null;
  const buyers = db.prepare(
    'SELECT b.name FROM fb_account_buyers ab JOIN fb_media_buyers b ON b.id = ab.buyer_id WHERE ab.account_id = ? ORDER BY b.name'
  ).all(id).map(b => b.name);
  return { ...enrichAccountWithFieldValues(row), assigned_buyers: buyers };
}

router.post('/ad-accounts', (req, res) => {
  try {
    const { name, website, notes, folder_id } = req.body;
    const clean = (name || '').trim();
    if (!clean) return res.status(400).json({ error: 'Name is required' });
    const existing = db.prepare('SELECT id, deleted_at FROM fb_ad_accounts WHERE LOWER(name) = LOWER(?)').get(clean);
    if (existing) {
      return res.status(409).json({
        error: existing.deleted_at
          ? 'An account with this name is in the trash — restore it from Admin → Trash'
          : 'An ad account with this name already exists',
      });
    }
    const result = db.prepare('INSERT INTO fb_ad_accounts (name, website, notes, folder_id) VALUES (?, ?, ?, ?)')
      .run(clean, website || null, notes || null, folderIdOrNull(folder_id));
    // A media buyer who adds an account is assigned to it, so it shows up in their own lists straight away.
    const user = getRequestUser(req);
    if (user && user.role !== 'admin') {
      const buyer = buyerForUser(user);
      if (buyer) db.prepare('INSERT OR IGNORE INTO fb_account_buyers (account_id, buyer_id) VALUES (?, ?)').run(result.lastInsertRowid, buyer.id);
    }
    res.status(201).json(accountRow(result.lastInsertRowid));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'An ad account with this name already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create ad account' });
  }
});

router.patch('/ad-accounts/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { name, active, website, notes, custom_fields } = req.body;
    const existing = db.prepare('SELECT * FROM fb_ad_accounts WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Ad account not found' });
    const newName = name !== undefined ? String(name).trim() : null;
    if (name !== undefined && !newName) return res.status(400).json({ error: 'Name is required' });
    const run = db.transaction(() => {
      db.prepare('UPDATE fb_ad_accounts SET name = COALESCE(?, name), active = COALESCE(?, active), website = COALESCE(?, website), notes = COALESCE(?, notes) WHERE id = ?')
        .run(newName || null, active !== undefined ? active : null, website !== undefined ? (website || null) : null, notes !== undefined ? (notes || null) : null, id);
      if (website !== undefined && !website) db.prepare('UPDATE fb_ad_accounts SET website = NULL WHERE id = ?').run(id);
      if (notes !== undefined && !notes) db.prepare('UPDATE fb_ad_accounts SET notes = NULL WHERE id = ?').run(id);
      if ('folder_id' in req.body) {
        db.prepare('UPDATE fb_ad_accounts SET folder_id = ? WHERE id = ?').run(folderIdOrNull(req.body.folder_id), id);
      }
      // History rows reference the account by name — carry them along on a rename.
      if (newName && newName !== existing.name) {
        db.prepare('UPDATE fb_change_log SET ad_account = ? WHERE ad_account = ?').run(newName, existing.name);
        db.prepare('UPDATE fb_audit_sessions SET ad_account = ? WHERE ad_account = ?').run(newName, existing.name);
        db.prepare('UPDATE fb_action_items SET ad_account = ? WHERE ad_account = ?').run(newName, existing.name);
        db.prepare('UPDATE OR IGNORE fb_saved_names SET ad_account = ? WHERE ad_account = ?').run(newName, existing.name);
      }
      if (custom_fields && typeof custom_fields === 'object') {
        const upsert = db.prepare('INSERT INTO fb_account_field_values (account_id, field_key, value) VALUES (?, ?, ?) ON CONFLICT(account_id, field_key) DO UPDATE SET value = excluded.value');
        Object.entries(custom_fields).forEach(([key, val]) => upsert.run(id, key, val || null));
      }
    });
    run();
    res.json(accountRow(id));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'An ad account with this name already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to update ad account' });
  }
});

// Move several accounts into a folder at once (folder_id null = take them out of any folder)
router.post('/ad-accounts/move', (req, res) => {
  try {
    const { ids, folder_id } = req.body;
    if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'ids required' });
    const folderId = folderIdOrNull(folder_id);
    const update = db.prepare('UPDATE fb_ad_accounts SET folder_id = ? WHERE id = ?');
    db.transaction(() => ids.forEach(id => update.run(folderId, id)))();
    res.json({ success: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Failed to move accounts' });
  }
});

// ─── CLIENT FOLDERS ───────────────────────────────────────────────────────────

router.get('/folders', (req, res) => {
  try {
    const folders = db.prepare(`
      SELECT f.*,
        (SELECT COUNT(*) FROM fb_ad_accounts a WHERE a.folder_id = f.id AND a.deleted_at IS NULL) AS account_count
      FROM fb_folders f ORDER BY f.sort_order ASC, f.name COLLATE NOCASE ASC
    `).all();
    res.json(folders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch folders' });
  }
});

router.post('/folders', (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const max = db.prepare('SELECT MAX(sort_order) AS m FROM fb_folders').get().m || 0;
    const result = db.prepare('INSERT INTO fb_folders (name, color, notes, sort_order) VALUES (?, ?, ?, ?)')
      .run(name, req.body.color || null, req.body.notes || null, max + 1);
    res.status(201).json({ ...db.prepare('SELECT * FROM fb_folders WHERE id = ?').get(result.lastInsertRowid), account_count: 0 });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) return res.status(409).json({ error: 'A folder with this name already exists' });
    console.error(err);
    res.status(500).json({ error: 'Failed to create folder' });
  }
});

router.patch('/folders/:id', (req, res) => {
  try {
    const folder = db.prepare('SELECT * FROM fb_folders WHERE id = ?').get(req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    const name = req.body.name !== undefined ? String(req.body.name).trim() : folder.name;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    db.prepare('UPDATE fb_folders SET name = ?, color = ?, notes = ?, sort_order = ? WHERE id = ?').run(
      name,
      req.body.color !== undefined ? (req.body.color || null) : folder.color,
      req.body.notes !== undefined ? (req.body.notes || null) : folder.notes,
      req.body.sort_order !== undefined ? req.body.sort_order : folder.sort_order,
      folder.id
    );
    res.json(db.prepare('SELECT * FROM fb_folders WHERE id = ?').get(folder.id));
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) return res.status(409).json({ error: 'A folder with this name already exists' });
    console.error(err);
    res.status(500).json({ error: 'Failed to update folder' });
  }
});

// Deleting a folder never deletes accounts — they just leave the folder.
router.delete('/folders/:id', (req, res) => {
  try {
    const folder = db.prepare('SELECT id FROM fb_folders WHERE id = ?').get(req.params.id);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    db.transaction(() => {
      db.prepare('UPDATE fb_ad_accounts SET folder_id = NULL WHERE folder_id = ?').run(folder.id);
      db.prepare('DELETE FROM fb_folders WHERE id = ?').run(folder.id);
    })();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete folder' });
  }
});

router.delete('/ad-accounts/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM fb_ad_accounts WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Ad account not found' });
    db.prepare("UPDATE fb_ad_accounts SET deleted_at = datetime('now') WHERE id = ?").run(id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete ad account' });
  }
});

// ─── ACCOUNT BUYER ASSIGNMENTS ───────────────────────────────────────────────

router.post('/ad-accounts/:id/buyers', (req, res) => {
  try {
    const { id } = req.params;
    const { buyer_id } = req.body;
    if (!buyer_id) return res.status(400).json({ error: 'buyer_id required' });
    db.prepare('INSERT OR IGNORE INTO fb_account_buyers (account_id, buyer_id) VALUES (?, ?)').run(id, buyer_id);
    const buyers = db.prepare(
      'SELECT b.id, b.name FROM fb_account_buyers ab JOIN fb_media_buyers b ON b.id = ab.buyer_id WHERE ab.account_id = ? ORDER BY b.name ASC'
    ).all(id);
    res.json(buyers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to assign buyer' });
  }
});

router.delete('/ad-accounts/:id/buyers/:buyerId', (req, res) => {
  try {
    const { id, buyerId } = req.params;
    db.prepare('DELETE FROM fb_account_buyers WHERE account_id = ? AND buyer_id = ?').run(id, buyerId);
    const buyers = db.prepare(
      'SELECT b.id, b.name FROM fb_account_buyers ab JOIN fb_media_buyers b ON b.id = ab.buyer_id WHERE ab.account_id = ? ORDER BY b.name ASC'
    ).all(id);
    res.json(buyers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to remove buyer' });
  }
});

// ─── CAMPAIGN GROUPS ─────────────────────────────────────────────────────────

router.get('/campaign-groups', (req, res) => {
  try {
    const { account_id, account_name } = req.query;
    let id = account_id;
    if (!id && account_name) {
      const acct = db.prepare('SELECT id FROM fb_ad_accounts WHERE name = ?').get(account_name);
      id = acct?.id;
    }
    if (!id) return res.json([]);
    const groups = db.prepare('SELECT * FROM fb_campaign_groups WHERE account_id = ? AND active = 1 ORDER BY sort_order ASC, id ASC').all(id);
    res.json(groups);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to fetch campaign groups' }); }
});

router.get('/ad-accounts/:id/campaign-groups', (req, res) => {
  try {
    const groups = db.prepare('SELECT * FROM fb_campaign_groups WHERE account_id = ? ORDER BY sort_order ASC, id ASC').all(req.params.id);
    res.json(groups);
  } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to fetch campaign groups' }); }
});

router.post('/ad-accounts/:id/campaign-groups', (req, res) => {
  try {
    const { name, target_cpl, sort_order } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
    const result = db.prepare('INSERT INTO fb_campaign_groups (account_id, name, target_cpl, sort_order) VALUES (?, ?, ?, ?)').run(req.params.id, name.trim(), target_cpl ?? null, sort_order ?? 0);
    res.status(201).json(db.prepare('SELECT * FROM fb_campaign_groups WHERE id = ?').get(result.lastInsertRowid));
  } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to create campaign group' }); }
});

router.patch('/campaign-groups/:id', (req, res) => {
  try {
    const { name, target_cpl, sort_order, active } = req.body;
    const existing = db.prepare('SELECT * FROM fb_campaign_groups WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Not found' });
    db.prepare('UPDATE fb_campaign_groups SET name = COALESCE(?, name), target_cpl = COALESCE(?, target_cpl), sort_order = COALESCE(?, sort_order), active = COALESCE(?, active) WHERE id = ?')
      .run(name ?? null, target_cpl ?? null, sort_order ?? null, active ?? null, req.params.id);
    res.json(db.prepare('SELECT * FROM fb_campaign_groups WHERE id = ?').get(req.params.id));
  } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to update campaign group' }); }
});

router.delete('/campaign-groups/:id', (req, res) => {
  try {
    db.prepare('DELETE FROM fb_campaign_groups WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Failed to delete campaign group' }); }
});

// ─── ACCOUNT CUSTOM FIELDS ────────────────────────────────────────────────────

router.get('/account-fields', (req, res) => {
  try {
    const { all } = req.query;
    const query = all === '1'
      ? 'SELECT * FROM fb_account_fields ORDER BY sort_order ASC, id ASC'
      : 'SELECT * FROM fb_account_fields WHERE active = 1 ORDER BY sort_order ASC, id ASC';
    const fields = db.prepare(query).all().map(parseField);
    res.json(fields);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch account fields' });
  }
});

function parseField(f) {
  if (!f) return f;
  return { ...f, options: f.options ? JSON.parse(f.options) : [] };
}

router.post('/account-fields', (req, res) => {
  try {
    const { label, field_type = 'text', options = [], pinned = 0 } = req.body;
    if (!label || !label.trim()) return res.status(400).json({ error: 'Label is required' });
    const field_key = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const maxOrder = db.prepare('SELECT MAX(sort_order) as m FROM fb_account_fields').get();
    const sort_order = (maxOrder.m || 0) + 1;
    const result = db.prepare('INSERT INTO fb_account_fields (label, field_key, field_type, sort_order, options, pinned) VALUES (?, ?, ?, ?, ?, ?)').run(label.trim(), field_key, field_type, sort_order, JSON.stringify(options), pinned ? 1 : 0);
    const created = parseField(db.prepare('SELECT * FROM fb_account_fields WHERE id = ?').get(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'A field with this key already exists' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create account field' });
  }
});

router.patch('/account-fields/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { label, field_type, sort_order, active, options, pinned } = req.body;
    const existing = db.prepare('SELECT * FROM fb_account_fields WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Field not found' });
    db.prepare('UPDATE fb_account_fields SET label = COALESCE(?, label), field_type = COALESCE(?, field_type), sort_order = COALESCE(?, sort_order), active = COALESCE(?, active), options = COALESCE(?, options), pinned = COALESCE(?, pinned) WHERE id = ?')
      .run(label || null, field_type || null, sort_order !== undefined ? sort_order : null, active !== undefined ? active : null, options !== undefined ? JSON.stringify(options) : null, pinned !== undefined ? (pinned ? 1 : 0) : null, id);
    const updated = parseField(db.prepare('SELECT * FROM fb_account_fields WHERE id = ?').get(id));
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update account field' });
  }
});

router.post('/account-fields/reorder', (req, res) => {
  try {
    const { order } = req.body; // [{ id, sort_order }, ...]
    if (!Array.isArray(order)) return res.status(400).json({ error: 'order must be an array' });
    const update = db.prepare('UPDATE fb_account_fields SET sort_order = ? WHERE id = ?');
    const run = db.transaction(() => order.forEach(({ id, sort_order }) => update.run(sort_order, id)));
    run();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reorder fields' });
  }
});

router.delete('/account-fields/:id', (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM fb_account_fields WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Field not found' });
    db.prepare('DELETE FROM fb_account_field_values WHERE field_key = ?').run(existing.field_key);
    db.prepare('DELETE FROM fb_account_fields WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete account field' });
  }
});

// ─── ACCOUNT DETAIL ───────────────────────────────────────────────────────────

router.get('/ad-accounts/:id/detail', (req, res) => {
  try {
    const { id } = req.params;
    const account = db.prepare(`
      SELECT a.*, f.name AS folder_name, f.color AS folder_color
      FROM fb_ad_accounts a LEFT JOIN fb_folders f ON f.id = a.folder_id WHERE a.id = ?
    `).get(id);
    if (!account) return res.status(404).json({ error: 'Account not found' });

    const enriched = enrichAccountWithFieldValues(account);

    // Assigned buyers from junction table
    const buyers = db.prepare(
      'SELECT b.id, b.name FROM fb_account_buyers ab JOIN fb_media_buyers b ON b.id = ab.buyer_id WHERE ab.account_id = ? ORDER BY b.name ASC'
    ).all(id);

    // Recent audit sessions (last 20)
    const auditSessions = db.prepare(
      'SELECT * FROM fb_audit_sessions WHERE ad_account = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC LIMIT 20'
    ).all(account.name).map(r => ({
      ...r,
      answers: JSON.parse(r.answers),
      performance_data: r.performance_data ? JSON.parse(r.performance_data) : null,
      flagged_ads: r.flagged_ads ? JSON.parse(r.flagged_ads) : [],
    }));

    // Recent change log entries (last 20)
    const changeLog = db.prepare(
      'SELECT * FROM fb_change_log WHERE ad_account = ? ORDER BY date DESC, created_at DESC LIMIT 20'
    ).all(account.name);

    res.json({ ...enriched, assigned_buyers: buyers, audit_sessions: auditSessions, change_log: changeLog });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch account detail' });
  }
});

// ─── AUDIT SESSIONS ───────────────────────────────────────────────────────────

function autoLogFlaggedAds(flaggedAds, { date, media_buyer, ad_account }) {
  if (!Array.isArray(flaggedAds) || !flaggedAds.length) return;
  const insert = db.prepare(`
    INSERT INTO fb_change_log (date, change_level, media_buyer, ad_account, campaign_name, ad_name, changes_made_to, what_changed, why_changed)
    VALUES (?, 'Ad Level', ?, ?, ?, ?, ?, ?, ?)
  `);
  flaggedAds.forEach(ad => {
    insert.run(
      date,
      media_buyer || null,
      ad_account,
      ad.campaign_name || null,
      ad.ad_name || null,
      ad.action_taken || null,
      `Ad flagged: spent 2–3× target CPL with 0 leads. Action taken: ${ad.action_taken || 'N/A'}`,
      ad.notes || 'Zero lead performance — exceeded CPL threshold'
    );
  });
}

router.post('/audit-sessions', (req, res) => {
  try {
    const { date, media_buyer, ad_account, answers, issue_count, performance_data, flagged_ads } = req.body;
    if (!date || !ad_account || !answers) return res.status(400).json({ error: 'date, ad_account, and answers are required' });
    const result = db.prepare(`
      INSERT INTO fb_audit_sessions (date, media_buyer, ad_account, answers, issue_count, performance_data, flagged_ads)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      date, media_buyer || null, ad_account, JSON.stringify(answers), issue_count || 0,
      performance_data ? JSON.stringify(performance_data) : null,
      flagged_ads ? JSON.stringify(flagged_ads) : null
    );
    if (flagged_ads?.length) autoLogFlaggedAds(flagged_ads, { date, media_buyer, ad_account });
    // Auto-assign buyer to account in junction table
    if (media_buyer) {
      try {
        const acct = db.prepare('SELECT id FROM fb_ad_accounts WHERE name = ?').get(ad_account);
        const buyer = db.prepare('SELECT id FROM fb_media_buyers WHERE name = ?').get(media_buyer);
        if (acct && buyer) db.prepare('INSERT OR IGNORE INTO fb_account_buyers (account_id, buyer_id) VALUES (?, ?)').run(acct.id, buyer.id);
      } catch { /* ignore */ }
    }
    const row = db.prepare('SELECT * FROM fb_audit_sessions WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ ...row, answers: JSON.parse(row.answers) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save audit session' });
  }
});

router.patch('/audit-sessions/:id', (req, res) => {
  try {
    const { id } = req.params;
    const row = db.prepare('SELECT * FROM fb_audit_sessions WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Session not found' });
    const { date, media_buyer, ad_account, answers, issue_count, performance_data, flagged_ads } = req.body;
    const resolvedDate = date || row.date;
    const resolvedAccount = ad_account || row.ad_account;
    const resolvedBuyer = media_buyer ?? row.media_buyer;
    db.prepare(`
      UPDATE fb_audit_sessions SET
        date = ?, media_buyer = ?, ad_account = ?,
        answers = COALESCE(?, answers), issue_count = COALESCE(?, issue_count),
        performance_data = COALESCE(?, performance_data),
        flagged_ads = COALESCE(?, flagged_ads)
      WHERE id = ?
    `).run(
      resolvedDate, resolvedBuyer, resolvedAccount,
      answers ? JSON.stringify(answers) : null, issue_count ?? null,
      performance_data ? JSON.stringify(performance_data) : null,
      flagged_ads ? JSON.stringify(flagged_ads) : null,
      id
    );
    // Only log ads that weren't already flagged on this session — re-saving must not duplicate change log rows.
    if (flagged_ads?.length) {
      const key = ad => `${ad.campaign_name || ''}|${ad.ad_name || ''}`;
      let previous = [];
      try { previous = JSON.parse(row.flagged_ads || '[]') || []; } catch { /* ignore */ }
      const seen = new Set(previous.map(key));
      autoLogFlaggedAds(flagged_ads.filter(ad => !seen.has(key(ad))), { date: resolvedDate, media_buyer: resolvedBuyer, ad_account: resolvedAccount });
    }
    const updated = db.prepare('SELECT * FROM fb_audit_sessions WHERE id = ?').get(id);
    res.json({ ...updated, answers: JSON.parse(updated.answers) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update audit session' });
  }
});

router.get('/audit-sessions', (req, res) => {
  try {
    const { ad_account, media_buyer, date_from, date_to, page: pg, limit: lm } = req.query;
    const page = parseInt(pg) || 1;
    const limit = parseInt(lm) || 50;
    const offset = (page - 1) * limit;
    const conditions = ['deleted_at IS NULL'];
    const params = [];
    if (ad_account) { conditions.push('ad_account = ?'); params.push(ad_account); }
    if (media_buyer) { conditions.push('media_buyer = ?'); params.push(media_buyer); }
    if (date_from) { conditions.push('date >= ?'); params.push(date_from); }
    if (date_to) { conditions.push('date <= ?'); params.push(date_to); }
    const where = 'WHERE ' + conditions.join(' AND ');
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM fb_audit_sessions ${where}`).get(...params).cnt;
    const rows = db.prepare(`SELECT * FROM fb_audit_sessions ${where} ORDER BY date DESC, created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    res.json({ data: rows.map(r => ({ ...r, answers: JSON.parse(r.answers) })), total, page, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch audit sessions' });
  }
});

router.get('/audit-sessions/:id', (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM fb_audit_sessions WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json({ ...row, answers: JSON.parse(row.answers) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

router.delete('/audit-sessions/:id', (req, res) => {
  try {
    const row = db.prepare('SELECT id FROM fb_audit_sessions WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    db.prepare("UPDATE fb_audit_sessions SET deleted_at = datetime('now') WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

// ─── TRASH ───────────────────────────────────────────────────────────────────

router.get('/trash', (req, res) => {
  try {
    const sessions = db.prepare(`SELECT id, date, media_buyer, ad_account, issue_count, deleted_at FROM fb_audit_sessions WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`).all();
    const accounts = db.prepare(`SELECT id, name, deleted_at FROM fb_ad_accounts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`);
    res.json({ sessions, accounts: accounts.all() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch trash' });
  }
});

router.post('/trash/restore', (req, res) => {
  try {
    const { type, id } = req.body;
    if (type === 'session') {
      db.prepare('UPDATE fb_audit_sessions SET deleted_at = NULL WHERE id = ?').run(id);
    } else if (type === 'account') {
      db.prepare('UPDATE fb_ad_accounts SET deleted_at = NULL WHERE id = ?').run(id);
    } else {
      return res.status(400).json({ error: 'Invalid type' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to restore item' });
  }
});

router.delete('/trash/permanent', (req, res) => {
  try {
    const { type, id } = req.body;
    if (type === 'session') {
      db.prepare('DELETE FROM fb_audit_sessions WHERE id = ?').run(id);
    } else if (type === 'account') {
      db.prepare('DELETE FROM fb_ad_accounts WHERE id = ?').run(id);
    } else {
      return res.status(400).json({ error: 'Invalid type' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to permanently delete item' });
  }
});

// ─── CHANGE LOG ───────────────────────────────────────────────────────────────

const CHANGE_FIELDS = ['date', 'change_level', 'media_buyer', 'ad_account', 'campaign_name', 'ad_set_name', 'ad_name', 'changes_made_to', 'what_changed', 'why_changed'];

// `skip` lets the stats endpoint leave out one filter so its own chips keep showing every option's count.
function buildChangeLogFilter(query, skip = []) {
  const { ad_account, media_buyer, date_from, date_to, change_level, changes_made_to, search, folder_id } = query;
  const conditions = [];
  const params = [];
  const use = key => !skip.includes(key);

  if (ad_account && use('ad_account')) { conditions.push('c.ad_account = ?'); params.push(ad_account); }
  if (folder_id && use('folder_id')) {
    if (folder_id === 'none') {
      conditions.push('(c.ad_account IS NULL OR c.ad_account NOT IN (SELECT name FROM fb_ad_accounts WHERE folder_id IS NOT NULL))');
    } else {
      conditions.push('c.ad_account IN (SELECT name FROM fb_ad_accounts WHERE folder_id = ?)');
      params.push(folder_id);
    }
  }
  if (media_buyer && use('media_buyer')) { conditions.push('c.media_buyer = ?'); params.push(media_buyer); }
  if (date_from && use('date')) { conditions.push('c.date >= ?'); params.push(date_from); }
  if (date_to && use('date')) { conditions.push('c.date <= ?'); params.push(date_to); }
  if (change_level && use('change_level')) { conditions.push('c.change_level = ?'); params.push(change_level); }
  if (changes_made_to && use('changes_made_to')) { conditions.push('c.changes_made_to = ?'); params.push(changes_made_to); }
  if (search && use('search')) {
    const like = `%${search}%`;
    conditions.push('(c.campaign_name LIKE ? OR c.ad_set_name LIKE ? OR c.ad_name LIKE ? OR c.what_changed LIKE ? OR c.why_changed LIKE ? OR c.ad_account LIKE ? OR c.media_buyer LIKE ?)');
    params.push(like, like, like, like, like, like, like);
  }

  return { where: conditions.length ? 'WHERE ' + conditions.join(' AND ') : '', params };
}

const CHANGE_SELECT = `
  SELECT c.*, a.id AS account_id, a.folder_id, f.name AS folder_name, f.color AS folder_color,
    (SELECT ai.id FROM fb_action_items ai WHERE ai.change_log_id = c.id LIMIT 1) AS action_item_id,
    (SELECT ai.title FROM fb_action_items ai WHERE ai.change_log_id = c.id LIMIT 1) AS action_item_title
  FROM fb_change_log c
  LEFT JOIN fb_ad_accounts a ON a.name = c.ad_account
  LEFT JOIN fb_folders f ON f.id = a.folder_id`;

// Values in CHANGE_FIELDS order. Level is optional ('' = not set) — the column is NOT NULL.
const changeValues = c => CHANGE_FIELDS.map(k => k === 'change_level' ? (c[k] || '') : (c[k] ?? null));

function changeRow(id) {
  return db.prepare(`${CHANGE_SELECT} WHERE c.id = ?`).get(id);
}

function cleanChange(body) {
  const out = {};
  CHANGE_FIELDS.forEach(k => {
    if (k in body) out[k] = typeof body[k] === 'string' ? (body[k].trim() || null) : (body[k] ?? null);
  });
  return out;
}

// Save the campaign / ad set / ad names on a change so they can be picked next time.
const NAME_KINDS = [['campaign', 'campaign_name', null], ['ad_set', 'ad_set_name', 'campaign_name'], ['ad', 'ad_name', 'ad_set_name']];
function rememberNames(c) {
  if (!c.ad_account) return;
  const up = db.prepare(`
    INSERT INTO fb_saved_names (ad_account, kind, name, parent, last_used_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(ad_account, kind, name) DO UPDATE SET hidden = 0,
      parent = COALESCE(excluded.parent, parent),
      last_used_at = MAX(COALESCE(last_used_at, ''), excluded.last_used_at)
  `);
  NAME_KINDS.forEach(([kind, col, parentCol]) => {
    const name = c[col] && String(c[col]).trim();
    if (name) up.run(c.ad_account, kind, name, parentCol ? (c[parentCol] || null) : null, c.date || new Date().toISOString().slice(0, 10));
  });
}

// Counts for the current filters: by level / type ignore their own filter, so every chip shows what clicking it gives.
router.get('/change-log/stats', (req, res) => {
  try {
    const count = (skip, group) => {
      const { where, params } = buildChangeLogFilter(req.query, skip);
      return db.prepare(`SELECT ${group} AS k, COUNT(*) AS cnt FROM fb_change_log c ${where} GROUP BY ${group}`).all(...params);
    };
    const toMap = rows => Object.fromEntries(rows.filter(r => r.k).map(r => [r.k, r.cnt]));
    const { where, params } = buildChangeLogFilter(req.query);
    const total = db.prepare(`SELECT COUNT(*) AS cnt FROM fb_change_log c ${where}`).get(...params).cnt;
    res.json({
      total,
      byLevel: toMap(count(['change_level'], 'c.change_level')),
      byType: toMap(count(['changes_made_to'], 'c.changes_made_to')),
      byBuyer: toMap(count(['media_buyer'], 'c.media_buyer')),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Change count + last change date per account, for the client sidebar (respects date/search filters only).
router.get('/change-log/account-counts', (req, res) => {
  try {
    const { where, params } = buildChangeLogFilter(req.query, ['ad_account', 'folder_id']);
    const rows = db.prepare(`
      SELECT c.ad_account AS name, COUNT(*) AS cnt, MAX(c.date) AS last_date
      FROM fb_change_log c ${where} GROUP BY c.ad_account
    `).all(...params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch counts' });
  }
});

// Saved campaign / ad set / ad names for an account, most recently used first.
// `campaigns` / `ad_sets` / `ads` are plain name lists; `items` adds kind + parent for smarter picking.
router.get('/change-log/suggestions', (req, res) => {
  try {
    const { ad_account } = req.query;
    if (!ad_account) return res.json({ campaigns: [], ad_sets: [], ads: [], items: [] });
    const items = db.prepare(`
      SELECT kind, name, parent, last_used_at FROM fb_saved_names
      WHERE ad_account = ? AND hidden = 0 ORDER BY last_used_at DESC, name COLLATE NOCASE
    `).all(ad_account);
    const of = k => items.filter(i => i.kind === k).map(i => i.name);
    res.json({ campaigns: of('campaign'), ad_sets: of('ad_set'), ads: of('ad'), items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
});

// Add a name ahead of time, or take one off the pick list (logged changes keep it).
router.post('/saved-names', (req, res) => {
  try {
    const { ad_account, kind, name, parent } = req.body || {};
    if (!ad_account || !['campaign', 'ad_set', 'ad'].includes(kind) || !name?.trim()) return res.status(400).json({ error: 'ad_account, kind and name are required' });
    rememberNames({ ad_account, date: new Date().toISOString().slice(0, 10), [NAME_KINDS.find(k => k[0] === kind)[1]]: name.trim(), ...(kind === 'ad_set' ? { campaign_name: parent } : kind === 'ad' ? { ad_set_name: parent } : {}) });
    res.status(201).json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save name' });
  }
});

router.post('/saved-names/hide', (req, res) => {
  try {
    const { ad_account, kind, name } = req.body || {};
    if (!ad_account || !kind || !name) return res.status(400).json({ error: 'ad_account, kind and name are required' });
    db.prepare('UPDATE fb_saved_names SET hidden = 1 WHERE ad_account = ? AND kind = ? AND name = ?').run(ad_account, kind, name);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to remove name' });
  }
});

router.get('/change-log', (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, parseInt(req.query.limit) || 25);
    const offset = (page - 1) * limit;
    const { where, params } = buildChangeLogFilter(req.query);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM fb_change_log c ${where}`).get(...params).total;
    const data = db.prepare(
      `${CHANGE_SELECT} ${where} ORDER BY c.date DESC, c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, offset);
    res.json({ data, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch change log' });
  }
});

router.post('/change-log', (req, res) => {
  try {
    const c = cleanChange(req.body);
    if (!c.date) return res.status(400).json({ error: 'date is required' });
    if (!c.what_changed) return res.status(400).json({ error: 'Add the update' });
    if (!c.why_changed) return res.status(400).json({ error: 'Add the why' });
    const user = getRequestUser(req);
    const result = db.prepare(`
      INSERT INTO fb_change_log (date, change_level, media_buyer, ad_account, campaign_name, ad_set_name, ad_name, changes_made_to, what_changed, why_changed, logged_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(...changeValues(c), user?.name || null);
    rememberNames(c);
    applyCustom('meta', 'changes', result.lastInsertRowid, req.body.custom_fields);
    res.status(201).json(changeRow(result.lastInsertRowid));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create change log entry' });
  }
});

router.patch('/change-log/:id', (req, res) => {
  try {
    const entry = db.prepare('SELECT * FROM fb_change_log WHERE id = ?').get(req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    const next = { ...entry, ...cleanChange(req.body) };
    if (!next.date) return res.status(400).json({ error: 'date is required' });
    if (!next.what_changed) return res.status(400).json({ error: 'Add the update' });
    // Why is required; older entries without one can still be edited field by field, but it can't be cleared.
    if ('why_changed' in req.body && !next.why_changed) return res.status(400).json({ error: 'Add the why' });
    db.prepare(`
      UPDATE fb_change_log SET date = ?, change_level = ?, media_buyer = ?, ad_account = ?, campaign_name = ?,
        ad_set_name = ?, ad_name = ?, changes_made_to = ?, what_changed = ?, why_changed = ?
      WHERE id = ?
    `).run(...changeValues(next), entry.id);
    rememberNames(next);
    applyCustom('meta', 'changes', entry.id, req.body.custom_fields);
    // Keep the Why of the action item that logged this change in step.
    if ('why_changed' in req.body) db.prepare('UPDATE fb_action_items SET why = ? WHERE change_log_id = ?').run(next.why_changed ?? null, entry.id);
    res.json(changeRow(entry.id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update change log entry' });
  }
});

router.delete('/change-log/:id', (req, res) => {
  try {
    const { id } = req.params;
    const entry = db.prepare('SELECT id FROM fb_change_log WHERE id = ?').get(id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    db.prepare('UPDATE fb_action_items SET change_log_id = NULL WHERE change_log_id = ?').run(id);
    db.prepare('DELETE FROM fb_change_log WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete change log entry' });
  }
});

router.get('/change-log/export', (req, res) => {
  try {
    const { Parser } = require('json2csv');
    const { where, params } = buildChangeLogFilter(req.query);
    const data = db.prepare(
      `SELECT c.id, c.date, f.name AS client_folder, c.ad_account, c.change_level, c.changes_made_to, c.campaign_name, c.ad_set_name, c.ad_name,
              c.what_changed, c.why_changed, c.media_buyer, c.logged_by, c.created_at
       FROM fb_change_log c LEFT JOIN fb_ad_accounts a ON a.name = c.ad_account LEFT JOIN fb_folders f ON f.id = a.folder_id
       ${where} ORDER BY c.date DESC, c.created_at DESC`
    ).all(...params);
    if (data.length === 0) return res.status(204).send();
    const parser = new Parser({ fields: ['id','date','client_folder','ad_account','change_level','changes_made_to','campaign_name','ad_set_name','ad_name','what_changed','why_changed','media_buyer','logged_by','created_at'] });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=fb-change-log.csv');
    res.send(parser.parse(data));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to export' });
  }
});

// ─── ACTION ITEMS ─────────────────────────────────────────────────────────────
// Client requests to work through. Completing one writes (or updates) its change-log entry.

const ACTION_STATUSES = ['todo', 'in_progress', 'done'];
const ACTION_PRIORITIES = ['low', 'normal', 'high'];
const ACTION_FIELDS = ['ad_account', 'title', 'details', 'requested_by', 'requested_date', 'due_date', 'priority', 'assignee', 'added_date', 'why'];

const ACTION_SELECT = `
  SELECT ai.*, a.id AS account_id, a.folder_id, f.name AS folder_name, f.color AS folder_color,
    c.date AS change_date, c.what_changed AS change_what
  FROM fb_action_items ai
  LEFT JOIN fb_ad_accounts a ON a.name = ai.ad_account
  LEFT JOIN fb_folders f ON f.id = a.folder_id
  LEFT JOIN fb_change_log c ON c.id = ai.change_log_id`;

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
    const rows = db.prepare(`${ACTION_SELECT} ${where}
      ORDER BY CASE ai.status WHEN 'done' THEN 1 ELSE 0 END,
        CASE ai.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
        CASE WHEN ai.due_date IS NULL THEN 1 ELSE 0 END, ai.due_date,
        ai.completed_at DESC, ai.created_at DESC
      LIMIT 1000`).all(...params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch action items' });
  }
});

router.post('/action-items', (req, res) => {
  try {
    const a = cleanAction(req.body);
    if (!a.title) return res.status(400).json({ error: 'Describe what needs doing' });
    if (!a.why) return res.status(400).json({ error: 'Add the why' });
    const status = ACTION_STATUSES.includes(req.body.status) && req.body.status !== 'done' ? req.body.status : 'todo';
    const user = getRequestUser(req);
    const r = db.prepare(`
      INSERT INTO fb_action_items (ad_account, title, details, requested_by, requested_date, due_date, priority, assignee, status, created_by, added_date, why)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(a.ad_account ?? null, a.title, a.details ?? null, a.requested_by ?? null, a.requested_date ?? null,
      a.due_date ?? null, a.priority || 'normal', a.assignee ?? null, status, user?.name || null,
      a.added_date || new Date().toISOString().slice(0, 10), a.why ?? null);
    applyCustom('meta', 'actions', r.lastInsertRowid, req.body.custom_fields);
    res.status(201).json(actionRow(r.lastInsertRowid));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create action item' });
  }
});

// Edit fields and/or move between To do / In progress. Moving back from Done reopens it and removes the change it logged.
router.patch('/action-items/:id', (req, res) => {
  try {
    const item = db.prepare('SELECT * FROM fb_action_items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Action item not found' });
    const next = { ...item, ...cleanAction(req.body) };
    if (!next.added_date) next.added_date = item.added_date || (item.created_at || '').slice(0, 10) || null;
    if (!next.title) return res.status(400).json({ error: 'Describe what needs doing' });
    if ('why' in req.body && !next.why) return res.status(400).json({ error: 'Add the why' });
    let status = item.status;
    if (req.body.status !== undefined) {
      if (!ACTION_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
      if (req.body.status === 'done' && item.status !== 'done') return res.status(400).json({ error: 'Use complete to mark an item done' });
      status = req.body.status;
    }
    const reopened = item.status === 'done' && status !== 'done';
    // Reopening undoes the completion: the change it logged comes out of the change log.
    const removedChangeId = reopened ? item.change_log_id : null;
    db.transaction(() => {
      db.prepare(`
        UPDATE fb_action_items SET ad_account = ?, title = ?, details = ?, requested_by = ?, requested_date = ?, due_date = ?,
          priority = ?, assignee = ?, added_date = ?, why = ?, status = ?, updated_at = CURRENT_TIMESTAMP,
          completed_at = CASE WHEN ? THEN NULL ELSE completed_at END,
          completed_by = CASE WHEN ? THEN NULL ELSE completed_by END,
          change_log_id = CASE WHEN ? THEN NULL ELSE change_log_id END
        WHERE id = ?
      `).run(...ACTION_FIELDS.map(k => next[k] ?? null), status, reopened ? 1 : 0, reopened ? 1 : 0, reopened ? 1 : 0, item.id);
      if (removedChangeId) db.prepare('DELETE FROM fb_change_log WHERE id = ?').run(removedChangeId);
      // The item and the change it logged share one Why.
      else if ('why' in req.body && (next.why ?? null) !== (item.why ?? null) && item.change_log_id) db.prepare('UPDATE fb_change_log SET why_changed = ? WHERE id = ?').run(next.why ?? null, item.change_log_id);
      applyCustom('meta', 'actions', item.id, req.body.custom_fields);
    })();
    res.json({ ...actionRow(item.id), removed_change_id: removedChangeId || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update action item' });
  }
});

// Mark done. With `change` it also logs the change (or updates the entry logged the last time it was completed).
router.post('/action-items/:id/complete', (req, res) => {
  try {
    const item = db.prepare('SELECT * FROM fb_action_items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Action item not found' });
    const user = getRequestUser(req);
    const run = db.transaction(() => {
      let changeId = item.change_log_id && db.prepare('SELECT id FROM fb_change_log WHERE id = ?').get(item.change_log_id) ? item.change_log_id : null;
      if (req.body.change) {
        const c = { ad_account: item.ad_account, ...cleanChange(req.body.change) };
        if (!('why_changed' in req.body.change)) c.why_changed = item.why ?? null;
        if (!c.date) { const e = new Error('date is required'); e.status = 400; throw e; }
        if (!c.what_changed) { const e = new Error('Add the update'); e.status = 400; throw e; }
        if (!c.why_changed) { const e = new Error('Add the why'); e.status = 400; throw e; }
        if (changeId) {
          db.prepare(`UPDATE fb_change_log SET date = ?, change_level = ?, media_buyer = ?, ad_account = ?, campaign_name = ?,
            ad_set_name = ?, ad_name = ?, changes_made_to = ?, what_changed = ?, why_changed = ? WHERE id = ?`)
            .run(...changeValues(c), changeId);
        } else {
          changeId = db.prepare(`
            INSERT INTO fb_change_log (date, change_level, media_buyer, ad_account, campaign_name, ad_set_name, ad_name, changes_made_to, what_changed, why_changed, logged_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(...changeValues(c), user?.name || null).lastInsertRowid;
        }
        rememberNames(c);
        applyCustom('meta', 'changes', changeId, req.body.change.custom_fields);
        db.prepare('UPDATE fb_action_items SET why = ? WHERE id = ?').run(c.why_changed ?? null, item.id);
      } else {
        // Closed without logging a change: the item still needs its Why.
        const why = (typeof req.body.why === 'string' && req.body.why.trim()) || item.why;
        if (!why) { const e = new Error('Add the why'); e.status = 400; throw e; }
        db.prepare('UPDATE fb_action_items SET why = ? WHERE id = ?').run(why, item.id);
      }
      db.prepare(`UPDATE fb_action_items SET status = 'done', change_log_id = ?, completed_at = CURRENT_TIMESTAMP,
        completed_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(changeId, user?.name || null, item.id);
      return changeId;
    });
    const changeId = run();
    res.json({ item: actionRow(item.id), change: changeId ? changeRow(changeId) : null });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Failed to complete action item' });
  }
});

// Deleting an item never deletes the change it produced.
router.delete('/action-items/:id', (req, res) => {
  try {
    const r = db.prepare('DELETE FROM fb_action_items WHERE id = ?').run(req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Action item not found' });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete action item' });
  }
});

module.exports = router;
