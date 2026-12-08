import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import { C, btn, inputStyle } from './fbUi'
import { CUSTOM_TYPES, useSheetColumns } from './sheetColumns'

const typeLabel = t => CUSTOM_TYPES.find(x => x.value === t)?.label || t

function Toggle({ on, onClick, disabled, children, title }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on} title={title}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 9px', borderRadius: 7, fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1,
        border: `1px solid ${on ? 'rgba(87,94,207,0.45)' : C.borderStrong}`, background: on ? C.accentSoft : 'transparent', color: on ? C.accentText : C.faint }}>
      <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        {on ? <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
          : <><path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1M6.6 6.6A17 17 0 002 12s3.6 7 10 7a9.6 9.6 0 005.4-1.6" /></>}
      </svg>
      {children}
    </button>
  )
}

function LabelInput({ col, onSave }) {
  const [v, setV] = useState(col.label)
  useEffect(() => setV(col.label), [col.label])
  const commit = () => { const t = v.trim(); if (!t) setV(col.label); else if (t !== col.label) onSave(t) }
  return (
    <input value={v} onChange={e => setV(e.target.value)} onBlur={commit} aria-label="Column name"
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setV(col.label) } }}
      style={{ flex: 1, minWidth: 0, background: 'transparent', border: '1px solid transparent', borderRadius: 7, padding: '6px 8px', color: C.text, fontSize: 14, fontWeight: 500, outline: 'none', fontFamily: 'inherit' }}
      onFocus={e => { e.currentTarget.style.borderColor = C.borderStrong; e.currentTarget.style.background = C.raised }}
      onBlurCapture={e => { e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = 'transparent' }} />
  )
}

function OptionsEditor({ col, onSave }) {
  const [v, setV] = useState((col.options || []).join(', '))
  const commit = () => {
    const next = v.split(',').map(s => s.trim()).filter(Boolean)
    if (next.join('|') !== (col.options || []).join('|')) onSave(next)
  }
  return (
    <input value={v} onChange={e => setV(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      placeholder="Options, separated by commas" style={{ ...inputStyle(), padding: '7px 10px', fontSize: 13.5 }} />
  )
}

// Rename, reorder (drag), show / hide in the sheet and in the form, add and delete custom columns.
export default function ColumnsManager({ module, sheet, title = 'Columns', onClose }) {
  const { cols, update, add, remove, reorder } = useSheetColumns(module, sheet)
  const [dragId, setDragId] = useState(null)
  const [grabId, setGrabId] = useState(null) // rows only drag from their handle, so the name input still selects text
  const [overId, setOverId] = useState(null)
  const [openOpts, setOpenOpts] = useState(null)
  const [draft, setDraft] = useState({ label: '', type: 'text', options: '' })
  const [adding, setAdding] = useState(false)
  const nameRef = useRef(null)

  async function addColumn(e) {
    e?.preventDefault()
    const label = draft.label.trim()
    if (!label) { nameRef.current?.focus(); return }
    setAdding(true)
    try {
      await add({ label, type: draft.type, options: draft.type === 'select' ? draft.options.split(',').map(s => s.trim()).filter(Boolean) : undefined })
      setDraft({ label: '', type: draft.type, options: '' })
      nameRef.current?.focus()
    } catch { /* toast shown */ } finally { setAdding(false) }
  }

  function drop(targetId) {
    if (!dragId || dragId === targetId) return
    const ids = cols.map(c => c.id).filter(id => id !== dragId)
    const at = ids.indexOf(targetId)
    const from = cols.findIndex(c => c.id === dragId)
    const to = cols.findIndex(c => c.id === targetId)
    ids.splice(from < to ? at + 1 : at, 0, dragId)
    reorder(ids).catch(() => {})
  }

  function move(col, dir) {
    const ids = cols.map(c => c.id)
    const i = ids.indexOf(col.id), j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder(ids).catch(() => {})
  }

  async function del(col) {
    if (!window.confirm(`Delete the “${col.label}” column? Values already entered are kept but no longer shown.`)) return
    remove(col.id).catch(() => {})
  }

  return (
    <Modal title={title} onClose={onClose} width={600} zIndex={1300}
      footer={<button onClick={onClose} style={btn.primary}>Done</button>}>
      {!cols ? <p style={{ color: C.muted, fontSize: 14 }}>Loading…</p> : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 6px 8px 36px', color: C.faint, fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            <span style={{ flex: 1 }}>Column</span>
            <span style={{ width: 138, textAlign: 'center' }}>Show in</span>
            <span style={{ width: 28 }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {cols.map((col, i) => (
              <div key={col.id}
                draggable={grabId === col.id} onDragStart={e => { setDragId(col.id); e.dataTransfer.effectAllowed = 'move' }}
                onDragEnd={() => { setDragId(null); setOverId(null); setGrabId(null) }}
                onDragOver={e => { e.preventDefault(); if (overId !== col.id) setOverId(col.id) }}
                onDrop={e => { e.preventDefault(); drop(col.id); setDragId(null); setOverId(null) }}
                style={{ borderRadius: 9, padding: '4px 6px', background: dragId === col.id ? 'rgba(255,255,255,0.03)' : 'transparent', opacity: dragId === col.id ? 0.5 : 1,
                  boxShadow: overId === col.id && dragId && dragId !== col.id ? `inset 0 2px 0 ${C.accent}` : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span title="Drag to reorder" onMouseDown={() => setGrabId(col.id)} onMouseUp={() => setGrabId(null)} style={{ cursor: 'grab', color: C.faint, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', width: 22 }}>
                    <button type="button" onClick={() => move(col, -1)} disabled={i === 0} aria-label="Move up" style={arrow}>▴</button>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
                    <button type="button" onClick={() => move(col, 1)} disabled={i === cols.length - 1} aria-label="Move down" style={arrow}>▾</button>
                  </span>
                  <LabelInput col={col} onSave={label => update(col.id, { label }).catch(() => {})} />
                  {!col.is_builtin && (
                    <button type="button" onClick={() => col.type === 'select' && setOpenOpts(o => o === col.id ? null : col.id)}
                      style={{ border: 'none', background: 'rgba(255,255,255,0.05)', color: C.muted, borderRadius: 6, padding: '3px 8px', fontSize: 12, cursor: col.type === 'select' ? 'pointer' : 'default', whiteSpace: 'nowrap' }}>
                      {typeLabel(col.type)}{col.type === 'select' ? ` · ${(col.options || []).length} ▾` : ''}
                    </button>
                  )}
                  <span style={{ display: 'inline-flex', gap: 6, width: 138, justifyContent: 'center' }}>
                    <Toggle on={!col.hidden} disabled={col.locked} title={col.locked ? 'Always shown' : 'Show this column in the sheet'}
                      onClick={() => update(col.id, { hidden: !col.hidden }).catch(() => {})}>Sheet</Toggle>
                    {col.sheet_only
                      ? <span title="Filled in automatically — not part of the form" style={{ width: 64, color: C.faint, fontSize: 12, textAlign: 'center', alignSelf: 'center' }}>Auto</span>
                      : <Toggle on={!col.hidden_form} disabled={col.locked} title={col.locked ? 'Always shown' : 'Show this field in the form'}
                          onClick={() => update(col.id, { hidden_form: !col.hidden_form }).catch(() => {})}>Form</Toggle>}
                  </span>
                  <span style={{ width: 28, display: 'inline-flex', justifyContent: 'center' }}>
                    {!col.is_builtin && (
                      <button type="button" onClick={() => del(col)} aria-label={`Delete ${col.label}`} title="Delete column" style={{ ...btn.icon, width: 26, height: 26, color: '#f87171' }}>
                        <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3" /></svg>
                      </button>
                    )}
                  </span>
                </div>
                {openOpts === col.id && (
                  <div style={{ padding: '6px 36px 4px 30px' }}>
                    <OptionsEditor col={col} onSave={options => update(col.id, { options }).catch(() => {})} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={addColumn} style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input ref={nameRef} value={draft.label} onChange={e => setDraft(d => ({ ...d, label: e.target.value }))} placeholder="New column name"
                style={{ ...inputStyle(), flex: 1 }} />
              <select value={draft.type} onChange={e => setDraft(d => ({ ...d, type: e.target.value }))}
                style={{ ...inputStyle(), width: 140, cursor: 'pointer', colorScheme: 'dark' }}>
                {CUSTOM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <button type="submit" disabled={adding} style={{ ...btn.ghost, opacity: adding ? 0.6 : 1 }}>+ Add</button>
            </div>
            {draft.type === 'select' && (
              <input value={draft.options} onChange={e => setDraft(d => ({ ...d, options: e.target.value }))}
                placeholder="Options, separated by commas" style={inputStyle()} />
            )}
          </form>
        </>
      )}
    </Modal>
  )
}

const arrow = { border: 'none', background: 'none', color: 'inherit', padding: 0, fontSize: 10, lineHeight: '9px', cursor: 'pointer', height: 9 }
