import { useEffect, useMemo, useRef, useState } from 'react'
import Select from 'react-select'
import toast from 'react-hot-toast'
import AccountSelect from '../shared/AccountSelect'
import { fbApi, apiError } from '../shared/fbApi'
import { C, CHANGE_TYPES, LEVELS, btn, inputStyle, labelStyle, levelMeta, selectStyles } from '../shared/fbUi'
import { todayLocal } from '../../../utils/dates'

const NAME_FIELDS = [
  { key: 'campaign_name', label: 'Campaign', placeholder: 'Campaign name', list: 'campaigns' },
  { key: 'ad_set_name', label: 'Ad set', placeholder: 'Ad set name', list: 'ad_sets' },
  { key: 'ad_name', label: 'Ad', placeholder: 'Ad name', list: 'ads' },
]

const WHAT_HINTS = {
  'Budget': 'e.g. Daily budget $50 → $80',
  'Ads / Creatives': 'e.g. Paused 2 static ads, launched 3 new UGC videos',
  'Audience / Targeting': 'e.g. Widened age 25–45 → 25–60, added 10 mi radius',
  'Bidding / Optimization': 'e.g. Switched to cost cap at $25',
  'Placements': 'e.g. Removed Audience Network',
  'Schedule': 'e.g. Ads only run 8am–8pm',
}

const blank = (seed = {}) => {
  const base = {
    date: todayLocal(),
    ad_account: null,
    change_level: 'Campaign Level',
    media_buyer: null,
    campaign_name: '',
    ad_set_name: '',
    ad_name: '',
    changes_made_to: null,
    what_changed: '',
    why_changed: '',
  }
  Object.keys(base).forEach(k => { if (seed[k] !== undefined && seed[k] !== null) base[k] = seed[k] })
  return base
}

const fromEntry = (e) => blank({
  date: e.date,
  ad_account: e.ad_account,
  change_level: e.change_level,
  media_buyer: e.media_buyer,
  campaign_name: e.campaign_name || '',
  ad_set_name: e.ad_set_name || '',
  ad_name: e.ad_name || '',
  changes_made_to: e.changes_made_to,
  what_changed: e.what_changed || '',
  why_changed: e.why_changed || '',
})

// Slide-in form for logging or editing a change.
// mode: 'new' | 'edit' | 'duplicate'
export default function ChangeDrawer({ mode, entry, seed, directory, buyers, defaultFolderId, onClose, onSaved }) {
  const { accounts, folders, addAccount, addFolder } = directory
  const isEdit = mode === 'edit'
  const [form, setForm] = useState(() => entry ? fromEntry(entry) : blank(seed))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [suggestions, setSuggestions] = useState({ campaigns: [], ad_sets: [], ads: [] })
  const initial = useRef(JSON.stringify(form))
  const whatRef = useRef(null)

  const dirty = JSON.stringify(form) !== initial.current
  const level = levelMeta(form.change_level)

  useEffect(() => {
    if (!form.ad_account) { setSuggestions({ campaigns: [], ad_sets: [], ads: [] }); return }
    let live = true
    fbApi.changeSuggestions(form.ad_account).then(s => { if (live) setSuggestions(s) }).catch(() => {})
    return () => { live = false }
  }, [form.ad_account])

  const set = (key, val) => {
    setForm(p => ({ ...p, [key]: val }))
    setErrors(p => { const n = { ...p }; delete n[key]; return n })
  }

  function requestClose() {
    if (dirty && form.what_changed.trim() && !window.confirm('Discard this unsaved change?')) return
    onClose()
  }

  // Name fields: those the level needs, plus any that already hold a value
  const visibleNameFields = NAME_FIELDS.filter(f => level.fields.includes(f.key) || form[f.key])

  async function save(again = false) {
    const errs = {}
    if (!form.ad_account) errs.ad_account = 'Choose the ad account'
    if (!form.date) errs.date = 'Required'
    if (!form.what_changed.trim()) errs.what_changed = 'Describe what you changed'
    if (Object.keys(errs).length) { setErrors(errs); return }

    const payload = { ...form }
    NAME_FIELDS.forEach(f => { if (!visibleNameFields.includes(f)) payload[f.key] = null })
    setSaving(true)
    try {
      const saved = isEdit ? await fbApi.updateChange(entry.id, payload) : await fbApi.createChange(payload)
      toast.success(isEdit ? 'Change updated' : 'Change logged')
      onSaved(saved, { isEdit })
      if (again) {
        // Keep the context, clear the specifics
        const next = blank({ date: form.date, ad_account: form.ad_account, media_buyer: form.media_buyer, change_level: form.change_level, campaign_name: form.campaign_name, ad_set_name: form.ad_set_name })
        setForm(next)
        initial.current = JSON.stringify(next)
        setTimeout(() => whatRef.current?.focus(), 0)
      } else {
        onClose()
      }
    } catch (err) {
      toast.error(apiError(err, 'Could not save'))
    } finally { setSaving(false) }
  }

  const saveRef = useRef(save)
  saveRef.current = save
  const closeRef = useRef(requestClose)
  closeRef.current = requestClose
  useEffect(() => {
    const onKey = e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); saveRef.current(e.shiftKey && !isEdit) }
      else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) { e.preventDefault(); closeRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isEdit])

  const buyerOptions = useMemo(() => buyers.map(b => ({ value: b.name, label: b.name })), [buyers])
  const title = isEdit ? 'Edit change' : mode === 'duplicate' ? 'Log a similar change' : 'Log a change'

  return (
    <>
      <div onClick={requestClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(520px, 100vw)', background: C.card, borderLeft: `1px solid ${C.borderStrong}`, zIndex: 1001, display: 'flex', flexDirection: 'column', boxShadow: '-16px 0 48px rgba(0,0,0,0.45)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h2 style={{ margin: 0, color: C.text, fontSize: 17, fontWeight: 700 }}>{title}</h2>
            {isEdit && entry.logged_by && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 12 }}>Logged by {entry.logged_by}</p>}
          </div>
          <button onClick={requestClose} aria-label="Close" style={btn.icon}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Where */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={labelStyle}>Ad account</label>
              <AccountSelect
                autoFocus={!form.ad_account}
                value={form.ad_account}
                onChange={v => set('ad_account', v)}
                accounts={accounts}
                folders={folders}
                defaultFolderId={defaultFolderId}
                onAccountCreated={addAccount}
                onFolderCreated={addFolder}
                error={!!errors.ad_account}
                isClearable={false}
              />
              {errors.ad_account && <p style={errStyle}>{errors.ad_account}</p>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 10 }}>
              <div>
                <label style={labelStyle}>Date</label>
                <input type="date" value={form.date} onChange={e => set('date', e.target.value)} style={inputStyle(!!errors.date)} />
              </div>
              <div>
                <label style={labelStyle}>Made by</label>
                <Select options={buyerOptions} value={form.media_buyer ? { value: form.media_buyer, label: form.media_buyer } : null}
                  onChange={v => set('media_buyer', v?.value || null)} placeholder="Media buyer…" isClearable
                  styles={selectStyles()} menuPortalTarget={document.body} />
              </div>
            </div>
          </section>

          {/* Level */}
          <section>
            <label style={labelStyle}>Level</label>
            <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 9, padding: 3 }}>
              {LEVELS.map(l => {
                const on = form.change_level === l.value
                return (
                  <button key={l.value} role="radio" aria-checked={on} onClick={() => set('change_level', l.value)}
                    style={{ border: 'none', borderRadius: 6, padding: '7px 4px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', background: on ? `${l.color}26` : 'transparent', color: on ? l.color : C.muted, transition: 'background .12s' }}>
                    {l.short}
                  </button>
                )
              })}
            </div>
            {visibleNameFields.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {visibleNameFields.map((f, i) => (
                  <div key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: i * 14 }}>
                    {i > 0 && <span style={{ color: C.faint, fontSize: 13 }}>↳</span>}
                    <span style={{ width: 64, flexShrink: 0, color: C.muted, fontSize: 12 }}>{f.label}</span>
                    <input list={`fb-sugg-${f.list}`} value={form[f.key]} onChange={e => set(f.key, e.target.value)}
                      placeholder={f.placeholder} style={{ ...inputStyle(), padding: '7px 10px' }} />
                    <datalist id={`fb-sugg-${f.list}`}>
                      {suggestions[f.list].map(v => <option key={v} value={v} />)}
                    </datalist>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* What */}
          <section>
            <label style={labelStyle}>What did you change?</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CHANGE_TYPES.map(t => {
                const on = form.changes_made_to === t.value
                return (
                  <button key={t.value} onClick={() => set('changes_made_to', on ? null : t.value)} aria-pressed={on}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '5px 11px', fontSize: 12.5, cursor: 'pointer', border: `1px solid ${on ? C.accent : C.borderStrong}`, background: on ? C.accentSoft : 'transparent', color: on ? C.accentText : C.muted, fontWeight: on ? 600 : 500 }}>
                    <span style={{ opacity: 0.7, fontSize: 11 }}>{t.icon}</span>{t.value}
                  </button>
                )
              })}
            </div>
          </section>

          <section>
            <label style={labelStyle}>Details</label>
            <textarea ref={whatRef} autoFocus={!!form.ad_account} rows={4} value={form.what_changed} onChange={e => set('what_changed', e.target.value)}
              placeholder={WHAT_HINTS[form.changes_made_to] || 'What exactly did you change? Include before → after values.'}
              style={{ ...inputStyle(!!errors.what_changed), resize: 'vertical', lineHeight: 1.5 }} />
            {errors.what_changed && <p style={errStyle}>{errors.what_changed}</p>}
          </section>

          <section>
            <label style={labelStyle}>Why? <span style={{ fontWeight: 400 }}>— the reason or hypothesis</span></label>
            <textarea rows={3} value={form.why_changed} onChange={e => set('why_changed', e.target.value)}
              placeholder="e.g. CPL 30% under target for 7 days — scaling" style={{ ...inputStyle(), resize: 'vertical', lineHeight: 1.5 }} />
          </section>
        </div>

        <footer style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderTop: `1px solid ${C.border}`, background: 'rgba(0,0,0,0.15)' }}>
          <span style={{ color: C.faint, fontSize: 11.5, marginRight: 'auto', whiteSpace: 'nowrap' }} title={isEdit ? 'Ctrl/⌘ + Enter saves' : 'Ctrl/⌘ + Enter saves · add Shift to save & log another'}>⌘↵ to save</span>
          <button onClick={requestClose} style={btn.ghost}>Cancel</button>
          {!isEdit && <button onClick={() => save(true)} disabled={saving} style={btn.ghost}>Save & another</button>}
          <button onClick={() => save(false)} disabled={saving} style={{ ...btn.primary, opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Log change'}
          </button>
        </footer>
      </aside>
    </>
  )
}

const errStyle = { color: '#f87171', fontSize: 12, margin: '5px 0 0' }
