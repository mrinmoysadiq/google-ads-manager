const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Use persistent disk path on Render (/var/data), fallback to local for development
const dbDir = process.env.RENDER ? '/var/data' : path.join(__dirname);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'ads_manager.db');
console.log(`Database path: ${dbPath}`);
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Default type for an outreach stage, inferred from the original seeded stage names
function inferOutreachStageType(name) {
  const n = (name || '').trim().toLowerCase();
  if (n === 'new lead') return 'new';
  if (/^touchpoint \d+$/.test(n)) return 'touchpoint';
  const byName = {
    'interested': 'interested',
    'not interested': 'not_interested',
    'appointment booked': 'booked',
    'no show': 'no_show',
    'meeting done - not interested': 'meeting_lost',
    'started trial': 'trial',
    'closed / booked as client': 'won',
    'disqualified / dead': 'dead',
  };
  return byName[n] || 'in_progress';
}

// Built-in lead fields share outreach_custom_fields with custom ones (is_builtin = 1) so a
// single ordered list controls the lead form. Their values stay in outreach_leads columns.
const OUTREACH_BUILTIN_FIELDS = [
  // [field_key, label, field_type, width]
  ['company_name', 'Company Name', 'short_text', 'full'],
  ['source_id', 'Lead Source', 'source', 'half'],
  ['contact_name', 'Contact Name', 'short_text', 'half'],
  ['job_title', 'Job Title', 'short_text', 'half'],
  ['website', 'Website', 'link', 'full'],
  ['industry_id', 'Industry', 'industry', 'half'],
  ['location', 'Location', 'short_text', 'half'],
  ['email', 'Email', 'email', 'half'],
  ['phone', 'Phone', 'phone', 'half'],
  ['fb_page_url', 'Facebook Page URL', 'link', 'full'],
  ['ig_url', 'Instagram URL', 'link', 'full'],
  ['linkedin_url', 'LinkedIn Profile', 'link', 'full'],
  ['specialist_ids', 'Specialist(s)', 'specialists', 'full'],
  ['next_followup_date', 'Next Follow-up', 'date', 'half'],
  ['source_url', 'Source URL', 'link', 'full'],
  ['source_image', 'Source Image', 'image', 'full'],
];

// Adds any built-in field row that's missing (idempotent), after the existing fields
function seedOutreachBuiltinFields() {
  try {
    db.transaction(() => {
      const firstRun = !db.prepare('SELECT 1 FROM outreach_custom_fields WHERE is_builtin = 1').get();
      if (firstRun) {
        // Custom fields were sized in pixels; wide ones become full-width in the new grid layout
        db.exec("UPDATE outreach_custom_fields SET width = 'full' WHERE is_builtin = 0 AND width_px > 300");
      }
      const insert = db.prepare(`
        INSERT INTO outreach_custom_fields (label, field_key, field_type, sort_order, width, is_builtin, required)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `);
      OUTREACH_BUILTIN_FIELDS.forEach(([key, label, type, width]) => {
        if (db.prepare('SELECT 1 FROM outreach_custom_fields WHERE field_key = ? AND is_builtin = 1').get(key)) return;
        // A custom field already using this key keeps its values under a new key
        const clash = db.prepare('SELECT id FROM outreach_custom_fields WHERE field_key = ?').get(key);
        if (clash) {
          db.prepare('UPDATE outreach_lead_custom_values SET field_key = ? WHERE field_key = ?').run(`${key}_custom`, key);
          db.prepare('UPDATE outreach_custom_fields SET field_key = ? WHERE id = ?').run(`${key}_custom`, clash.id);
        }
        // Place it right after the built-in that precedes it in the list (or at the end)
        const prevKey = OUTREACH_BUILTIN_FIELDS[OUTREACH_BUILTIN_FIELDS.findIndex(([k]) => k === key) - 1]?.[0];
        const prev = prevKey && db.prepare('SELECT sort_order FROM outreach_custom_fields WHERE field_key = ? AND is_builtin = 1').get(prevKey);
        let order;
        if (prev) {
          db.prepare('UPDATE outreach_custom_fields SET sort_order = sort_order + 1 WHERE sort_order > ?').run(prev.sort_order);
          order = prev.sort_order + 1;
        } else {
          order = (db.prepare('SELECT MAX(sort_order) as m FROM outreach_custom_fields').get().m || 0) + 1;
        }
        insert.run(label, key, type, order, width, key === 'specialist_ids' ? 1 : 0);
      });
    })();
  } catch (e) { console.error('Built-in lead field seed failed', e); }
}

function initializeDatabase() {
  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_member TEXT NOT NULL,
      account_name TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT DEFAULT 'in_progress',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS slide_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      slide_number INTEGER NOT NULL,
      section_name TEXT NOT NULL,
      field_key TEXT NOT NULL,
      field_value TEXT,
      saved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE TABLE IF NOT EXISTS change_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      team_member TEXT NOT NULL,
      account_name TEXT NOT NULL,
      date TEXT NOT NULL,
      section TEXT NOT NULL,
      change_type TEXT NOT NULL,
      changes_made_note TEXT,
      keywords_paused TEXT,
      pause_reason TEXT,
      keywords_added TEXT,
      add_match_type TEXT,
      add_reason TEXT,
      ads_paused TEXT,
      ads_created TEXT,
      ad_change_reason TEXT,
      audiences_adjusted TEXT,
      bid_changes TEXT,
      other_targeting TEXT,
      targeting_reason TEXT,
      disapproved_asset_type TEXT,
      disapproved_asset_issue TEXT,
      disapproved_asset_action TEXT,
      account_sitelink_issues TEXT,
      account_sitelink_action TEXT,
      campaign_sitelink_issues TEXT,
      campaign_sitelink_action TEXT,
      lp_issue_description TEXT,
      lp_escalated_to TEXT,
      lp_issue_status TEXT,
      asset_status_snapshot TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Add new columns to change_log if they don't exist (for existing deployments)
  const newCols = [
    'disapproved_asset_type TEXT',
    'disapproved_asset_issue TEXT',
    'disapproved_asset_action TEXT',
    'account_sitelink_issues TEXT',
    'account_sitelink_action TEXT',
    'campaign_sitelink_issues TEXT',
    'campaign_sitelink_action TEXT',
    'lp_issue_description TEXT',
    'lp_escalated_to TEXT',
    'lp_issue_status TEXT',
    'asset_status_snapshot TEXT',
  ];
  newCols.forEach(col => {
    const colName = col.split(' ')[0];
    try {
      db.exec(`ALTER TABLE change_log ADD COLUMN ${col}`);
    } catch(e) {
      // Column already exists, ignore
    }
  });

  // Seed accounts if empty
  const accountCount = db.prepare('SELECT COUNT(*) as cnt FROM accounts').get();
  if (accountCount.cnt === 0) {
    const insertAccount = db.prepare('INSERT INTO accounts (name) VALUES (?)');
    ['Client Alpha', 'Client Beta', 'Client Gamma', 'Client Delta', 'Client Epsilon'].forEach(name => {
      insertAccount.run(name);
    });
    console.log('Seeded accounts');
  }

  // Seed team members if empty
  const memberCount = db.prepare('SELECT COUNT(*) as cnt FROM team_members').get();
  if (memberCount.cnt === 0) {
    const insertMember = db.prepare('INSERT INTO team_members (name) VALUES (?)');
    ['Alex', 'Maria', 'James', 'Sara', 'David'].forEach(name => {
      insertMember.run(name);
    });
    console.log('Seeded team members');
  }

  // ── Outreach CRM tables ──────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS outreach_specialists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      manager_id INTEGER REFERENCES outreach_specialists(id),
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_industries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      specialist_id INTEGER NOT NULL REFERENCES outreach_specialists(id),
      company_name TEXT NOT NULL,
      contact_name TEXT,
      job_title TEXT,
      website TEXT,
      industry_id INTEGER REFERENCES outreach_industries(id),
      location TEXT,
      status TEXT NOT NULL DEFAULT 'Contacted',
      next_followup_date TEXT,
      status_updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_touchpoints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      touchpoint_number INTEGER NOT NULL,
      date TEXT,
      channel TEXT,
      message_body TEXT,
      loom_url TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(lead_id, touchpoint_number)
    );

    CREATE TABLE IF NOT EXISTS outreach_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_pipeline_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_lead_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      date TEXT,
      channel TEXT NOT NULL,
      message_body TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_lead_specialists (
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      specialist_id INTEGER NOT NULL REFERENCES outreach_specialists(id) ON DELETE CASCADE,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (lead_id, specialist_id)
    );

    CREATE TABLE IF NOT EXISTS outreach_dashboard_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      card_type TEXT NOT NULL DEFAULT 'count',
      numerator_statuses TEXT NOT NULL DEFAULT '[]',
      denominator TEXT NOT NULL DEFAULT 'total',
      color TEXT DEFAULT '#575ECF',
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS outreach_custom_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      field_key TEXT NOT NULL UNIQUE,
      field_type TEXT NOT NULL DEFAULT 'text',
      options TEXT DEFAULT '[]',
      sort_order INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_lead_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#8a8680',
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS outreach_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      color TEXT NOT NULL DEFAULT '#6b7280',
      active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Dated free-text notes on a lead (shown in the drawer's activity timeline)
    CREATE TABLE IF NOT EXISTS outreach_lead_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      author TEXT,
      user_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME
    );
    CREATE INDEX IF NOT EXISTS idx_outreach_lead_notes_lead ON outreach_lead_notes(lead_id);

    CREATE TABLE IF NOT EXISTS outreach_lead_custom_values (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES outreach_leads(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      value TEXT,
      UNIQUE(lead_id, field_key)
    );
  `);

  // Seed default industries if empty
  const industryCount = db.prepare('SELECT COUNT(*) as cnt FROM outreach_industries').get();
  if (industryCount.cnt === 0) {
    const insertIndustry = db.prepare('INSERT INTO outreach_industries (name) VALUES (?)');
    [
      'Home Services', 'HVAC', 'Plumbing', 'Roofing', 'Landscaping',
      'Dental Clinic', 'Chiropractic', 'Med Spa', 'Legal Services',
      'Real Estate', 'Financial Services', 'E-commerce', 'SaaS',
      'Fitness & Wellness', 'Education', 'Automotive', 'Other'
    ].forEach(name => insertIndustry.run(name));
    console.log('Seeded outreach industries');
  }
  // Seed lead sources if empty (where a lead came from — colours its pipeline card)
  const sourceCount = db.prepare('SELECT COUNT(*) as cnt FROM outreach_lead_sources').get();
  if (sourceCount.cnt === 0) {
    const insertSource = db.prepare('INSERT INTO outreach_lead_sources (name, color) VALUES (?, ?)');
    [
      ['Manual', '#8a8680'],
      ['Cold Email Responder', '#3b82f6'],
      ['Facebook Ads', '#06b6d4'],
      ['Facebook Ads Library', '#a855f7'],
      ['Cold Call', '#f59e0b'],
      ['Referral', '#22c55e'],
    ].forEach(([name, color]) => insertSource.run(name, color));
    console.log('Seeded outreach lead sources');
  }
  // Seed outreach channels if empty: the defaults, plus any channel already used on a
  // touchpoint or response (channels are stored by name on those rows)
  const channelCount = db.prepare('SELECT COUNT(*) as cnt FROM outreach_channels').get();
  if (channelCount.cnt === 0) {
    const insertChannel = db.prepare('INSERT OR IGNORE INTO outreach_channels (name, color, sort_order) VALUES (?, ?, ?)');
    const defaults = [
      ['LinkedIn', '#0a66c2'], ['Email', '#575ECF'], ['WhatsApp', '#25d366'], ['Facebook', '#1877f2'],
      ['Instagram', '#e1306c'], ['SMS', '#8a8680'], ['Website Form', '#06b6d4'], ['Other', '#6b7280'],
    ];
    defaults.forEach(([name, color], i) => insertChannel.run(name, color, i));
    db.prepare(`
      SELECT channel FROM outreach_touchpoints WHERE channel IS NOT NULL AND TRIM(channel) != ''
      UNION SELECT channel FROM outreach_lead_responses WHERE channel IS NOT NULL AND TRIM(channel) != ''
    `).all().forEach((row, i) => insertChannel.run(row.channel.trim(), '#6b7280', defaults.length + i));
    console.log('Seeded outreach channels');
  }
  // Seed pipeline stages if empty
  const stageCount = db.prepare('SELECT COUNT(*) as cnt FROM outreach_pipeline_stages').get();
  if (stageCount.cnt === 0) {
    const insertStage = db.prepare('INSERT INTO outreach_pipeline_stages (name, order_index) VALUES (?, ?)');
    [
      'New Lead', 'Touchpoint 1', 'Touchpoint 2', 'Touchpoint 3', 'Touchpoint 4', 'Touchpoint 5',
      'Responded', 'Interested', 'Appointment Booked', 'No Show',
      'Meeting Done - Not Interested', 'Started Trial',
      'Closed / Booked as Client', 'Disqualified / Dead',
    ].forEach((name, i) => insertStage.run(name, i + 1));
    console.log('Seeded outreach pipeline stages');
  }

  // Seed default dashboard metric cards if none exist
  const dashCardCount = db.prepare('SELECT COUNT(*) as cnt FROM outreach_dashboard_cards').get();
  if (dashCardCount.cnt === 0) {
    const RESPONDED_S    = JSON.stringify(['Interested','Not Interested','Not interested','Appointment Booked','No Show','Meeting Done - Not Interested','Started Trial','Closed / Booked as Client']);
    const INTERESTED_S   = JSON.stringify(['Interested','Appointment Booked','No Show','Meeting Done - Not Interested','Started Trial','Closed / Booked as Client']);
    const APPOINTMENT_S  = JSON.stringify(['Appointment Booked','No Show','Meeting Done - Not Interested','Started Trial','Closed / Booked as Client']);
    const NO_SHOW_S      = JSON.stringify(['No Show']);
    const CLOSED_S       = JSON.stringify(['Closed / Booked as Client']);
    const TRIAL_S        = JSON.stringify(['Started Trial']);
    const insertCard = db.prepare('INSERT INTO outreach_dashboard_cards (label, card_type, numerator_statuses, denominator, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    [
      ['Total Leads',     'count', '[]',          'total',         '#8a8680',  0],
      ['Responded',       'count', RESPONDED_S,   'total',         '#3b82f6',  1],
      ['Response Rate',   'rate',  RESPONDED_S,   'total',         '#3b82f6',  2],
      ['Interested',      'count', INTERESTED_S,  RESPONDED_S,     '#a855f7',  3],
      ['Interest Rate',   'rate',  INTERESTED_S,  RESPONDED_S,     '#a855f7',  4],
      ['Appts Booked',    'count', APPOINTMENT_S, INTERESTED_S,    '#f59e0b',  5],
      ['Appt Rate',       'rate',  APPOINTMENT_S, INTERESTED_S,    '#f59e0b',  6],
      ['No Shows',        'count', NO_SHOW_S,     APPOINTMENT_S,   '#ef4444',  7],
      ['No Show Rate',    'rate',  NO_SHOW_S,     APPOINTMENT_S,   '#ef4444',  8],
      ['Closed',          'count', CLOSED_S,      APPOINTMENT_S,   '#22c55e',  9],
      ['Close Rate',      'rate',  CLOSED_S,      APPOINTMENT_S,   '#22c55e', 10],
      ['Started Trial',   'count', TRIAL_S,       'total',         '#06b6d4', 11],
    ].forEach(([label, card_type, numerator_statuses, denominator, color, sort_order]) => {
      insertCard.run(label, card_type, numerator_statuses, denominator, color, sort_order);
    });
    console.log('Seeded default dashboard cards');
  }

  // Seed default outreach settings
  db.prepare("INSERT OR IGNORE INTO outreach_settings (key, value) VALUES ('max_touchpoints', '5')").run();

  // One-off: Company Name used to be locked as required. Make it optional once; afterwards
  // admins decide (Admin → Lead Fields).
  try {
    const done = db.prepare("SELECT 1 FROM outreach_settings WHERE key = 'company_name_optional_v1'").get();
    if (!done) {
      db.prepare("UPDATE outreach_custom_fields SET required = 0 WHERE field_key = 'company_name' AND is_builtin = 1").run();
      db.prepare("INSERT INTO outreach_settings (key, value) VALUES ('company_name_optional_v1', '1')").run();
    }
  } catch (e) { console.error('Company name migration failed', e); }

  console.log('Outreach tables initialized');

  // ── LinkedIn Reach Out Tracker tables ────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS linkedin_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      specialist_id INTEGER NOT NULL REFERENCES outreach_specialists(id),
      lead_name TEXT NOT NULL,
      linkedin_profile_url TEXT,
      activity_url TEXT,
      company_name TEXT,
      job_title TEXT,
      industry_id INTEGER REFERENCES outreach_industries(id),
      location TEXT,
      follower_count INTEGER,
      connection_degree TEXT,
      status TEXT NOT NULL DEFAULT 'Identified',
      last_connected_date TEXT,
      next_action_date TEXT,
      notes TEXT,
      source_url TEXT,
      source_image TEXT,
      status_updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      deleted_at TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS linkedin_engagements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      post_url TEXT,
      liked INTEGER DEFAULT 0,
      commented INTEGER DEFAULT 0,
      comment_text TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS linkedin_pipeline_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      active INTEGER DEFAULT 1,
      is_default INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS linkedin_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      performed_by TEXT
    );

    CREATE TABLE IF NOT EXISTS linkedin_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS linkedin_dashboard_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      card_type TEXT NOT NULL DEFAULT 'count',
      numerator_statuses TEXT NOT NULL DEFAULT '[]',
      denominator TEXT NOT NULL DEFAULT 'total',
      color TEXT DEFAULT '#0a66c2',
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS linkedin_followups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      stage_key TEXT NOT NULL,
      date TEXT,
      message_body TEXT,
      is_seen INTEGER DEFAULT 0,
      seen_at DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(lead_id, stage_key)
    );

    CREATE TABLE IF NOT EXISTS linkedin_lead_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      date TEXT,
      channel TEXT NOT NULL DEFAULT 'LinkedIn',
      screenshot TEXT,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS linkedin_lead_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      author_name TEXT,
      message TEXT,
      screenshot TEXT,
      is_read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS linkedin_lead_magnets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES linkedin_leads(id) ON DELETE CASCADE,
      image TEXT NOT NULL,
      caption TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed default LinkedIn pipeline stages
  const liStageCount = db.prepare('SELECT COUNT(*) as cnt FROM linkedin_pipeline_stages').get();
  if (liStageCount.cnt === 0) {
    const insertLiStage = db.prepare('INSERT INTO linkedin_pipeline_stages (name, order_index, is_default) VALUES (?, ?, ?)');
    [
      'Identified', 'Connection Request Sent', 'Connected', 'Engaging (Warming Up)',
      'Ready to Message', 'Follow-up 1', 'Follow-up 2', 'Follow-up 3', 'Follow-up 4',
      'Emailed', 'Replied', 'Meeting Booked', 'Started Trial', 'Closed / Booked as Client',
      'No Response / Dead', 'Disqualified',
    ].forEach((name, i) => insertLiStage.run(name, i + 1, name === 'Identified' ? 1 : 0));
    console.log('Seeded LinkedIn pipeline stages');
  }

  // One-time migration: replace old single 'Message Sent' stage with 4 follow-up stages
  try {
    const oldStage = db.prepare("SELECT * FROM linkedin_pipeline_stages WHERE name = 'Message Sent'").get();
    const alreadyMigrated = db.prepare("SELECT 1 FROM linkedin_pipeline_stages WHERE name = 'Follow-up 1'").get();
    if (oldStage && !alreadyMigrated) {
      // Shift every stage after 'Message Sent' down by 3 to make room for 4 stages in its place
      db.prepare('UPDATE linkedin_pipeline_stages SET order_index = order_index + 3 WHERE order_index > ?').run(oldStage.order_index);
      db.prepare("UPDATE linkedin_pipeline_stages SET name = 'Follow-up 1' WHERE id = ?").run(oldStage.id);
      const insertFollowup = db.prepare('INSERT INTO linkedin_pipeline_stages (name, order_index) VALUES (?, ?)');
      insertFollowup.run('Follow-up 2', oldStage.order_index + 1);
      insertFollowup.run('Follow-up 3', oldStage.order_index + 2);
      insertFollowup.run('Follow-up 4', oldStage.order_index + 3);
      // Move any leads already on the old stage onto Follow-up 1
      db.exec("UPDATE linkedin_leads SET status = 'Follow-up 1' WHERE status = 'Message Sent'");
      db.exec("UPDATE linkedin_status_history SET new_status = 'Follow-up 1' WHERE new_status = 'Message Sent'");
      console.log('Migrated LinkedIn "Message Sent" stage into 4 follow-up stages');
    }
    // Fix up any dashboard cards whose formula referenced the old stage name
    const cards = db.prepare('SELECT * FROM linkedin_dashboard_cards').all();
    const updateCard = db.prepare('UPDATE linkedin_dashboard_cards SET numerator_statuses = ?, denominator = ? WHERE id = ?');
    const replaceStage = (arr) => arr.flatMap(s => s === 'Message Sent' ? ['Follow-up 1', 'Follow-up 2', 'Follow-up 3', 'Follow-up 4'] : [s]);
    cards.forEach(c => {
      let num, den, changed = false;
      try { num = JSON.parse(c.numerator_statuses || '[]'); } catch { num = []; }
      if (num.includes('Message Sent')) { num = replaceStage(num); changed = true; }
      try { den = JSON.parse(c.denominator); } catch { den = c.denominator; }
      if (Array.isArray(den) && den.includes('Message Sent')) { den = replaceStage(den); changed = true; }
      if (changed) updateCard.run(JSON.stringify(num), Array.isArray(den) ? JSON.stringify(den) : (den || 'total'), c.id);
    });
  } catch (e) { /* ignore */ }

  // One-time migration: insert 'Emailed' stage right before 'Replied' (existing installs only)
  try {
    const repliedStage = db.prepare("SELECT * FROM linkedin_pipeline_stages WHERE name = 'Replied'").get();
    const alreadyHasEmailed = db.prepare("SELECT 1 FROM linkedin_pipeline_stages WHERE name = 'Emailed'").get();
    if (repliedStage && !alreadyHasEmailed) {
      db.prepare('UPDATE linkedin_pipeline_stages SET order_index = order_index + 1 WHERE order_index >= ?').run(repliedStage.order_index);
      db.prepare('INSERT INTO linkedin_pipeline_stages (name, order_index) VALUES (?, ?)').run('Emailed', repliedStage.order_index);
      console.log('Inserted LinkedIn "Emailed" stage before "Replied"');
    }
  } catch (e) { /* ignore */ }

  // Seed default LinkedIn settings
  db.prepare("INSERT OR IGNORE INTO linkedin_settings (key, value) VALUES ('warmup_threshold', '3')").run();
  db.prepare("INSERT OR IGNORE INTO linkedin_settings (key, value) VALUES ('engagement_reminder_days', '14')").run();

  // Seed default LinkedIn dashboard cards
  const liCardCount = db.prepare('SELECT COUNT(*) as cnt FROM linkedin_dashboard_cards').get();
  if (liCardCount.cnt === 0) {
    const FOLLOWUP_STAGES = ['Follow-up 1', 'Follow-up 2', 'Follow-up 3', 'Follow-up 4'];
    const CONNECTED_S = JSON.stringify(['Connected', 'Engaging (Warming Up)', 'Ready to Message', ...FOLLOWUP_STAGES, 'Replied', 'Meeting Booked', 'Started Trial', 'Closed / Booked as Client']);
    const MESSAGED_S  = JSON.stringify([...FOLLOWUP_STAGES, 'Replied', 'Meeting Booked', 'Started Trial', 'Closed / Booked as Client']);
    const REPLIED_S   = JSON.stringify(['Replied', 'Meeting Booked', 'Started Trial', 'Closed / Booked as Client']);
    const BOOKED_S    = JSON.stringify(['Meeting Booked', 'Started Trial', 'Closed / Booked as Client']);
    const CLOSED_S    = JSON.stringify(['Closed / Booked as Client']);
    const insertLiCard = db.prepare('INSERT INTO linkedin_dashboard_cards (label, card_type, numerator_statuses, denominator, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    [
      ['Total Leads',     'count', '[]',         'total',      '#8a8680', 0],
      ['Connected',       'count', CONNECTED_S,  'total',      '#0a66c2', 1],
      ['Connection Rate', 'rate',  CONNECTED_S,  'total',      '#0a66c2', 2],
      ['Messaged',        'count', MESSAGED_S,   CONNECTED_S,  '#3b82f6', 3],
      ['Reply Rate',      'rate',  REPLIED_S,    MESSAGED_S,   '#a855f7', 4],
      ['Meetings Booked', 'count', BOOKED_S,     REPLIED_S,    '#f59e0b', 5],
      ['Closed',          'count', CLOSED_S,     BOOKED_S,     '#22c55e', 6],
    ].forEach(([label, card_type, numerator_statuses, denominator, color, sort_order]) => {
      insertLiCard.run(label, card_type, numerator_statuses, denominator, color, sort_order);
    });
    console.log('Seeded LinkedIn dashboard cards');
  }

  console.log('LinkedIn tracker tables initialized');

  // ── Facebook custom fields tables ────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_account_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      field_key TEXT NOT NULL UNIQUE,
      field_type TEXT NOT NULL DEFAULT 'text',
      sort_order INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS fb_account_field_values (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES fb_ad_accounts(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      value TEXT,
      UNIQUE(account_id, field_key)
    );
  `);

  // Column migrations — safe to run every startup (errors ignored if column exists)
  const columnMigrations = [
    'ALTER TABLE outreach_leads ADD COLUMN source_url TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN source_image TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN email TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN phone TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN fb_page_url TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN ig_url TEXT',
    'ALTER TABLE outreach_leads ADD COLUMN linkedin_url TEXT',
    "ALTER TABLE outreach_custom_fields ADD COLUMN width TEXT DEFAULT 'half'",
    'ALTER TABLE outreach_custom_fields ADD COLUMN width_px INTEGER',
    'ALTER TABLE outreach_custom_fields ADD COLUMN height_px INTEGER',
    'ALTER TABLE outreach_status_history ADD COLUMN performed_by TEXT',
    'ALTER TABLE fb_ad_accounts ADD COLUMN website TEXT',
    'ALTER TABLE fb_ad_accounts ADD COLUMN notes TEXT',
    'ALTER TABLE fb_account_fields ADD COLUMN options TEXT',
    'ALTER TABLE fb_account_fields ADD COLUMN pinned INTEGER DEFAULT 0',
    'ALTER TABLE fb_account_fields ADD COLUMN sort_order INTEGER DEFAULT 0',
    'ALTER TABLE fb_audit_sessions ADD COLUMN performance_data TEXT',
    'ALTER TABLE fb_audit_sessions ADD COLUMN flagged_ads TEXT',
    'ALTER TABLE fb_audit_sessions ADD COLUMN deleted_at TEXT DEFAULT NULL',
    'ALTER TABLE fb_ad_accounts ADD COLUMN deleted_at TEXT DEFAULT NULL',
    'ALTER TABLE outreach_leads ADD COLUMN deleted_at TEXT DEFAULT NULL',
    'ALTER TABLE linkedin_pipeline_stages ADD COLUMN is_default INTEGER DEFAULT 0',
    "ALTER TABLE linkedin_leads ADD COLUMN connection_status TEXT DEFAULT 'Not Connected'",
    'ALTER TABLE linkedin_leads ADD COLUMN website TEXT',
    'ALTER TABLE linkedin_leads ADD COLUMN email TEXT',
    'ALTER TABLE linkedin_leads ADD COLUMN phone TEXT',
    'ALTER TABLE linkedin_leads ADD COLUMN is_hot_lead INTEGER DEFAULT 0',
    'ALTER TABLE linkedin_leads ADD COLUMN conversation_summary TEXT',
    'ALTER TABLE linkedin_lead_comments ADD COLUMN author_is_specialist INTEGER DEFAULT 0',
    'ALTER TABLE linkedin_leads ADD COLUMN connection_request_sent_at DATETIME',
    'ALTER TABLE outreach_pipeline_stages ADD COLUMN stage_type TEXT',
    'ALTER TABLE outreach_custom_fields ADD COLUMN is_builtin INTEGER DEFAULT 0',
    'ALTER TABLE outreach_custom_fields ADD COLUMN help_text TEXT',
    'ALTER TABLE outreach_custom_fields ADD COLUMN required INTEGER DEFAULT 0',
    'ALTER TABLE outreach_leads ADD COLUMN source_id INTEGER REFERENCES outreach_lead_sources(id)',
    // Custom card order within a Kanban column (NULL = not placed yet, shown at the top)
    'ALTER TABLE outreach_leads ADD COLUMN board_position REAL',
    // Meta ads: client folders + who logged a change
    'ALTER TABLE fb_ad_accounts ADD COLUMN folder_id INTEGER REFERENCES fb_folders(id) ON DELETE SET NULL',
    'ALTER TABLE fb_change_log ADD COLUMN logged_by TEXT',
  ];

  // Explicit buyer-account assignment table
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_account_buyers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES fb_ad_accounts(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES fb_media_buyers(id) ON DELETE CASCADE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(account_id, buyer_id)
    );
  `);
  // Seed fb_account_buyers from audit history (one-time migration)
  try {
    const pairs = db.prepare(`
      SELECT DISTINCT a.id AS account_id, b.id AS buyer_id
      FROM fb_audit_sessions s
      JOIN fb_ad_accounts a ON a.name = s.ad_account
      JOIN fb_media_buyers b ON b.name = s.media_buyer
      WHERE s.media_buyer IS NOT NULL
    `).all();
    const ins = db.prepare('INSERT OR IGNORE INTO fb_account_buyers (account_id, buyer_id) VALUES (?, ?)');
    for (const p of pairs) ins.run(p.account_id, p.buyer_id);
  } catch (e) { /* ignore */ }

  // Client folders — an agency (or any grouping) that holds several ad accounts.
  // fb_ad_accounts.folder_id points here; NULL = not in a folder.
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT,
      notes TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Campaign groups table (per-account, optional)
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_campaign_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES fb_ad_accounts(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      target_cpl REAL,
      sort_order INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  // Migrate old 'Contacted' status to 'New Lead' (one-time)
  try { db.exec("UPDATE outreach_leads SET status = 'New Lead' WHERE status = 'Contacted'"); } catch (e) { /* ignore */ }
  try { db.exec("UPDATE outreach_status_history SET new_status = 'New Lead' WHERE new_status = 'Contacted'"); } catch (e) { /* ignore */ }
  columnMigrations.forEach(sql => {
    try { db.exec(sql); } catch (e) { /* column already exists */ }
  });
  // Outreach stage types drive metrics and stage behaviour — type untyped stages from their name
  try {
    const setType = db.prepare('UPDATE outreach_pipeline_stages SET stage_type = ? WHERE id = ?');
    db.prepare('SELECT id, name FROM outreach_pipeline_stages WHERE stage_type IS NULL').all()
      .forEach(stage => setType.run(inferOutreachStageType(stage.name), stage.id));
  } catch (e) { console.error('Stage type backfill failed', e); }
  seedOutreachBuiltinFields();
  // Meta change log: auto-logged rows used 'Ad' / 'Campaign' etc. while the UI uses 'Ad Level'.
  try {
    db.exec(`UPDATE fb_change_log SET change_level = change_level || ' Level'
             WHERE change_level IN ('Ad', 'Ad Set', 'Campaign', 'Account')`);
  } catch (e) { /* ignore */ }
  // Ensure exactly one locked, un-deletable default LinkedIn stage exists — new leads
  // always land here. Re-creates it if it was deleted before this protection existed.
  try {
    const hasDefault = db.prepare('SELECT 1 FROM linkedin_pipeline_stages WHERE is_default = 1').get();
    if (!hasDefault) {
      const existing = db.prepare("SELECT * FROM linkedin_pipeline_stages WHERE name = 'Identified'").get();
      if (existing) {
        db.prepare('UPDATE linkedin_pipeline_stages SET is_default = 1 WHERE id = ?').run(existing.id);
      } else {
        const minOrder = db.prepare('SELECT MIN(order_index) as mn FROM linkedin_pipeline_stages').get();
        db.prepare('INSERT INTO linkedin_pipeline_stages (name, order_index, active, is_default) VALUES (?, ?, 1, 1)')
          .run('Identified', (minOrder.mn || 1) - 1);
        console.log('Restored locked default LinkedIn stage "Identified"');
      }
    }
  } catch (e) { /* ignore */ }
  // Auto-purge trash items older than 7 days
  try {
    db.exec(`DELETE FROM fb_audit_sessions WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-7 days')`);
    db.exec(`DELETE FROM fb_ad_accounts WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-7 days')`);
    db.exec(`DELETE FROM outreach_leads WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-7 days')`);
    db.exec(`DELETE FROM linkedin_leads WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-7 days')`);
  } catch (e) { /* ignore */ }
  // Migrate existing specialist_id data into junction table (one-time, safe to re-run)
  try {
    db.exec(`
      INSERT OR IGNORE INTO outreach_lead_specialists (lead_id, specialist_id)
      SELECT id, specialist_id FROM outreach_leads WHERE specialist_id IS NOT NULL
    `);
  } catch (e) { /* ignore */ }
  // Indexes for outreach lead list queries (specialist filter, sort, per-lead subqueries)
  [
    'CREATE INDEX IF NOT EXISTS idx_ols_specialist ON outreach_lead_specialists (specialist_id, lead_id)',
    'CREATE INDEX IF NOT EXISTS idx_outreach_leads_status_updated ON outreach_leads (status_updated_at)',
    'CREATE INDEX IF NOT EXISTS idx_outreach_leads_created ON outreach_leads (created_at)',
    'CREATE INDEX IF NOT EXISTS idx_outreach_leads_status ON outreach_leads (status)',
    'CREATE INDEX IF NOT EXISTS idx_outreach_status_history_lead ON outreach_status_history (lead_id)',
    'CREATE INDEX IF NOT EXISTS idx_outreach_lead_responses_lead ON outreach_lead_responses (lead_id)',
  ].forEach(sql => { try { db.exec(sql); } catch (e) { /* ignore */ } });

  // ── Facebook/Meta Ads tables ─────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_media_buyers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS fb_ad_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed fb_media_buyers from existing team_members if empty
  const fbBuyerCount = db.prepare('SELECT COUNT(*) as cnt FROM fb_media_buyers').get();
  if (fbBuyerCount.cnt === 0) {
    const members = db.prepare('SELECT name FROM team_members').all();
    const insertBuyer = db.prepare('INSERT OR IGNORE INTO fb_media_buyers (name) VALUES (?)');
    members.forEach(m => insertBuyer.run(m.name));
    console.log('Seeded fb_media_buyers');
  }

  // Seed fb_ad_accounts if empty
  const fbAcctCount = db.prepare('SELECT COUNT(*) as cnt FROM fb_ad_accounts').get();
  if (fbAcctCount.cnt === 0) {
    const insertAcct = db.prepare('INSERT INTO fb_ad_accounts (name) VALUES (?)');
    ['FB Account Alpha', 'FB Account Beta'].forEach(n => insertAcct.run(n));
    console.log('Seeded fb_ad_accounts');
  }

  // ── Facebook Audit Sessions ──────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_audit_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      media_buyer TEXT,
      ad_account TEXT NOT NULL,
      answers TEXT NOT NULL,
      issue_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // ── Facebook Change Log ──────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_change_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      change_level TEXT NOT NULL,
      media_buyer TEXT,
      ad_account TEXT,
      campaign_name TEXT,
      ad_set_name TEXT,
      ad_name TEXT,
      changes_made_to TEXT,
      what_changed TEXT,
      why_changed TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  // ── Meta action items (client requests → done → logged as a change) ─────
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_action_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_account TEXT,
      title TEXT NOT NULL,
      details TEXT,
      requested_by TEXT,
      requested_date TEXT,
      due_date TEXT,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'todo',
      assignee TEXT,
      change_log_id INTEGER,
      created_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      completed_by TEXT
    );
  `);

  // ── Meta campaign / ad set / ad names, saved per account for quick picking ──
  // kind: 'campaign' | 'ad_set' | 'ad'. parent = the campaign (for an ad set) or ad set (for an ad) it was last used under.
  // hidden = removed from the pick list by a user; using the name again brings it back.
  db.exec(`
    CREATE TABLE IF NOT EXISTS fb_saved_names (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_account TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      parent TEXT,
      hidden INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(ad_account, kind, name)
    );
  `);
  // Seed from names already in the change log (no-op for names already saved, so hidden ones stay hidden).
  [['campaign', 'campaign_name', 'NULL'], ['ad_set', 'ad_set_name', 'campaign_name'], ['ad', 'ad_name', 'ad_set_name']].forEach(([kind, col, parent]) => {
    db.exec(`
      INSERT OR IGNORE INTO fb_saved_names (ad_account, kind, name, parent, last_used_at)
      SELECT ad_account, '${kind}', ${col}, MAX(${parent}), MAX(date) FROM fb_change_log
      WHERE ad_account IS NOT NULL AND ad_account != '' AND ${col} IS NOT NULL AND TRIM(${col}) != ''
      GROUP BY ad_account, ${col}
    `);
  });

  // On a brand-new database the column migrations above run before these tables exist — repeat the Meta ones here.
  [
    'ALTER TABLE fb_ad_accounts ADD COLUMN website TEXT',
    'ALTER TABLE fb_ad_accounts ADD COLUMN notes TEXT',
    'ALTER TABLE fb_ad_accounts ADD COLUMN deleted_at TEXT DEFAULT NULL',
    'ALTER TABLE fb_ad_accounts ADD COLUMN folder_id INTEGER REFERENCES fb_folders(id) ON DELETE SET NULL',
    'ALTER TABLE fb_change_log ADD COLUMN logged_by TEXT',
  ].forEach(sql => { try { db.exec(sql); } catch (e) { /* already exists */ } });

  // One-time data imports (each runs once, recorded in app_data_imports).
  require('./imports/cloverleads-2026-12').runCloverleadsImport(db);

  // ── Google Ads module: client folders, change log, action items, saved names ──
  // Client accounts and people are the Google audit's own `accounts` and `team_members` tables.
  // Like Meta, history rows reference accounts by name (renames are carried across in routes/google.js).
  db.exec(`
    CREATE TABLE IF NOT EXISTS gads_folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT,
      notes TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS gads_change_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      change_level TEXT NOT NULL DEFAULT '',
      campaign_type TEXT,
      media_buyer TEXT,
      ad_account TEXT,
      campaign_name TEXT,
      ad_group_name TEXT,
      ad_name TEXT,
      changes_made_to TEXT,
      what_changed TEXT,
      before_value TEXT,
      after_value TEXT,
      why_changed TEXT,
      logged_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_gads_change_log_account ON gads_change_log(ad_account, date);
    CREATE TABLE IF NOT EXISTS gads_action_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_account TEXT,
      title TEXT NOT NULL,
      details TEXT,
      requested_by TEXT,
      requested_date TEXT,
      due_date TEXT,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'todo',
      assignee TEXT,
      change_log_id INTEGER,
      created_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      completed_by TEXT
    );
    CREATE TABLE IF NOT EXISTS gads_saved_names (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_account TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      parent TEXT,
      campaign_type TEXT,
      hidden INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(ad_account, kind, name)
    );
  `);
  try { db.exec('ALTER TABLE accounts ADD COLUMN folder_id INTEGER REFERENCES gads_folders(id) ON DELETE SET NULL'); } catch (e) { /* already exists */ }

  // ── Sheet columns (Meta / Google change log + action items) ──────────────
  // Layout per module + sheet; custom column values live in each row's custom_fields JSON.
  db.exec(`
    CREATE TABLE IF NOT EXISTS sheet_columns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module TEXT NOT NULL,
      sheet TEXT NOT NULL,
      key TEXT NOT NULL,
      label TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      options TEXT,
      width INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0,
      hidden_form INTEGER NOT NULL DEFAULT 0,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(module, sheet, key)
    );
  `);
  ['fb_change_log', 'fb_action_items', 'gads_change_log', 'gads_action_items'].forEach(t => {
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN custom_fields TEXT`); } catch (e) { /* already exists */ }
  });
  // Action items: the editable date an item was added (defaults to today; old rows take their created_at date).
  ['fb_action_items', 'gads_action_items'].forEach(t => {
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN added_date TEXT`); } catch (e) { /* already exists */ }
    db.exec(`UPDATE ${t} SET added_date = substr(created_at, 1, 10) WHERE added_date IS NULL AND created_at IS NOT NULL`);
  });
  // Action items: why the client wants it. Shared with the change the item logs when it's done (see facebook.js / google.js).
  ['fb_action_items', 'gads_action_items'].forEach(t => {
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN why TEXT`); } catch (e) { /* already exists */ }
  });
  // Why is required on changes and action items, so its columns can't stay hidden.
  db.exec("UPDATE sheet_columns SET hidden = 0, hidden_form = 0 WHERE is_builtin = 1 AND ((sheet = 'changes' AND key = 'why_changed') OR (sheet = 'actions' AND key = 'why'))");
  // Items done before the Why existed take it from the change they logged.
  db.exec("UPDATE fb_action_items SET why = (SELECT why_changed FROM fb_change_log c WHERE c.id = fb_action_items.change_log_id) WHERE why IS NULL AND change_log_id IS NOT NULL");
  db.exec("UPDATE gads_action_items SET why = (SELECT why_changed FROM gads_change_log c WHERE c.id = gads_action_items.change_log_id) WHERE why IS NULL AND change_log_id IS NOT NULL");
  // The read-only "Added" column (created_at) became the editable added_date.
  db.exec("UPDATE OR IGNORE sheet_columns SET key = 'added_date' WHERE sheet = 'actions' AND key = 'created_at'");
  db.exec("DELETE FROM sheet_columns WHERE sheet = 'actions' AND key = 'created_at'");

  // ── App Users (JWT auth) ─────────────────────────────────────────────────
  db.prepare(`CREATE TABLE IF NOT EXISTS app_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    designation TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    avatar_url TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`).run();

  // Seed super-admin
  const bcryptjs = require('bcryptjs');
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM app_users').get();
  if (userCount.cnt === 0) {
    const hash = bcryptjs.hashSync('admin123', 10);
    db.prepare('INSERT INTO app_users (name, username, password_hash, designation, role) VALUES (?, ?, ?, ?, ?)').run('Admin', 'admin', hash, 'Super Admin', 'admin');
    console.log('Seeded super-admin: admin / admin123');
  }

  // ── MCP connector tokens (Claude app → /mcp/:token) ──────────────────────
  // Only a SHA-256 hash of each token is stored; the raw token is shown once.
  db.prepare(`CREATE TABLE IF NOT EXISTS mcp_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES app_users(id),
    token_hash TEXT NOT NULL UNIQUE,
    label TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME,
    revoked_at DATETIME
  )`).run();

  // ── Daily conversion tracking check ──────────────────────────────────────
  // A tracking client links an optional Google Ads account (accounts) and an optional Meta ad
  // account (fb_ad_accounts). Every workday the tracking specialist runs the active steps for each
  // active client; every step needs at least one screenshot. A broken step opens an issue that stays
  // open until the step is checked Working again (or fixed with a screenshot from the Issues page).
  db.exec(`
    CREATE TABLE IF NOT EXISTS trk_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gads_account_id INTEGER,
      meta_account_id INTEGER,
      website TEXT,
      test_notes TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS trk_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'site',
      help TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS trk_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      step_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      opened_date TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      opened_by TEXT,
      note TEXT,
      informed_at TEXT,
      informed_by TEXT,
      fixed_at TEXT,
      fixed_by TEXT,
      fix_note TEXT
    );
    CREATE TABLE IF NOT EXISTS trk_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      client_id INTEGER NOT NULL,
      step_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      note TEXT,
      checked_by TEXT,
      checked_by_id INTEGER,
      checked_at TEXT NOT NULL,
      issue_id INTEGER,
      UNIQUE (date, client_id, step_id)
    );
    CREATE TABLE IF NOT EXISTS trk_shots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      check_id INTEGER,
      issue_id INTEGER,
      kind TEXT NOT NULL DEFAULT 'check',
      status TEXT,
      file TEXT,
      width INTEGER,
      height INTEGER,
      bytes INTEGER,
      uploaded_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS trk_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS app_migrations (
      name TEXT PRIMARY KEY,
      ran_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  [
    'CREATE INDEX IF NOT EXISTS idx_trk_checks_date ON trk_checks (date)',
    'CREATE INDEX IF NOT EXISTS idx_trk_shots_check ON trk_shots (check_id)',
    'CREATE INDEX IF NOT EXISTS idx_trk_shots_issue ON trk_shots (issue_id)',
    'CREATE INDEX IF NOT EXISTS idx_trk_issues_status ON trk_issues (status)',
  ].forEach(sql => { try { db.exec(sql); } catch (e) { /* ignore */ } });

  if (db.prepare('SELECT COUNT(*) AS n FROM trk_steps').get().n === 0) {
    const ins = db.prepare('INSERT INTO trk_steps (label, platform, help, sort_order) VALUES (?, ?, ?, ?)');
    [
      ['Submit a test lead', 'site', "Fill the client's form or booking on the live site and reach the thank-you page. Screenshot the thank-you page."],
      ['Google Ads conversion recorded', 'google', "Tag Assistant shows the conversion tag fired for your test, and the conversion action shows 'Recording conversions'."],
      ['Meta event received', 'meta', 'Events Manager → Test events (or Overview) shows the Lead event for your test, from both the Pixel and the Conversions API.'],
      ['Google Ads numbers match the CRM', 'google', "Yesterday's Google Ads conversions roughly match the Google leads in the CRM. Screenshot both."],
      ['Meta numbers match the CRM', 'meta', "Yesterday's Meta leads/results roughly match the Meta leads in the CRM. Screenshot both."],
    ].forEach(([label, platform, help], i) => ins.run(label, platform, help, i + 1));
  }
  const trkDefault = db.prepare('INSERT OR IGNORE INTO trk_settings (key, value) VALUES (?, ?)');
  trkDefault.run('due_time', '13:00');
  trkDefault.run('workdays', '1,2,3,4,5');
  trkDefault.run('retention_days', '90');
  const firstAdmin = db.prepare("SELECT name FROM app_users WHERE role = 'admin' AND active = 1 ORDER BY id LIMIT 1").get();
  trkDefault.run('inform_name', firstAdmin ? firstAdmin.name : 'your manager');

  // One-time purge (approved Dec 2026): the old tracking audit module and the Learning / LMS
  // module were removed. Rows are deleted once; the empty tables are left in place.
  if (!db.prepare("SELECT 1 FROM app_migrations WHERE name = 'purge_old_tracking_and_learning'").get()) {
    const purge = [
      'lms_comments', 'lms_stage_history', 'lms_assessments', 'lms_questions', 'lms_notes', 'lms_topics',
      'lms_templates', 'lms_users', 'lms_stages',
      'learning_threads', 'learning_entries', 'learning_users', 'learning_roles', 'learning_settings',
      'tracking_clients',
    ];
    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      purge.forEach(t => { try { db.exec(`DELETE FROM ${t}`); } catch (e) { /* table never existed */ } });
      db.prepare("INSERT INTO app_migrations (name) VALUES ('purge_old_tracking_and_learning')").run();
    })();
    db.pragma('foreign_keys = ON');
    console.log('Purged old tracking audit + learning data');
  }

  // Phone number match: a step kind where the specialist enters the call tracking number from the landing
  // page, the Google Ads call asset and GHL, with a screenshot of each (trk_shots.slot), and they must match.
  try { db.exec(`ALTER TABLE trk_steps ADD COLUMN kind TEXT NOT NULL DEFAULT 'standard'`); } catch (e) { /* exists */ }
  try { db.exec('ALTER TABLE trk_checks ADD COLUMN numbers TEXT'); } catch (e) { /* exists */ }
  try { db.exec('ALTER TABLE trk_shots ADD COLUMN slot TEXT'); } catch (e) { /* exists */ }
  if (!db.prepare("SELECT 1 FROM app_migrations WHERE name = 'trk_phone_match_step'").get()) {
    db.transaction(() => {
      if (!db.prepare("SELECT 1 FROM trk_steps WHERE kind = 'phone_match'").get()) {
        const max = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM trk_steps').get().m;
        db.prepare("INSERT INTO trk_steps (label, platform, help, sort_order, kind) VALUES (?, 'google', ?, ?, 'phone_match')").run(
          'Call tracking numbers match',
          'The phone number on the landing page, the Google Ads call asset and the GHL tracking number must be the same. Enter each number and add a screenshot of where you found it.',
          max + 1);
      }
      db.prepare("INSERT INTO app_migrations (name) VALUES ('trk_phone_match_step')").run();
    })();
  }
}

module.exports = { db, initializeDatabase };
