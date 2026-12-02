import { useEffect, useMemo, useRef, useState } from 'react'
import Select from 'react-select'
import toast from 'react-hot-toast'
import AccountSelect from '../shared/AccountSelect'
import { gApi, apiError } from '../shared/gApi'
import { C, btn, inputStyle, labelStyle, selectStyles } from '../shared/gUi'
import { todayLocal, fmtDate, fmtDateTime } from '../../../utils/dates'
import { PRIORITIES, STATUSES } from '../../facebook/actions/actionUi'

const blank = (seed = {}) => ({
  ad_account: seed.ad_account || null,
  title: '',
  details: '',
  requested_by: '',
  requested_date: todayLocal(),
  due_date: '',
  priority: 'normal',
  assignee: seed.assignee || null,
  status: 'todo',
})

const fromItem = i => ({
  ad_account: i.ad_account,
  title: i.title || '',
  details: i.details || '',
  requested_by: i.requested_by || '',
  requested_date: i.requested_date || '',
  due_date: i.due_date || '',
  priority: i.priority || 'normal',
  assignee: i.assignee,
  status: i.status,
})

function Segmented({ options, value, onChange }) {
  return (
    <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length}, 1fr)`, gap: 4, background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 9, padding: 3 }}>
      {options.map(o => {
        const on = value === o.value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            style={{ border: 'none', borderRadius: 6, padding: '8px 4px', fontSize: 14, fontWeight: on ? 600 : 500, cursor: 'pointer', background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? (o.color && o.value !== 'normal' && o.value !== 'todo' ? o.color : C.text) : C.muted }}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// Slide-in form for a client request. mode: 'new' | 'edit'
export default function ActionDrawer({ mode, item, seed, directory, buyers, defaultFolderId, onClose, onSaved, onDeleted, onComplete }) {
  const { accounts, folders, addAccount, addFolder } = directory
  const isEdit = mode === 'edit'
  const isDone = isEdit && item.status === 'done'
  const [form, setForm] = useState(() => isEdit ? fromItem(item) : blank(seed))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const initial = useRef(JSON.stringify(form))
  const dirty = JSON.stringify(form) !== initial.current

  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); if (k === 'title') setError('') }

  function requestClose() {
    if (dirty && form.title.trim() && !window.confirm('Discard your changes?')) return
    onClose()
  }

  async function save(again = false, stay = false) {
    if (!form.title.trim()) { setError('Say what the client asked for'); return null }
    setSaving(true)
    try {
      const payload = { ...form }
      if (isDone) delete payload.status
      const saved = isEdit ? await gApi.updateAction(item.id, payload) : await gApi.createAction(payload)
      toast.success(isEdit ? 'Saved' : 'Action item added')
      onSaved(saved, { isEdit })
      if (again) {
        const next = { ...blank({ ad_account: form.ad_account, assignee: form.assignee }), requested_by: form.requested_by }
        setForm(next)
        initial.current = JSON.stringify(next)
      } else if (!stay) onClose()
      return saved
    } catch (err) { toast.error(apiError(err, 'Could not save')); return null }
    finally { setSaving(false) }
  }

  async function markDone() {
    const latest = dirty ? await save(false, true) : item
    if (latest) onComplete(latest)
  }

  async function reopen() {
    setSaving(true)
    try {
      const saved = await gApi.updateAction(item.id, { status: 'todo' })
      toast.success(saved.removed_change_id ? 'Reopened · removed from the change log' : 'Reopened')
      onSaved(saved, { isEdit: true })
      onClose()
    } catch (err) { toast.error(apiError(err, 'Could not reopen')) }
    finally { setSaving(false) }
  }

  async function remove() {
    if (!window.confirm(`Delete “${item.title}”?${item.change_log_id ? ' Its change-log entry is kept.' : ''}`)) return
    try {
      await gApi.deleteAction(item.id)
      toast.success('Action item deleted')
      onDeleted(item)
      onClose()
    } catch (err) { toast.error(apiError(err, 'Could not delete')) }
  }

  const saveRef = useRef(save); saveRef.current = save
  const closeRef = useRef(requestClose); closeRef.current = requestClose
  useEffect(() => {
    const onKey = e => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); saveRef.current(e.shiftKey && !isEdit) }
      else if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isEdit])

  const buyerOptions = useMemo(() => buyers.map(b => ({ value: b.name, label: b.name })), [buyers])

  return (
    <>
      <div onClick={requestClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(560px, 100vw)', background: C.card, borderLeft: `1px solid ${C.borderStrong}`, zIndex: 1001, display: 'flex', flexDirection: 'column', boxShadow: '-16px 0 48px rgba(0,0,0,0.45)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h2 style={{ margin: 0, color: C.text, fontSize: 19, fontWeight: 650 }}>{isEdit ? 'Action item' : 'New action item'}</h2>
            {isEdit && item.created_by && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 13.5 }}>Added by {item.created_by} · {fmtDateTime(item.created_at?.replace(' ', 'T') + 'Z')}</p>}
          </div>
          <button onClick={requestClose} aria-label="Close" style={btn.icon}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {isDone && (
            <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, color: '#4ade80', fontSize: 14.5, fontWeight: 600 }}>Done{item.completed_at ? ` · ${fmtDate(item.completed_at.slice(0, 10))}` : ''}{item.completed_by ? ` by ${item.completed_by}` : ''}</p>
                <p style={{ margin: '3px 0 0', color: C.muted, fontSize: 13.5 }}>{item.change_log_id ? `Logged as a change${item.change_date ? ` on ${fmtDate(item.change_date)}` : ''}` : 'Closed without a change-log entry'}</p>
              </div>
              <button onClick={reopen} disabled={saving} style={btn.ghost}>Reopen</button>
            </div>
          )}

          <div>
            <label style={labelStyle}>Ad account</label>
            <AccountSelect value={form.ad_account} onChange={v => set('ad_account', v)} accounts={accounts} folders={folders}
              defaultFolderId={defaultFolderId} onAccountCreated={addAccount} onFolderCreated={addFolder} autoFocus={!isEdit && !form.ad_account} />
          </div>

          <div>
            <label style={labelStyle}>What does the client want?</label>
            <input value={form.title} onChange={e => set('title', e.target.value)} autoFocus={!isEdit && !!form.ad_account}
              placeholder="e.g. Pause the summer promo campaign" style={inputStyle(!!error)} />
            {error && <p style={{ color: '#f87171', fontSize: 13.5, margin: '5px 0 0' }}>{error}</p>}
          </div>

          <div>
            <label style={labelStyle}>Details <span style={{ color: C.faint }}>(optional)</span></label>
            <textarea rows={4} value={form.details} onChange={e => set('details', e.target.value)}
              placeholder="Paste the client’s message or add specifics" style={{ ...inputStyle(), resize: 'vertical', lineHeight: 1.5 }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 12 }}>
            <div>
              <label style={labelStyle}>Requested by</label>
              <input value={form.requested_by} onChange={e => set('requested_by', e.target.value)} placeholder="Client contact" style={inputStyle()} />
            </div>
            <div>
              <label style={labelStyle}>Requested on</label>
              <input type="date" value={form.requested_date} onChange={e => set('requested_date', e.target.value)} style={inputStyle()} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 12 }}>
            <div>
              <label style={labelStyle}>Assigned to</label>
              <Select options={buyerOptions} value={form.assignee ? { value: form.assignee, label: form.assignee } : null}
                onChange={v => set('assignee', v?.value || null)} placeholder="Team member…" isClearable
                styles={selectStyles()} menuPortalTarget={document.body} />
            </div>
            <div>
              <label style={labelStyle}>Due</label>
              <input type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} style={inputStyle()} />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Priority</label>
            <Segmented options={[...PRIORITIES].reverse()} value={form.priority} onChange={v => set('priority', v)} />
          </div>

          {isEdit && !isDone && (
            <div>
              <label style={labelStyle}>Status</label>
              <Segmented options={STATUSES.filter(s => s.value !== 'done')} value={form.status} onChange={v => set('status', v)} />
            </div>
          )}
        </div>

        <footer style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 24px', borderTop: `1px solid ${C.border}`, background: 'rgba(0,0,0,0.15)', flexWrap: 'wrap' }}>
          {isEdit
            ? <button onClick={remove} style={{ ...btn.ghost, color: '#f87171', marginRight: 'auto' }}>Delete</button>
            : <span style={{ marginRight: 'auto' }} />}
          {!isEdit && <button onClick={() => save(true)} disabled={saving} style={btn.ghost}>Save & add another</button>}
          {isEdit && !isDone && <button onClick={markDone} disabled={saving} style={{ ...btn.ghost, color: '#4ade80' }}>✓ Mark done</button>}
          <button onClick={() => save(false)} disabled={saving || (isEdit && !dirty)} style={{ ...btn.primary, opacity: saving || (isEdit && !dirty) ? 0.55 : 1 }}>
            {saving ? 'Saving…' : isEdit ? 'Save' : 'Add action item'}
          </button>
        </footer>
      </aside>
    </>
  )
}
