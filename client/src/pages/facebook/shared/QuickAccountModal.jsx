import { useState } from 'react'
import CreatableSelect from 'react-select/creatable'
import toast from 'react-hot-toast'
import Modal from './Modal'
import { fbApi, apiError } from './fbApi'
import { C, FOLDER_COLORS, btn, folderColor, inputStyle, labelStyle, selectStyles } from './fbUi'

const NO_FOLDER = { value: '', label: 'No folder', color: C.faint }

function FolderDot({ color }) {
  return <span style={{ width: 8, height: 8, borderRadius: 3, background: color, display: 'inline-block', flexShrink: 0 }} />
}

// Add an ad account from anywhere in the module — no trip to Admin needed.
// Typing a folder name that doesn't exist creates that folder too.
export default function QuickAccountModal({ initialName = '', initialFolderId = null, folders = [], onClose, onCreated, onFolderCreated }) {
  const [name, setName] = useState(initialName)
  const [website, setWebsite] = useState('')
  const [folderOptions, setFolderOptions] = useState(() => [NO_FOLDER, ...folders.map(f => ({ value: f.id, label: f.name, color: folderColor(f) }))])
  const [folder, setFolder] = useState(() => folderOptions.find(o => o.value === initialFolderId) || NO_FOLDER)
  const [saving, setSaving] = useState(false)
  const [creatingFolder, setCreatingFolder] = useState(false)

  async function createFolder(label) {
    setCreatingFolder(true)
    try {
      const created = await fbApi.createFolder({ name: label, color: FOLDER_COLORS[folders.length % FOLDER_COLORS.length] })
      const opt = { value: created.id, label: created.name, color: folderColor(created) }
      setFolderOptions(prev => [...prev, opt])
      setFolder(opt)
      onFolderCreated?.(created)
      toast.success(`Folder “${created.name}” created`)
    } catch (err) { toast.error(apiError(err, 'Could not create folder')) }
    finally { setCreatingFolder(false) }
  }

  async function save(keepOpen = false) {
    if (creatingFolder) return
    if (!name.trim()) { toast.error('Enter the account name'); return }
    setSaving(true)
    try {
      const acct = await fbApi.createAccount({ name: name.trim(), website: website.trim() || null, folder_id: folder.value || null })
      toast.success(`“${acct.name}” added${folder.value ? ` to ${folder.label}` : ''}`)
      onCreated?.(acct, { keepOpen })
      if (keepOpen) { setName(''); setWebsite('') }
    } catch (err) {
      toast.error(apiError(err, 'Could not add the account'))
    } finally { setSaving(false) }
  }

  const formatOption = (o) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {o.__isNew__ ? <span style={{ color: C.accentText }}>+</span> : <FolderDot color={o.color} />}
      {o.label}
    </span>
  )

  return (
    <Modal title="Add ad account" subtitle="It’s available everywhere in Meta Ads right away" onClose={onClose}
      footer={<>
        <button onClick={onClose} style={btn.ghost}>Cancel</button>
        <button onClick={() => save(true)} disabled={saving || creatingFolder} style={btn.ghost} title="Keep this folder and add another account">Add & another</button>
        <button onClick={() => save(false)} disabled={saving || creatingFolder} style={{ ...btn.primary, opacity: saving || creatingFolder ? 0.6 : 1 }}>{saving ? 'Adding…' : 'Add account'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Account / client name</label>
          <input autoFocus value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(false) }}
            placeholder="e.g. Smile Dental – Leeds" style={inputStyle()} />
        </div>
        <div>
          <label style={labelStyle}>Folder <span style={{ fontWeight: 400 }}>— the agency or group it belongs to</span></label>
          <CreatableSelect
            options={folderOptions}
            value={folder}
            onChange={v => setFolder(v || NO_FOLDER)}
            onCreateOption={createFolder}
            formatOptionLabel={formatOption}
            formatCreateLabel={input => `Create folder “${input}”`}
            placeholder="Pick or type a new folder…"
            isLoading={creatingFolder}
            styles={selectStyles()}
            menuPortalTarget={document.body}
          />
        </div>
        <div>
          <label style={labelStyle}>Website <span style={{ fontWeight: 400 }}>(optional)</span></label>
          <input value={website} onChange={e => setWebsite(e.target.value)} placeholder="https://" style={inputStyle()} />
        </div>
      </div>
    </Modal>
  )
}
