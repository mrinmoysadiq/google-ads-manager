import { useEffect, useMemo, useRef, useState } from 'react'
import Select from 'react-select'
import toast from 'react-hot-toast'
import AccountSelect from '../shared/AccountSelect'
import { fbApi, apiError } from '../shared/fbApi'
import NameCombo, { NAME_KIND, PARENT_OF, nameOptions, parentsFor } from '../shared/NameCombo'
import { C, CHANGE_TYPES, LEVELS, btn, inputStyle, labelStyle, levelMeta, selectStyles } from '../shared/fbUi'
import { todayLocal } from '../../../utils/dates'
import DateInput from '../../../components/DateInput'
import CustomFields from '../shared/CustomFields'
import ColumnsManager from '../shared/ColumnsManager'
import { customOf, formLayout, useSheetColumns } from '../shared/sheetColumns'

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
    custom_fields: {},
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
  custom_fields: customOf(e),
})

// Slide-in form for logging or editing a change.
// mode: 'new' | 'edit' | 'duplicate' | 'complete' (marks `actionItem` done and logs this change)
export default function ChangeDrawer({ mode, entry, seed, actionItem, directory, buyers, defaultFolderId, onClose, onSaved, onDelete }) {
  const { accounts, folders, addAccount, addFolder } = directory
  const isEdit = mode === 'edit'
  const isComplete = mode === 'complete'
  const [form, setForm] = useState(() => entry ? fromEntry(entry) : blank(seed))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [suggestions, setSuggestions] = useState({ campaigns: [], ad_sets: [], ads: [] })
  const initial = useRef(JSON.stringify(form))
  const whatRef = useRef(null)
  const { cols } = useSheetColumns('meta', 'changes')
  const L = formLayout(cols)
  const [managing, setManaging] = useState(false)
  const setCustom = (key, val) => setForm(p => ({ ...p, custom_fields: { ...p.custom_fields, [key]: val } }))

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

  // All three names are always offered — a campaign-level change often still names the ad set it was about.
  const visibleNameFields = NAME_FIELDS.filter(f => L.shows(f.key))

  async function save(again = false) {
    if (isComplete) again = false
    const errs = {}
    if (!form.ad_account) errs.ad_account = 'Choose the ad account'
    if (!form.date) errs.date = 'Required'
    if (!form.what_changed.trim()) errs.what_changed = 'Add the update'
    if (!form.why_changed.trim()) errs.why_changed = 'Add why this was changed'
    if (Object.keys(errs).length) { setErrors(errs); return }

    const payload = { ...form }
    setSaving(true)
    try {
      if (isComplete) {
        const res = await fbApi.completeAction(actionItem.id, payload)
        toast.success('Done · added to the change log')
        onSaved(res, { isComplete: true })
        onClose()
        return
      }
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
  const title = isComplete ? 'Mark as done' : isEdit ? 'Edit change' : mode === 'duplicate' ? 'Log a similar change' : 'Log a change'

  async function doneWithoutLog() {
    if (!form.why_changed.trim()) { setErrors({ why_changed: 'Add the why before closing it' }); return }
    setSaving(true)
    try {
      const res = await fbApi.completeAction(actionItem.id, null, form.why_changed)
      toast.success('Marked done')
      onSaved(res, { isComplete: true })
      onClose()
    } catch (err) { toast.error(apiError(err, 'Could not save')) }
    finally { setSaving(false) }
  }

  return (
    <>
      <div onClick={requestClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.247)', zIndex: 1000 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(560px, 100vw)', background: C.card, borderLeft: `1px solid ${C.borderStrong}`, zIndex: 1001, display: 'flex', flexDirection: 'column', boxShadow: '-16px 0 48px rgba(0,0,0,0.247)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h2 style={{ margin: 0, color: C.text, fontSize: 19, fontWeight: 650 }}>{title}</h2>
            {isEdit && entry.logged_by && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 13.5 }}>Logged by {entry.logged_by}</p>}
            {isEdit && entry.action_item_title && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 13.5 }}>From action item: {entry.action_item_title}</p>}
          </div>
          <button onClick={requestClose} aria-label="Close" style={btn.icon}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          {isComplete && (
            <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(82,158,114,0.08)', border: '1px solid rgba(82,158,114,0.25)' }}>
              <p style={{ margin: 0, color: C.muted, fontSize: 13 }}>Action item</p>
              <p style={{ margin: '3px 0 0', color: C.text, fontSize: 15, fontWeight: 600 }}>{actionItem.title}</p>
              {actionItem.requested_by && <p style={{ margin: '3px 0 0', color: C.muted, fontSize: 13.5 }}>Requested by {actionItem.requested_by}</p>}
            </div>
          )}
          {/* Where */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
            <div style={{ display: 'grid', gridTemplateColumns: L.shows('media_buyer') ? '150px 1fr' : '1fr', gap: 10 }}>
              <div>
                <label style={labelStyle}>{L.label('date', 'Date')}</label>
                <DateInput value={form.date} onChange={e => set('date', e.target.value)} style={inputStyle(!!errors.date)} />
              </div>
              {L.shows('media_buyer') && (
              <div>
                <label style={labelStyle}>{L.label('media_buyer', 'Made by')}</label>
                <Select options={buyerOptions} value={form.media_buyer ? { value: form.media_buyer, label: form.media_buyer } : null}
                  onChange={v => set('media_buyer', v?.value || null)} placeholder="Media buyer…" isClearable
                  styles={selectStyles()} menuPortalTarget={document.body} />
              </div>
              )}
            </div>
          </section>

          {/* Level */}
          {(L.shows('change_level') || visibleNameFields.length > 0) && <section>
            {L.shows('change_level') && <>
            <label style={labelStyle}>{L.label('change_level', 'Level')}</label>
            <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 9, padding: 3 }}>
              {LEVELS.map(l => {
                const on = form.change_level === l.value
                return (
                  <button key={l.value} role="radio" aria-checked={on} onClick={() => set('change_level', on ? '' : l.value)}
                    style={{ border: 'none', borderRadius: 6, padding: '9px 4px', fontSize: 14, fontWeight: 600, cursor: 'pointer', background: on ? `${l.color}26` : 'transparent', color: on ? l.color : C.muted, transition: 'background .12s' }}>
                    {l.short}
                  </button>
                )
              })}
            </div>
            </>}
            {visibleNameFields.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                {visibleNameFields.map((f, i) => (
                  <div key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: i * 14 }}>
                    {i > 0 && <span style={{ color: C.faint, fontSize: 14.5 }}>↳</span>}
                    <span style={{ width: 64, flexShrink: 0, color: C.muted, fontSize: 13.5 }}>{L.label(f.key, f.label)}</span>
                    <NameCombo value={form[f.key]} placeholder={f.placeholder} style={inputStyle()}
                      onChange={v => set(f.key, v)}
                      onPick={v => {
                        set(f.key, v)
                        Object.entries(parentsFor(suggestions.items || [], f.key, v)).forEach(([k, pv]) => { if (!form[k]) set(k, pv) })
                      }}
                      options={nameOptions(suggestions.items || [], NAME_KIND[f.key], PARENT_OF[f.key] && form[PARENT_OF[f.key]])}
                      emptyLabel={form.ad_account ? 'No saved names yet — type one, it’s saved with the change' : 'Pick the client first to see saved names'}
                      onForget={name => {
                        const kind = NAME_KIND[f.key]
                        setSuggestions(p => ({ ...p, items: (p.items || []).filter(i => !(i.kind === kind && i.name === name)) }))
                        fbApi.hideSavedName({ ad_account: form.ad_account, kind, name }).catch(() => {})
                      }} />
                  </div>
                ))}
              </div>
            )}
          </section>}

          {/* What */}
          {L.shows('changes_made_to') && <section>
            <label style={labelStyle}>{L.label('changes_made_to', 'Update')}</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CHANGE_TYPES.map(t => {
                const on = form.changes_made_to === t.value
                return (
                  <button key={t.value} onClick={() => set('changes_made_to', on ? null : t.value)} aria-pressed={on}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '7px 13px', fontSize: 14, cursor: 'pointer', border: `1px solid ${on ? C.accent : C.borderStrong}`, background: on ? C.accentSoft : 'transparent', color: on ? C.accentText : C.muted, fontWeight: on ? 600 : 500 }}>
                    {t.value}
                  </button>
                )
              })}
            </div>
          </section>}

          <section>
            <label style={labelStyle}>{L.label('what_changed', 'Details')}</label>
            <textarea ref={whatRef} autoFocus={!!form.ad_account} rows={4} value={form.what_changed} onChange={e => set('what_changed', e.target.value)}
              placeholder={WHAT_HINTS[form.changes_made_to] || 'What changed?'}
              style={{ ...inputStyle(!!errors.what_changed), resize: 'vertical', lineHeight: 1.5 }} />
            {errors.what_changed && <p style={errStyle}>{errors.what_changed}</p>}
          </section>

          <section>
            <label style={labelStyle}>{L.label('why_changed', 'Why?')} <span style={{ color: '#df5452' }}>*</span></label>
            <textarea rows={3} value={form.why_changed} onChange={e => set('why_changed', e.target.value)}
              placeholder="Why was this changed?" style={{ ...inputStyle(!!errors.why_changed), resize: 'vertical', lineHeight: 1.5 }} />
            {errors.why_changed && <p style={errStyle}>{errors.why_changed}</p>}
          </section>

          <CustomFields fields={L.custom} values={form.custom_fields} onChange={setCustom} />
          <button type="button" onClick={() => setManaging(true)} style={customizeBtn}>
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
            Customize fields
          </button>
        </div>

        <footer style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 24px', borderTop: `1px solid ${C.border}`, background: 'rgba(0,0,0,0.083)' }}>
          {isEdit && onDelete && <button onClick={() => { onClose(); onDelete(entry) }} style={{ ...btn.ghost, color: '#df5452' }}>Delete</button>}
          <span style={{ color: C.faint, fontSize: 13, marginRight: 'auto', whiteSpace: 'nowrap', ...(isComplete ? { visibility: 'hidden' } : {}) }} title={isEdit ? 'Ctrl/⌘ + Enter saves' : 'Ctrl/⌘ + Enter saves · add Shift to save & log another'}>⌘↵ to save</span>
          <button onClick={requestClose} style={btn.ghost}>Cancel</button>
          {!isEdit && !isComplete && <button onClick={() => save(true)} disabled={saving} style={btn.ghost}>Save & another</button>}
          {isComplete && <button onClick={doneWithoutLog} disabled={saving} style={btn.ghost} title="Close the item without adding a change">Done, don’t log</button>}
          <button onClick={() => save(false)} disabled={saving} style={{ ...btn.primary, opacity: saving ? 0.6 : 1, ...(isComplete ? { background: '#529e72' } : {}) }}>
            {saving ? 'Saving…' : isComplete ? 'Mark done & log' : isEdit ? 'Save changes' : 'Log change'}
          </button>
        </footer>
      </aside>
      {managing && <ColumnsManager module="meta" sheet="changes" title="Change log fields" onClose={() => setManaging(false)} />}
    </>
  )
}

const errStyle = { color: '#df5452', fontSize: 13.5, margin: '5px 0 0' }
const customizeBtn = { alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', padding: '2px 0', color: C.faint, fontSize: 13, fontWeight: 500, cursor: 'pointer' }
