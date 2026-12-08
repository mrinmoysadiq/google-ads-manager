import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import Modal from '../facebook/shared/Modal'
import { trkApi } from './trkApi'
import { C, btn, card, eyebrow, h1Style, inputStyle, labelStyle, selectStyles, apiError, PLATFORMS } from './trkUi'
import { Page, PlatformTag, Loading } from './TrkParts'
import DateInput from '../../components/DateInput'
import { todayStr, addDays } from './trkUi'

const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']]

export default function TrkSettings() {
  const [clients, setClients] = useState(null)
  const [accounts, setAccounts] = useState({ google: [], meta: [] })
  const [steps, setSteps] = useState(null)
  const [settings, setSettings] = useState(null)
  const [editClient, setEditClient] = useState(null) // {} for new
  const [editStep, setEditStep] = useState(null)
  const [params, setParams] = useSearchParams()

  const load = () => Promise.all([trkApi.clients(), trkApi.accounts(), trkApi.steps(), trkApi.settings()])
    .then(([c, a, s, st]) => { setClients(c); setAccounts(a); setSteps(s); setSettings(st) })
    .catch(e => toast.error(apiError(e, "Couldn't load settings")))
  useEffect(() => { load() }, [])

  // /tracking/settings?edit=<clientId> opens that client's form (linked from the daily check).
  useEffect(() => {
    const id = Number(params.get('edit'))
    if (!id || !clients) return
    const c = clients.find(x => x.id === id)
    if (c) setEditClient(c)
    setParams({}, { replace: true })
  }, [params, clients, setParams])

  if (!clients || !steps || !settings) return <Page><Loading /></Page>

  return (
    <Page width={1100}>
      <div style={{ marginBottom: 24 }}>
        <div style={eyebrow}>Tracking</div>
        <h1 style={h1Style}>Settings</h1>
      </div>

      <ClientsSection clients={clients} accounts={accounts} onEdit={setEditClient}
        onUpdated={rows => setClients(list => list.map(x => rows.find(r => r.id === x.id) || x))}
        onAdded={rows => setClients(c => [...c, ...rows].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name)))}
        onToggle={async c => {
          try { const u = await trkApi.updateClient(c.id, { active: !c.active }); setClients(list => list.map(x => (x.id === u.id ? u : x))) }
          catch (e) { toast.error(apiError(e, "Couldn't save")) }
        }} />

      <StepsSection steps={steps} setSteps={setSteps} onEdit={setEditStep} />

      <RulesSection settings={settings} onSaved={setSettings} />

      <CleanupSection clients={clients} />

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
    <section style={{ ...card, marginBottom: 22 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '16px 18px', borderBottom: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>{title}</h2>
          {subtitle && <p style={{ margin: '4px 0 0', color: C.muted, fontSize: 13.5, maxWidth: 640, lineHeight: 1.5 }}>{subtitle}</p>}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  )
}

// ─── clients ─────────────────────────────────────────────────────────────────

function ClientsSection({ clients, accounts, onEdit, onToggle, onAdded, onUpdated }) {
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

  // Existing clients with no Meta / Google account whose name matches an unlinked account.
  const missingLinks = useMemo(() => {
    const usedG = new Set(clients.map(c => c.gads_account_id).filter(Boolean))
    const usedM = new Set(clients.map(c => c.meta_account_id).filter(Boolean))
    const match = (name, list, used) => {
      const n = norm(name)
      const free = list.filter(a => !used.has(a.id))
      return free.find(a => norm(a.name) === n) || (n.length >= 4 ? free.find(a => norm(a.name).includes(n) || (norm(a.name).length >= 4 && n.includes(norm(a.name)))) : null)
    }
    return clients.flatMap(c => {
      const patch = {}
      if (!c.meta_account_id) { const m = match(c.name, accounts.meta, usedM); if (m) { patch.meta_account_id = m.id; usedM.add(m.id) } }
      if (!c.gads_account_id) { const g = match(c.name, accounts.google, usedG); if (g) { patch.gads_account_id = g.id; usedG.add(g.id) } }
      return Object.keys(patch).length ? [{ client: c, patch }] : []
    })
  }, [clients, accounts])
  const [linking, setLinking] = useState(false)
  const linkAll = async () => {
    setLinking(true)
    try {
      const rows = await Promise.all(missingLinks.map(m => trkApi.updateClient(m.client.id, m.patch)))
      onUpdated(rows); toast.success(`Linked ${rows.length} client${rows.length > 1 ? 's' : ''}`)
    } catch (e) { toast.error(apiError(e, "Couldn't link")) }
    finally { setLinking(false) }
  }
  const nameOf = (list, id) => list.find(a => a.id === id)?.name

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
    <Section title={`Clients · ${active}`}
      action={<button onClick={() => onEdit({})} style={btn.primary}>+ Add client</button>}>
      {suggestions.length > 0 && (
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.border}`, background: C.brandFaint }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{suggestions.length} matched on Google Ads and Meta</div>
            <button onClick={addMatched} disabled={adding || !sel.size} style={{ ...btn.primary, padding: '7px 12px', fontSize: 13, opacity: sel.size ? 1 : 0.5 }}>
              {adding ? 'Adding…' : `Add ${sel.size} linked`}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {suggestions.map(s => {
              const on = sel.has(s.key)
              return (
                <label key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, border: `1px solid ${on ? C.brandLine : C.borderStrong}`, color: on ? C.text : C.muted, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={on} onChange={() => { const n = new Set(sel); on ? n.delete(s.key) : n.add(s.key); setPicked(n) }} style={{ accentColor: C.brand }} />
                  {s.name}
                </label>
              )
            })}
          </div>
        </div>
      )}
      {missingLinks.length > 0 && (
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.border}`, background: 'rgba(24,119,242,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ color: C.text, fontSize: 14, fontWeight: 600 }}>{missingLinks.length} client{missingLinks.length > 1 ? 's' : ''} missing an ad account</div>
            <button onClick={linkAll} disabled={linking} style={{ ...btn.primary, padding: '7px 12px', fontSize: 13 }}>{linking ? 'Linking…' : 'Link all'}</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            {missingLinks.map(({ client: c, patch }) => (
              <span key={c.id} style={{ padding: '5px 10px', borderRadius: 999, border: `1px solid ${C.borderStrong}`, color: C.muted, fontSize: 13 }}>
                <span style={{ color: C.text }}>{c.name}</span>
                {patch.meta_account_id ? <> · <span style={{ color: PLATFORMS.meta.color }}>Meta</span> {nameOf(accounts.meta, patch.meta_account_id)}</> : null}
                {patch.gads_account_id ? <> · <span style={{ color: PLATFORMS.google.color }}>Google</span> {nameOf(accounts.google, patch.gads_account_id)}</> : null}
              </span>
            ))}
          </div>
        </div>
      )}
      {clients.length === 0 ? (
        <div style={{ padding: '28px 18px', color: C.muted, fontSize: 14, textAlign: 'center' }}>No clients yet</div>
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
                  <td style={td}>{c.gads_account_name || <button onClick={() => onEdit(c)} style={linkMissing}>+ Link</button>}</td>
                  <td style={td}>{c.meta_account_name || <button onClick={() => onEdit(c)} style={linkMissing}>+ Link</button>}</td>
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

const linkMissing = { background: 'none', border: `1px dashed ${C.borderStrong}`, borderRadius: 7, color: C.muted, fontSize: 12.5, padding: '3px 9px', cursor: 'pointer' }
const th = { textAlign: 'left', padding: '10px 18px', color: C.faint, fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: `1px solid ${C.border}` }
const td = { padding: '11px 18px', borderBottom: `1px solid ${C.border}`, color: '#c9c4bb', fontSize: 14, verticalAlign: 'top' }

function Toggle({ on, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} onClick={onClick}
      style={{ width: 36, height: 20, borderRadius: 10, border: `1px solid ${on ? C.workingLine : C.borderStrong}`, padding: 2, cursor: 'pointer', background: on ? 'rgba(108,196,150,0.30)' : 'rgba(255,255,255,0.05)', display: 'inline-flex', justifyContent: on ? 'flex-end' : 'flex-start', transition: 'background .2s, border-color .2s', boxSizing: 'border-box' }}>
      <span style={{ width: 14, height: 14, borderRadius: '50%', background: on ? '#e9f6ee' : '#8a867f', boxShadow: '0 1px 2px rgba(0,0,0,0.4)' }} />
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
          <input value={f.name} onChange={e => { setNameTouched(true); setF({ ...f, name: e.target.value }) }} style={inputStyle(false)}  />
        </div>
        <div>
          <label style={labelStyle}>Website <span style={{ color: C.faint }}>(optional)</span></label>
          <input value={f.website} onChange={e => setF({ ...f, website: e.target.value })} style={inputStyle(false)} placeholder="example.com" />
        </div>
        <div>
          <label style={labelStyle}>How to test <span style={{ color: C.faint }}>(optional)</span></label>
          <textarea value={f.test_notes} onChange={e => setF({ ...f, test_notes: e.target.value })} rows={3} style={{ ...inputStyle(false), resize: 'vertical' }}
            placeholder="Which form, test name, thank-you page" />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, color: C.text, fontSize: 14, cursor: 'pointer' }}>
          <Toggle on={f.active} onClick={() => setF({ ...f, active: !f.active })} label="Check daily" /> Check daily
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
  const [f, setF] = useState({ label: step.label || '', platform: step.platform || 'site', help: step.help || '', kind: step.kind || 'standard' })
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
        </div>
        <div>
          <label style={labelStyle}>Proof</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {[['standard', 'Screenshot'], ['phone_match', 'Phone numbers match']].map(([v, label]) => (
              <button key={v} type="button" onClick={() => setF({ ...f, kind: v })}
                style={{ flex: 1, padding: '9px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600,
                  border: `1px solid ${f.kind === v ? C.accentText : C.borderStrong}`, background: f.kind === v ? 'rgba(87,94,207,0.15)' : 'transparent', color: f.kind === v ? C.text : C.muted }}>
                {label}
              </button>
            ))}
          </div>
          {f.kind === 'phone_match' && <div style={{ color: C.muted, fontSize: 12.5, marginTop: 6 }}>Landing page, Google Ads call asset and GHL number, each with a screenshot. They must match to mark it Working.</div>}
        </div>
        <div>
          <label style={labelStyle}>How to check it</label>
          <textarea value={f.help} onChange={e => setF({ ...f, help: e.target.value })} rows={3} style={{ ...inputStyle(false), resize: 'vertical' }}
            placeholder="What to check" />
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
                style={{ padding: '7px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: `1px solid ${on ? C.brandLine : C.borderStrong}`, background: on ? C.brandSoft : 'transparent', color: on ? C.text : C.muted }}>{l}</button>
            })}
          </div>
        </div>
        <div>
          <label style={labelStyle}>Due by</label>
          <input type="time" value={f.due_time} onChange={e => setF({ ...f, due_time: e.target.value })} style={{ ...inputStyle(false), colorScheme: 'dark', maxWidth: 160 }} />
        </div>
        <div>
          <label style={labelStyle}>Inform on ClickUp</label>
          <input value={f.inform_name} onChange={e => setF({ ...f, inform_name: e.target.value })} style={inputStyle(false)} />
        </div>
        <div>
          <label style={labelStyle}>Keep screenshots for</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="number" min={7} value={f.retention_days} onChange={e => setF({ ...f, retention_days: Number(e.target.value) })} style={{ ...inputStyle(false), maxWidth: 110 }} />
            <span style={{ color: C.muted, fontSize: 14 }}>days</span>
          </div>
        </div>
      </div>
    </Section>
  )
}

// ─── clean up test submissions ───────────────────────────────────────────────

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const RANGES = [['today', 'Today'], ['week', 'Last 7 days'], ['custom', 'Dates'], ['all', 'Everything']]

function CleanupSection({ clients }) {
  const today = todayStr()
  const [range, setRange] = useState('today')
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [clientId, setClientId] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)

  const body = useMemo(() => {
    const b = { client_id: clientId || undefined }
    if (range === 'all') return { ...b, all: true }
    if (range === 'today') return { ...b, from: today, to: today }
    if (range === 'week') return { ...b, from: addDays(today, -6), to: today }
    return { ...b, from, to }
  }, [range, from, to, clientId, today])

  useEffect(() => {
    if (range === 'custom' && (!from || !to)) { setPreview(null); return }
    let live = true
    trkApi.cleanup({ ...body, dry_run: true }).then(r => live && setPreview(r)).catch(() => live && setPreview(null))
    return () => { live = false }
  }, [body, range, from, to])

  const run = async () => {
    if (!preview?.checks && !preview?.issues_reopened) return
    const who = clientId ? clients.find(c => c.id === clientId)?.name : 'all clients'
    if (!window.confirm(`Delete ${plural(preview.checks, 'check')} and ${plural(preview.screenshots, 'screenshot')} for ${who}? This can't be undone.`)) return
    setBusy(true)
    try {
      const r = await trkApi.cleanup(body)
      toast.success(`Deleted ${plural(r.checks, 'check')}`)
      setPreview(await trkApi.cleanup({ ...body, dry_run: true }))
    } catch (e) { toast.error(apiError(e, "Couldn't delete")) }
    finally { setBusy(false) }
  }

  const clientOpts = [{ value: null, label: 'All clients' }, ...clients.map(c => ({ value: c.id, label: c.name }))]
  const empty = preview && !preview.checks && !preview.issues_reopened
  return (
    <Section title="Clean up submissions">
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', padding: 18 }}>
        <div style={{ display: 'inline-flex', padding: 3, borderRadius: 10, border: `1px solid ${C.borderStrong}`, gap: 2 }}>
          {RANGES.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setRange(k)} aria-pressed={range === k}
              style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: range === k ? 'rgba(255,255,255,0.08)' : 'transparent', color: range === k ? C.text : C.muted }}>{l}</button>
          ))}
        </div>
        {range === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <DateInput value={from} max={to || today} onChange={e => setFrom(e.target.value)} required style={{ ...inputStyle(false), width: 150 }} />
            <span style={{ color: C.faint }}>–</span>
            <DateInput value={to} min={from} max={today} onChange={e => setTo(e.target.value)} required style={{ ...inputStyle(false), width: 150 }} />
          </div>
        )}
        <div style={{ minWidth: 200 }}>
          <Select options={clientOpts} value={clientOpts.find(o => o.value === clientId)} onChange={o => setClientId(o?.value || null)}
            styles={selectStyles()} menuPortalTarget={document.body} isSearchable />
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: empty ? C.faint : C.muted, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
            {!preview ? '' : empty ? 'Nothing to delete' : [plural(preview.checks, 'check'), plural(preview.screenshots, 'screenshot'), preview.issues_deleted ? plural(preview.issues_deleted, 'issue') : null].filter(Boolean).join(' · ')}
          </span>
          <button type="button" onClick={run} disabled={busy || !preview || empty} style={{ ...btn.danger, opacity: busy || !preview || empty ? 0.45 : 1 }}>{busy ? 'Deleting…' : 'Delete'}</button>
        </div>
      </div>
    </Section>
  )
}
