import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import AccountSelect from '../shared/AccountSelect'
import { gApi, apiError } from '../shared/gApi'
import Select from 'react-select'
import { C, btn, inputStyle, labelStyle, selectStyles } from '../shared/gUi'
import { todayLocal, fmtDate, fmtDateTime } from '../../../utils/dates'
import { PRIORITIES, STATUSES } from '../../facebook/actions/actionUi'
import DateInput from '../../../components/DateInput'
import CustomFields from '../../facebook/shared/CustomFields'
import ColumnsManager from '../../facebook/shared/ColumnsManager'
import { customOf, formLayout, useSheetColumns } from '../../facebook/shared/sheetColumns'

const blank = (seed = {}) => ({
  ad_account: seed.ad_account || null,
  title: '',
  details: '',
  why: '',
  requested_by: '',
  added_date: todayLocal(),
  requested_date: todayLocal(),
  due_date: '',
  priority: 'normal',
  assignee: seed.assignee || null,
  status: 'todo',
  custom_fields: {},
})

const fromItem = i => ({
  ad_account: i.ad_account,
  title: i.title || '',
  details: i.details || '',
  why: i.why || '',
  requested_by: i.requested_by || '',
  added_date: i.added_date || i.created_at?.slice(0, 10) || '',
  requested_date: i.requested_date || '',
  due_date: i.due_date || '',
  priority: i.priority || 'normal',
  assignee: i.assignee,
  status: i.status,
  custom_fields: customOf(i),
})

function Segmented({ options, value, onChange }) {
  return (
    <div role="radiogroup" style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length}, 1fr)`, gap: 4, background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 9, padding: 3 }}>
      {options.map(o => {
        const on = value === o.value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            style={{ border: 'none', borderRadius: 6, padding: '8px 4px', fontSize: 14, fontWeight: on ? 600 : 500, cursor: 'pointer', background: on ? 'rgba(255,255,255,0.095)' : 'transparent', color: on ? (o.color && o.value !== 'normal' && o.value !== 'todo' ? o.color : C.text) : C.muted }}>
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

  const { cols } = useSheetColumns('google', 'actions')
  const L = formLayout(cols, ['assignee', 'priority', 'requested_by'])
  const [managing, setManaging] = useState(false)
  const setCustom = (key, val) => setForm(p => ({ ...p, custom_fields: { ...p.custom_fields, [key]: val } }))
  const buyerOptions = useMemo(() => (buyers || []).map(b => ({ value: b.name, label: b.name })), [buyers])

  const [whyError, setWhyError] = useState('')
  const set = (k, v) => { setForm(p => ({ ...p, [k]: v })); if (k === 'title') setError(''); if (k === 'why') setWhyError('') }

  function requestClose() {
    if (dirty && form.title.trim() && !window.confirm('Discard your changes?')) return
    onClose()
  }

  async function save(again = false, stay = false) {
    if (!form.title.trim()) { setError('Say what the client asked for'); return null }
    if (!form.why.trim()) { setWhyError('Add why the client wants this'); return null }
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


  return (
    <>
      <div onClick={requestClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.247)', zIndex: 1000 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(560px, 100vw)', background: C.card, borderLeft: `1px solid ${C.borderStrong}`, zIndex: 1001, display: 'flex', flexDirection: 'column', boxShadow: '-16px 0 48px rgba(0,0,0,0.247)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: `1px solid ${C.border}` }}>
          <div>
            <h2 style={{ margin: 0, color: C.text, fontSize: 19, fontWeight: 650 }}>{isEdit ? 'Action item' : 'New action item'}</h2>
            {isEdit && item.created_at && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 13.5 }}>Added {fmtDateTime(item.created_at.replace(' ', 'T') + 'Z')}{item.created_by ? ` by ${item.created_by}` : ''}</p>}
          </div>
          <button onClick={requestClose} aria-label="Close" style={btn.icon}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 22 }}>
          {isDone && (
            <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(82,158,114,0.08)', border: '1px solid rgba(82,158,114,0.25)', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, color: '#529e72', fontSize: 14.5, fontWeight: 600 }}>Done{item.completed_at ? ` · ${fmtDate(item.completed_at.slice(0, 10))}` : ''}{item.completed_by ? ` by ${item.completed_by}` : ''}</p>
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
            <label style={labelStyle}>{L.label('title', 'What does the client want?')}</label>
            <input value={form.title} onChange={e => set('title', e.target.value)} autoFocus={!isEdit && !!form.ad_account}
              placeholder="e.g. Pause the summer promo campaign" style={inputStyle(!!error)} />
            {error && <p style={{ color: '#df5452', fontSize: 13.5, margin: '5px 0 0' }}>{error}</p>}
          </div>

          {L.shows('details') && <div>
            <label style={labelStyle}>{L.label('details', 'Details')} <span style={{ color: C.faint }}>(optional)</span></label>
            <textarea rows={4} value={form.details} onChange={e => set('details', e.target.value)}
              placeholder="Details" style={{ ...inputStyle(), resize: 'vertical', lineHeight: 1.5 }} />
          </div>}

          <div>
            <label style={labelStyle}>{L.label('why', 'Why')} <span style={{ color: '#df5452' }}>*</span></label>
            <textarea rows={2} value={form.why} onChange={e => set('why', e.target.value)}
              placeholder="Why does the client want this?" style={{ ...inputStyle(!!whyError), resize: 'vertical', lineHeight: 1.5 }} />
            {whyError && <p style={{ color: '#df5452', fontSize: 13.5, margin: '5px 0 0' }}>{whyError}</p>}
            <p style={{ margin: '4px 0 0', color: C.faint, fontSize: 12.5 }}>
              {isDone && item.change_log_id ? 'Linked to the change log: editing it here also changes the logged change’s Why.' : 'Becomes the Why of the change logged when this is marked done.'}
            </p>
          </div>

          {(L.shows('added_date') || L.shows('requested_date') || L.shows('due_date')) && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
              {L.shows('added_date') && <div>
                <label style={labelStyle}>{L.label('added_date', 'Added on')}</label>
                <DateInput value={form.added_date} required onChange={e => set('added_date', e.target.value || todayLocal())} style={inputStyle()} />
              </div>}
              {L.shows('requested_date') && <div>
                <label style={labelStyle}>{L.label('requested_date', 'Requested on')}</label>
                <DateInput value={form.requested_date} onChange={e => set('requested_date', e.target.value)} style={inputStyle()} />
              </div>}
              {L.shows('due_date') && <div>
                <label style={labelStyle}>{L.label('due_date', 'Due')}</label>
                <DateInput value={form.due_date} onChange={e => set('due_date', e.target.value)} style={inputStyle()} />
              </div>}
            </div>
          )}

          {(L.shows('requested_by') || L.shows('assignee')) && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {L.shows('requested_by') && <div>
                <label style={labelStyle}>{L.label('requested_by', 'Requested by')}</label>
                <input value={form.requested_by} onChange={e => set('requested_by', e.target.value)} placeholder="Name" style={inputStyle()} />
              </div>}
              {L.shows('assignee') && <div>
                <label style={labelStyle}>{L.label('assignee', 'Assigned to')}</label>
                <Select options={buyerOptions} value={form.assignee ? { value: form.assignee, label: form.assignee } : null}
                  onChange={v => set('assignee', v?.value || null)} placeholder="Pick…" isClearable styles={selectStyles()} menuPortalTarget={document.body} />
              </div>}
            </div>
          )}

          {L.shows('priority') && (
            <div>
              <label style={labelStyle}>{L.label('priority', 'Priority')}</label>
              <Segmented options={PRIORITIES} value={form.priority} onChange={v => set('priority', v)} />
            </div>
          )}

          {isEdit && !isDone && L.shows('status') && (
            <div>
              <label style={labelStyle}>{L.label('status', 'Status')}</label>
              <Segmented options={STATUSES.filter(s => s.value !== 'done')} value={form.status} onChange={v => set('status', v)} />
            </div>
          )}

          <CustomFields fields={L.custom} values={form.custom_fields} onChange={setCustom} />
          <button type="button" onClick={() => setManaging(true)} style={customizeBtn}>
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
            Customize fields
          </button>
        </div>

        <footer style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 24px', borderTop: `1px solid ${C.border}`, background: 'rgba(0,0,0,0.083)', flexWrap: 'wrap' }}>
          {isEdit
            ? <button onClick={remove} style={{ ...btn.ghost, color: '#df5452', marginRight: 'auto' }}>Delete</button>
            : <span style={{ marginRight: 'auto' }} />}
          {!isEdit && <button onClick={() => save(true)} disabled={saving} style={btn.ghost}>Save & add another</button>}
          {isEdit && !isDone && <button onClick={markDone} disabled={saving} style={{ ...btn.ghost, color: '#529e72' }}>✓ Mark done</button>}
          <button onClick={() => save(false)} disabled={saving || (isEdit && !dirty)} style={{ ...btn.primary, opacity: saving || (isEdit && !dirty) ? 0.55 : 1 }}>
            {saving ? 'Saving…' : isEdit ? 'Save' : 'Add action item'}
          </button>
        </footer>
      </aside>
      {managing && <ColumnsManager module="google" sheet="actions" title="Action item fields" onClose={() => setManaging(false)} />}
    </>
  )
}

const customizeBtn = { alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', background: 'none', padding: '2px 0', color: C.faint, fontSize: 13, fontWeight: 500, cursor: 'pointer' }
