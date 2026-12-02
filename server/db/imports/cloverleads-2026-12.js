// One-time import of the "Cloverleads - Change Log Tracker" Google Sheet (Nov 23 – Dec 1, 2026).
// Runs once at startup (recorded in app_data_imports), so rows deleted later in the app don't come back.
// Clients go in the "Cloverleads" folder: missing ones are created there, existing unfiled ones are filed there,
// accounts already in another folder are left where they are. A change or action item that already exists
// (same client + date + text / same client + title) is skipped.

const IMPORT_NAME = 'cloverleads-sheet-2026-12';
const SOURCE = 'Cloverleads sheet import';

const CLIENTS = ['Golden Frame', 'Oak & Palm', 'The Fixies', 'Elite Collection', 'Majesta', 'Mortgage Mate', 'The Bellage', 'Parm Decor', 'Mattia Michelon'];

// [client, date, what changed, why]
const CHANGES = [
  ['Golden Frame', '2026-11-24', 'Form Updated, reduced qualifying questions from 4 to 2', 'Improve lead numbers'],
  ['Oak & Palm', '2026-11-24', 'lead campaign live'],
  ['The Fixies', '2026-11-25', 'awareness campaign live'],
  ['Elite Collection', '2026-11-25', "new ad set created using 1 previous ad set's winning static and 6 new statics, previous one paused", 'improve lead numbers'],
  ['Majesta', '2026-11-24', 'combined the two ad sets with winning creating from both of them, also making sure, we are targeting all the premium communicites and english speaking language'],
  ['Mortgage Mate', '2026-11-25', 'share creatives with zameer, he will let us know after client approves'],
  ['The Bellage', '2026-11-23', 'updated the UTMs in GHL to analyze the ad driving most of the foreign number'],
  ['Elite Collection', '2026-11-26', 'notifed zameer as new ad set (IS - Broad+ 30+ - Dubai - New Statics - 25/11/2026) isnt performing well'],
  ['Golden Frame', '2026-11-26', 'texted robin about switing the target to premium villa communities because got only one lead after optimizing the form. 2 questions from 4 questions'],
  ['Majesta', '2026-11-26', 'preparing new creatives like palm decor as previous are not performing well'],
  ['The Bellage', '2026-11-25', 'paused ads and ad sets those are driving foreign phone numbers'],
  ['Elite Collection', '2026-11-27', 'zameer replied that he will share new angles for creatives.'],
  ['Golden Frame', '2026-11-27', 'launched the value report lead magnet campaign, it’s paused right now.'],
  ['Majesta', '2026-11-26', 'launched new campaign with new ads with the ads creatives, copy and free site visit offer similar to Parm decor.'],
  ['Mortgage Mate', '2026-11-27', 'revised the creative'],
  ['Elite Collection', '2026-11-27', 'zameer hasnt share yet'],
  ['The Fixies', '2026-11-30', 'ad copy, statics, lead form, mapping, in russian and shared with zameer'],
  ['Elite Collection', '2026-11-30', '“New Year, New Income” offer from the client. waiting on this.\n\nfrom 27th to 28th nov CPL is 52. working well so far'],
  ['Golden Frame', '2026-11-30', 'pdf is attached to thank you page if instant for.'],
  ['Golden Frame', '2026-11-30', 'whatsapp pending, it will take 24 hours'],
  ['Oak & Palm', '2026-11-30', 'Domain Connected'],
  ['Oak & Palm', '2026-11-30', '3 new videos added to the campaign'],
  ['The Fixies', '2026-12-01', 'campaign setup done and live'],
  ['Golden Frame', '2026-12-01', 'added pdf into instant form thank you page'],
  ['Golden Frame', '2026-12-01', "updated ad copies updated, mentioned 'free villa value report' in the begining. we changed it because offer wasnt clear and there was no lead flow."],
  ['Oak & Palm', '2026-12-01', 'ads: paused: Ad 4, Ad 5, Ad 6, Ad 7. these ads have spent without any lead.'],
  ['Mortgage Mate', '2026-11-30', 'campaign live ( IS - Leads - Home Loan & Refinance - 11/28/2026)'],
];

// [client, requested date, action item text] — first line becomes the title, the rest goes to details.
// Repeats in the sheet are merged (Oak & Palm A2P, Golden Frame WhatsApp template).
const ACTIONS = [
  ['The Fixies', '2026-11-25', 'awarness campaign need to be live by 24th nov'],
  ['Parm Decor', '2026-11-25', 'Analyze their campaigns, ads and everything to understand why they are getting so many appointments'],
  ['Elite Collection', '2026-11-27', 'will have to prepare creatives on new angles once zameer share'],
  ['Golden Frame', '2026-11-27', 'Need to work on the value report form need to mapped  in ghl and GHL automation now so that when anyone submitted the form they will receive value report pdf in whatsapp, then will make it live shortly'],
  ['Oak & Palm', '2026-11-27', 'a2p verification. also required business mail for it.\nneed to connect the domain. in the meantime nahi will prepare other things'],
  ['The Fixies', '2026-11-30', 'need to prepare ad assets for lead campaign'],
  ['Elite Collection', '2026-11-27', 'live new ad set pasue previosu ad set. winning ad  on new ad set. paused previous ad set and live new ad set'],
  ['Mortgage Mate', '2026-11-27', 'new 2 ad sets for home loan and refinance, prepare form, copy. pasue previous ad set, live new ad sets'],
  ['Golden Frame', '2026-11-30', 'new PDF has been shared with nahi, need to attach new pdf'],
  ['Golden Frame', '2026-11-30', 'new template is pending, campaign will be live once its done. budget : lead magnet 50, lead gen 60'],
  ['The Fixies', '2026-12-01', 'campaign setup, ad assets are approved. need to map form. GHL integration'],
  ['Oak & Palm', '2026-12-01', 'still waiting on business email approval, after that a2p varification will be done'],
  ['Mattia Michelon', '2026-12-01', 'create funnel.\nopting page, booking page, thank you page'],
];

function runCloverleadsImport(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS app_data_imports (name TEXT PRIMARY KEY, ran_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  if (db.prepare('SELECT 1 FROM app_data_imports WHERE name = ?').get(IMPORT_NAME)) return;

  const run = db.transaction(() => {
    let folder = db.prepare("SELECT id FROM fb_folders WHERE LOWER(name) = 'cloverleads'").get();
    const folderId = folder ? folder.id : db.prepare(
      'INSERT INTO fb_folders (name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM fb_folders))'
    ).run('Cloverleads').lastInsertRowid;

    // Sheet name → the account's name in the app (an existing account keeps its own spelling).
    const nameOf = {};
    CLIENTS.forEach(client => {
      const acct = db.prepare('SELECT id, name, folder_id FROM fb_ad_accounts WHERE LOWER(name) = LOWER(?)').get(client);
      if (acct) {
        if (!acct.folder_id) db.prepare('UPDATE fb_ad_accounts SET folder_id = ? WHERE id = ?').run(folderId, acct.id);
        nameOf[client] = acct.name;
      } else {
        db.prepare('INSERT INTO fb_ad_accounts (name, folder_id) VALUES (?, ?)').run(client, folderId);
        nameOf[client] = client;
      }
    });

    let changes = 0, actions = 0;
    const changeExists = db.prepare('SELECT 1 FROM fb_change_log WHERE ad_account = ? AND date = ? AND what_changed = ?');
    const addChange = db.prepare(`INSERT INTO fb_change_log (date, change_level, ad_account, what_changed, why_changed, logged_by) VALUES (?, '', ?, ?, ?, ?)`);
    CHANGES.forEach(([client, date, what, why]) => {
      const account = nameOf[client];
      if (changeExists.get(account, date, what)) return;
      addChange.run(date, account, what, why || null, SOURCE);
      changes++;
    });

    const actionExists = db.prepare('SELECT 1 FROM fb_action_items WHERE ad_account = ? AND title = ?');
    const addAction = db.prepare(`INSERT INTO fb_action_items (ad_account, title, details, requested_date, priority, status, created_by) VALUES (?, ?, ?, ?, 'normal', 'todo', ?)`);
    ACTIONS.forEach(([client, date, text]) => {
      const account = nameOf[client];
      const [first, ...rest] = text.split('\n');
      const title = first.trim().replace(/\s+/g, ' ');
      if (actionExists.get(account, title)) return;
      addAction.run(account, title, rest.join('\n').trim() || null, date, SOURCE);
      actions++;
    });

    db.prepare('INSERT INTO app_data_imports (name) VALUES (?)').run(IMPORT_NAME);
    return { changes, actions };
  });

  try {
    const { changes, actions } = run();
    console.log(`Cloverleads import: ${changes} changes, ${actions} action items`);
  } catch (err) {
    console.error('Cloverleads import failed (will retry next start):', err.message);
  }
}

module.exports = { runCloverleadsImport };
