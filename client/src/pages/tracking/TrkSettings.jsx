import { useEffect, useMemo, useState } from 'react'
import Select from 'react-select'
import toast from 'react-hot-toast'
import Modal from '../facebook/shared/Modal'
import { trkApi } from './trkApi'
import { C, btn, inputStyle, labelStyle, selectStyles, apiError, PLATFORMS } from './trkUi'
import { Page, PlatformTag, Loading } from './TrkParts'

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

export default function TrkSettings() {
  const [clients, setClients] = useState(null)
  const [accounts, setAccounts] = useState({ google: [], meta: [] })
  const [steps, setSteps] = useState(null)
  const [settings, setSettings] = useState(null)
  const [editClient, setEditClient] = useState(null) // {} for new
  const [editStep, setEditStep] = useState(null)

  const load = () => Promise.all([trkApi.clients(), trkApi.accounts(), trkApi.steps(), trkApi.settings()])
    .then(([c, a, s, st]) => { setClients(c); setAccounts(a); setSteps(s); setSettings(st) })
    .catch(e => toast.error(apiError(e, "Couldn't load settings")))
  useEffect(() => { load() }, [])

  if (!clients || !steps || !settings) return <Page><Loading /></Page>

  return (
    <Page width={1100}>
      <div style={{ marginBottom: 22 }}>
        <div style={{ color: C.muted, fontSize: 13, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase' }}>Tracking</div>
        <h1 style={{ margin: '4px 0 0', color: C.text, fontSize: 26, fontWeight: 700 }}>Settings</h1>
      </div>

      <ClientsSection clients={clients} accounts={accounts} onEdit={setEditClient}
        onAdded={rows => setClients(c => [...c, ...rows].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name)))}
        onToggle={async c => {
          try { const u = await trkApi.updateClient(c.id, { active: !c.active }); setClients(list => list.map(x => (x.id === u.id ? u : x))) }
          catch (e) { toast.error(apiError(e, "Couldn't save")) }
        }} />

      <StepsSection steps={steps} setSteps={setSteps} onEdit={setEditStep} />

      <RulesSection settings={settings} onSaved={setSettings} />

      {editClient && (
        <ClientModal client={editClient} accounts={accounts} clients={clients} onClose={() => setEditClient(null)}
          onSaved={u => { setClients(list => (list.some(x => x.id === u.id) ? list.map(x => (x.id === u.id ? u : x)) : [...list, u])); setEditClient(null) }}
          onDeleted={id => { setClients(list => list.filter(x => x.id !== id)); setEditClient(null) }} />
      )}
      {editStep && (
        <StepModal step={editStep} onClose={() => setEditStep(null)}
          onSaved={u => { setSteps(list => (list.some(x => x.id === u.id) ? list.map(x => (x.id === u.id ? u : x)) : [...list, u])); setEditStep(null) }}
          onDeleted={id => { setSteps(list => list.filter(x => x.id !== id)); setEditStep(null) }} />
      )}
    </Page>
  )
}

function Section({ title, subtitle, action, children }) {
  return (
    <section style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, marginBottom: 20 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '16px 18px', borderBottom: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 700 }}>{title}</h2>
          {subtitle && <p style={{ margin: '4px 0 0', color: C.muted, fontSize: 13.5, maxWidth: 640, lineHeight: 1.5 }}>{subtitle}</p>}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  )
}

// ─── clients ─────────────────────────────────────────────────────────────────

function ClientsSection({ clients, accounts, onEdit, onToggle, onAdded }) {
  const [picked, setPicked] = useState(null)
  const [adding, setAdding] = useState(false)

  // Accounts with the same name on Google Ads and Meta that aren't linked to a tracking client yet.
  const suggestions = useMemo(() => {
    const usedG = new Set(clients.map(c => c.gads_account_id).filter(Boolean))
    const usedM = new Set(clients.map(c => c.meta_account_id).filter(Boolean))
    const metaByName = new Map(accounts.meta.filter(a => !usedM.has(a.id)).map(a => [norm(a.name), a]))
    return accounts.google.filter(g => !usedG.has(g.id) && metaByName.has(norm(g.name)))
      .map(g => ({ name: g.name, gads_account_id: g.id, meta_account_id: metaByName.get(norm(g.name)).id, key: g.id }))
  }, [clients, accounts])
  const sel = picked || new Set(suggestions.map(s => s.key))

  const addMatched = async () => {
    const rows = suggestions.filter(s => sel.has(s.key)).map(({ key, ...r }) => r)
    if (!rows.length) return
    setAdding(true)
    try { onAdded(await trkApi.createClients(rows)); setPicked(null); toast.success(`Added ${rows.length} client${rows.length > 1 ? 's' : ''}`) }
    catch (e) { toast.error(apiError(e, "Couldn't add")) }
    finally { setAdding(false) }
  }

  const active = clients.filter(c => c.active).length
  return (
    <Section title={`Clients · ${active} checked daily`}
      subtitle="Each tracking client links a Google Ads account, a Meta ad account, or both. Steps for a platform only show up when that account is linked."
      action={<button onClick={() => onEdit({})} style={btn.primary}>+ Add client</button>}>
      {suggestions.length > 0 && (
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.border}`, background: 'rgba(101,219,56,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{suggestions.length} client{suggestions.length > 1 ? 's have' : ' has'} the same name on Google Ads and Meta</div>
            <button onClick={addMatched} disabled={adding || !sel.size} style={{ ...btn.primary, padding: '7px 12px', fontSize: 13, opacity: sel.size ? 1 : 0.5 }}>
              {adding ? 'Adding…' : `Add ${sel.size} linked`}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {suggestions.map(s => {
              const on = sel.has(s.key)
              return (
                <label key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, border: `1px solid ${on ? 'rgba(101,219,56,0.45)' : C.borderStrong}`, color: on ? C.text : C.muted, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={on} onChange={() => { const n = new Set(sel); on ? n.delete(s.key) : n.add(s.key); setPicked(n) }} style={{ accentColor: C.brand }} />
                  {s.name}
                </label>
              )
            })}
          </div>
        </div>
      )}
      {clients.length === 0 ? (
        <div style={{ padding: '28px 18px', color: C.muted, fontSize: 14, textAlign: 'center' }}>No clients yet. Add the clients whose tracking should be checked every day.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
            <thead>
              <tr>{['Client', 'Google Ads', 'Meta', 'How to test', 'Daily', ''].map((h, i) => <th key={i} style={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {clients.map(c => (
                <tr key={c.id} style={{ opacity: c.active ? 1 : 0.5 }}>
                  <td style={{ ...td, color: C.text, fontWeight: 600 }}>{c.name}{c.website && <div style={{ color: C.faint, fontSize: 12, fontWeight: 400 }}>{c.website}</div>}</td>
                  <td style={td}>{c.gads_account_name || <span style={{ color: C.faint }}>—</span>}</td>
                  <td style={td}>{c.meta_account_name || <span style={{ color: C.faint }}>—</span>}</td>
                  <td style={{ ...td, color: C.muted, fontSize: 13, maxWidth: 260 }}>
                    <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{c.test_notes || <span style={{ color: C.faint }}>—</span>}</span>
                  </td>
                  <td style={td}><Toggle on={c.active} onClick={() => onToggle(c)} label={c.active ? 'Checked daily' : 'Off'} /></td>
                  <td style={{ ...td, textAlign: 'right' }}><button onClick={() => onEdit(c)} style={{ ...btn.ghost, padding: '5px 10px', fontSize: 13 }}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

const th = { textAlign: 'left', padding: '10px 18px', color: C.faint, fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: `1px solid ${C.border}` }
const td = { padding: '11px 18px', borderBottom: `1px solid ${C.border}`, color: '#c9c4bb', fontSize: 14, verticalAlign: 'top' }

function Toggle({ on, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} onClick={onClick}
      style={{ width: 38, height: 22, borderRadius: 11, border: 'none', padding: 2, cursor: 'pointer', background: on ? C.brand : 'rgba(255,255,255,0.12)', display: 'inline-flex', justifyContent: on ? 'flex-end' : 'flex-start', transition: 'background .15s' }}>
      <span style={{ width: 18, height: 18, borderRadius: '50%', background: on ? '#0d2a05' : '#9a968f' }} />
    </button>
  )
}

function ClientModal({ client, accounts, clients, onClose, onSaved, onDeleted }) {
  const isNew = !client.id
  const [f, setF] = useState({
    name: client.name || '', gads_account_id: client.gads_account_id || null, meta_account_id: client.meta_account_id || null,
    website: client.website || '', test_notes: client.test_notes || '', active: client.id ? client.active : true,
  })
  const [nameTouched, setNameTouched] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const usedG = new Set(clients.filter(c => c.id !== client.id).map(c => c.gads_account_id))
  const usedM = new Set(clients.filter(c => c.id !== client.id).map(c => c.meta_account_id))
  const gOpts = accounts.google.map(a => ({ value: a.id, label: a.name, used: usedG.has(a.id) }))
  const mOpts = accounts.meta.map(a => ({ value: a.id, label: a.name, used: usedM.has(a.id) }))

  // Picking one account fills the name and the other account when an identical name exists.
  const pick = (field, opt) => {
    const next = { ...f, [field]: opt ? opt.value : null }
    if (opt) {
      if (!nameTouched || !f.name) next.name = opt.label
      const otherField = field === 'gads_account_id' ? 'meta_account_id' : 'gads_account_id'
      const otherList = field === 'gads_account_id' ? mOpts : gOpts
      if (!next[otherField]) { const match = otherList.find(o => !o.used && norm(o.label) === norm(opt.label)); if (match) next[otherField] = match.value }
    }
    setF(next)
  }

  const save = async () => {
    if (!f.name.trim()) return toast.error('Give the client a name')
    if (!f.gads_account_id && !f.meta_account_id) return toast.error('Link a Google Ads or a Meta ad account')
    setSaving(true)
    try { onSaved(isNew ? await trkApi.createClient(f) : await trkApi.updateClient(client.id, f)) }
    catch (e) { toast.error(apiError(e, "Couldn't save")) }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!window.confirm(`Remove ${client.name} from the tracking check?`)) return
    try { await trkApi.deleteClient(client.id); onDeleted(client.id) }
    catch (e) { toast.error(apiError(e, "Couldn't remove")) }
  }
  const optLabel = o => <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{o.label}</span>{o.used && <span style={{ color: C.faint, fontSize: 12 }}>already linked</span>}</span>

  return (
    <Modal title={isNew ? 'Add tracking client' : 'Edit tracking client'} onClose={onClose} width={560}
      footer={<>
        {!isNew && <button onClick={remove} style={{ ...btn.danger, marginRight: 'auto' }}>Remove</button>}
        <button onClick={onClose} style={btn.ghost}>Cancel</button>
        <button onClick={save} disabled={saving} style={btn.primary}>{saving ? 'Saving…' : isNew ? 'Add client' : 'Save'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Google Ads account</label>
          <Select options={gOpts} value={gOpts.find(o => o.value === f.gads_account_id) || null} onChange={o => pick('gads_account_id', o)}
            isClearable placeholder="None" styles={selectStyles()} formatOptionLabel={optLabel} menuPortalTarget={document.body} />
        </div>
        <div>
          <label style={labelStyle}>Meta ad account</label>
          <Select options={mOpts} value={mOpts.find(o => o.value === f.meta_account_id) || null} onChange={o => pick('meta_account_id', o)}
            isClearable placeholder="None" styles={selectStyles()} formatOptionLabel={optLabel} menuPortalTarget={document.body} />
        </div>
        <div>
          <label style={labelStyle}>Client name</label>
          <input value={f.name} onChange={e => { setNameTouched(true); setF({ ...f, name: e.target.value }) }} style={inputStyle(false)} placeholder="Filled from the account you pick" />
        </div>
        <div>
          <label style={labelStyle}>Website <span style={{ color: C.faint }}>(optional)</span></label>
          <input value={f.website} onChange={e => setF({ ...f, website: e.target.value })} style={inputStyle(false)} placeholder="example.com" />
        </div>
        <div>
          <label style={labelStyle}>How to test this client <span style={{ color: C.faint }}>(optional)</span></label>
          <textarea value={f.test_notes} onChange={e => setF({ ...f, test_notes: e.target.value })} rows={3} style={{ ...inputStyle(false), resize: 'vertical' }}
            placeholder="e.g. Use the quote form on /contact, name 'Test Infinix', phone 0000. Thank-you page: /thank-you" />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.text, fontSize: 14, cursor: 'pointer' }}>
          <Toggle on={f.active} onClick={() => setF({ ...f, active: !f.active })} label="Check daily" /> Check this client every day
        </label>
      </div>
    </Modal>
  )
}

// ─── steps ───────────────────────────────────────────────────────────────────

function StepsSection({ steps, setSteps, onEdit }) {
  const move = async (i, dir) => {
    const list = [...steps]
    const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    setSteps(list)
    try { await trkApi.reorderSteps(list.map(s => s.id)) } catch { toast.error("Couldn't save the order") }
  }
  const toggle = async s => {
    try { const u = await trkApi.updateStep(s.id, { active: !s.active }); setSteps(list => list.map(x => (x.id === u.id ? u : x))) }
    catch (e) { toast.error(apiError(e, "Couldn't save")) }
  }
  return (
    <Section title="Daily steps"
      subtitle="Run in this order for every client, every day. Each step needs at least one screenshot. Google / Meta steps only apply when the client has that account linked."
      action={<button onClick={() => onEdit({})} style={btn.ghost}>+ Add step</button>}>
      {steps.map((s, i) => (
        <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 18px', borderBottom: i < steps.length - 1 ? `1px solid ${C.border}` : 'none', opacity: s.active ? 1 : 0.5 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" style={{ ...btn.icon, width: 24, height: 20, opacity: i === 0 ? 0.25 : 1 }}>▲</button>
            <button onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label="Move down" style={{ ...btn.icon, width: 24, height: 20, opacity: i === steps.length - 1 ? 0.25 : 1 }}>▼</button>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ color: C.text, fontSize: 14.5, fontWeight: 600 }}>{s.label}</span>
              <PlatformTag platform={s.platform} small />
            </div>
            {s.help && <div style={{ color: C.muted, fontSize: 13, marginTop: 3, lineHeight: 1.5 }}>{s.help}</div>}
          </div>
          <Toggle on={s.active} onClick={() => toggle(s)} label={s.active ? 'In use' : 'Off'} />
          <button onClick={() => onEdit(s)} style={{ ...btn.ghost, padding: '5px 10px', fontSize: 13 }}>Edit</button>
        </div>
      ))}
    </Section>
  )
}

function StepModal({ step, onClose, onSaved, onDeleted }) {
  const isNew = !step.id
  const [f, setF] = useState({ label: step.label || '', platform: step.platform || 'site', help: step.help || '' })
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!f.label.trim()) return toast.error('Name the step')
    setSaving(true)
    try { onSaved(isNew ? await trkApi.createStep(f) : await trkApi.updateStep(step.id, f)) }
    catch (e) { toast.error(apiError(e, "Couldn't save")) }
    finally { setSaving(false) }
  }
  const remove = async () => {
    if (!window.confirm(`Delete the step "${step.label}"?`)) return
    try { await trkApi.deleteStep(step.id); onDeleted(step.id) }
    catch (e) { toast.error(apiError(e, "Couldn't delete")) }
  }
  return (
    <Modal title={isNew ? 'Add step' : 'Edit step'} onClose={onClose} width={520}
      footer={<>
        {!isNew && <button onClick={remove} style={{ ...btn.danger, marginRight: 'auto' }}>Delete</button>}
        <button onClick={onClose} style={btn.ghost}>Cancel</button>
        <button onClick={save} disabled={saving} style={btn.primary}>{saving ? 'Saving…' : 'Save'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Step</label>
          <input autoFocus value={f.label} onChange={e => setF({ ...f, label: e.target.value })} style={inputStyle(false)} placeholder="e.g. Google Ads conversion recorded" />
        </div>
        <div>
          <label style={labelStyle}>Where it's checked</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {Object.entries(PLATFORMS).map(([v, p]) => (
              <button key={v} type="button" onClick={() => setF({ ...f, platform: v })}
                style={{ flex: 1, padding: '9px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600,
                  border: `1px solid ${f.platform === v ? p.color : C.borderStrong}`, background: f.platform === v ? `${p.color}22` : 'transparent', color: f.platform === v ? C.text : C.muted }}>
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ color: C.faint, fontSize: 12.5, marginTop: 6 }}>Website steps apply to every client; Google Ads / Meta steps only to clients with that account linked.</div>
        </div>
        <div>
          <label style={labelStyle}>How to check it</label>
          <textarea value={f.help} onChange={e => setF({ ...f, help: e.target.value })} rows={3} style={{ ...inputStyle(false), resize: 'vertical' }}
            placeholder="What to open, what to look for, what the screenshot should show" />
        </div>
      </div>
    </Modal>
  )
}

// ─── schedule & rules ────────────────────────────────────────────────────────

function RulesSection({ settings, onSaved }) {
  const [f, setF] = useState(settings)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(f) !== JSON.stringify(settings)
  const save = async () => {
    setSaving(true)
    try { const s = await trkApi.updateSettings(f); onSaved(s); setF(s); toast.success('Saved') }
    catch (e) { toast.error(apiError(e, "Couldn't save")) }
    finally { setSaving(false) }
  }
  const toggleDay = d => setF({ ...f, workdays: f.workdays.includes(d) ? f.workdays.filter(x => x !== d) : [...f.workdays, d] })
  return (
    <Section title="Schedule & rules"
      action={<button onClick={save} disabled={!dirty || saving} style={{ ...btn.primary, opacity: dirty ? 1 : 0.4 }}>{saving ? 'Saving…' : 'Save'}</button>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18, padding: 18 }}>
        <div>
          <label style={labelStyle}>Check days</label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DAYS.map(([d, l]) => {
              const on = f.workdays.includes(d)
              return <button key={d} type="button" onClick={() => toggleDay(d)} aria-pressed={on}
                style={{ padding: '7px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: `1px solid ${on ? 'rgba(101,219,56,0.5)' : C.borderStrong}`, background: on ? 'rgba(101,219,56,0.12)' : 'transparent', color: on ? C.text : C.muted }}>{l}</button>
            })}
          </div>
        </div>
        <div>
          <label style={labelStyle}>Due by</label>
          <input type="time" value={f.due_time} onChange={e => setF({ ...f, due_time: e.target.value })} style={{ ...inputStyle(false), colorScheme: 'dark', maxWidth: 160 }} />
          <div style={{ color: C.faint, fontSize: 12.5, marginTop: 6 }}>After this, unchecked clients show as overdue / missed.</div>
        </div>
        <div>
          <label style={labelStyle}>Who to inform when tracking breaks</label>
          <input value={f.inform_name} onChange={e => setF({ ...f, inform_name: e.target.value })} style={inputStyle(false)} />
          <div style={{ color: C.faint, fontSize: 12.5, marginTop: 6 }}>Shown as “Inform … on ClickUp now”.</div>
        </div>
        <div>
          <label style={labelStyle}>Keep screenshots for</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="number" min={7} value={f.retention_days} onChange={e => setF({ ...f, retention_days: Number(e.target.value) })} style={{ ...inputStyle(false), maxWidth: 110 }} />
            <span style={{ color: C.muted, fontSize: 14 }}>days</span>
          </div>
          <div style={{ color: C.faint, fontSize: 12.5, marginTop: 6 }}>Screenshots attached to an issue are always kept.</div>
        </div>
      </div>
    </Section>
  )
}
