import { useState } from 'react'
import toast from 'react-hot-toast'
import Modal from '../../facebook/shared/Modal'
import { gApi, apiError } from './gApi'
import { C, FOLDER_COLORS, btn, inputStyle, labelStyle } from './gUi'

// Create or rename a client folder (e.g. an agency that owns several ad accounts).
export default function FolderModal({ folder, onClose, onSaved, onDeleted }) {
  const isEdit = !!folder?.id
  const [name, setName] = useState(folder?.name || '')
  const [color, setColor] = useState(folder?.color || FOLDER_COLORS[0])
  const [notes, setNotes] = useState(folder?.notes || '')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function save() {
    if (!name.trim()) { toast.error('Give the folder a name'); return }
    setSaving(true)
    try {
      const data = { name: name.trim(), color, notes }
      const saved = isEdit ? await gApi.updateFolder(folder.id, data) : await gApi.createFolder(data)
      toast.success(isEdit ? 'Folder updated' : `Folder “${saved.name}” created`)
      onSaved?.(saved)
    } catch (err) {
      toast.error(apiError(err, 'Could not save the folder'))
    } finally { setSaving(false) }
  }

  async function remove() {
    setSaving(true)
    try {
      await gApi.deleteFolder(folder.id)
      toast.success('Folder deleted — its accounts were kept')
      onDeleted?.(folder)
    } catch (err) {
      toast.error(apiError(err, 'Could not delete the folder'))
    } finally { setSaving(false) }
  }

  return (
    <Modal title={isEdit ? 'Edit folder' : 'New client folder'}
      subtitle={isEdit ? null : 'Group an agency’s ad accounts together'}
      onClose={onClose}
      footer={<>
        {isEdit && (
          confirmDelete
            ? <button onClick={remove} disabled={saving} style={{ ...btn.danger, marginRight: 'auto' }}>Delete folder ({folder.account_count || 0} accounts move out)</button>
            : <button onClick={() => setConfirmDelete(true)} style={{ ...btn.ghost, marginRight: 'auto', color: '#f87171' }}>Delete</button>
        )}
        <button onClick={onClose} style={btn.ghost}>Cancel</button>
        <button onClick={save} disabled={saving} style={{ ...btn.primary, opacity: saving ? 0.6 : 1 }}>{saving ? 'Saving…' : isEdit ? 'Save' : 'Create folder'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Folder name</label>
          <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save() }}
            placeholder="e.g. Brightside Agency" style={inputStyle()} />
        </div>
        <div>
          <label style={labelStyle}>Colour</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {FOLDER_COLORS.map(c => (
              <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`}
                style={{ width: 24, height: 24, borderRadius: 7, background: c, border: 'none', cursor: 'pointer', outline: color === c ? `2px solid ${C.text}` : 'none', outlineOffset: 2 }} />
            ))}
          </div>
        </div>
        <div>
          <label style={labelStyle}>Notes <span style={{ fontWeight: 400 }}>(optional)</span></label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Contact, billing, anything useful…" style={{ ...inputStyle(), resize: 'vertical' }} />
        </div>
      </div>
    </Modal>
  )
}
