import { useMemo, useState } from 'react'
import CreatableSelect from 'react-select/creatable'
import QuickAccountModal from './QuickAccountModal'
import { C, groupAccountOptions, selectStyles } from './gUi'

// Ad account picker grouped by client folder. Typing a name that doesn't exist offers to add it.
// `value` / `onChange` work with the account *name* (that's what history rows store).
export default function AccountSelect({ value, onChange, accounts, folders, onAccountCreated, onFolderCreated, defaultFolderId = null, error, placeholder = 'Choose a client account…', compact, isClearable = true, autoFocus }) {
  const [pending, setPending] = useState(null) // name typed for a new account

  const groups = useMemo(() => groupAccountOptions(accounts, folders), [accounts, folders])
  const selected = useMemo(() => {
    if (!value) return null
    const acct = accounts.find(a => a.name === value)
    return { value, label: value, account: acct }
  }, [value, accounts])

  const formatOption = (o, { context }) => {
    if (o.__isNew__) return <span style={{ color: C.accentText }}>+ Add “{o.value}” as a new account</span>
    const folderName = o.account?.folder_name
    return (
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
        {context === 'value' && folderName && <span style={{ color: C.muted, fontSize: 13, flexShrink: 0 }}>{folderName}</span>}
      </span>
    )
  }

  return (
    <>
      <CreatableSelect
        autoFocus={autoFocus}
        options={groups}
        value={selected}
        onChange={v => onChange(v?.value || null, v?.account || null)}
        onCreateOption={input => setPending(input)}
        formatOptionLabel={formatOption}
        formatGroupLabel={g => (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: 2, background: g.color }} />{g.label}
            <span style={{ marginLeft: 'auto', fontWeight: 500 }}>{g.options.length}</span>
          </span>
        )}
        filterOption={(o, input) => {
          if (o.data.__isNew__) return true
          const q = input.toLowerCase()
          return o.label.toLowerCase().includes(q) || (o.data.account?.folder_name || '').toLowerCase().includes(q)
        }}
        isValidNewOption={(input, _v, options) => !!input.trim() && !accounts.some(a => a.name.toLowerCase() === input.trim().toLowerCase())}
        placeholder={placeholder}
        noOptionsMessage={() => 'Type a name to add a new account'}
        styles={selectStyles({ error, compact })}
        isClearable={isClearable}
        menuPortalTarget={document.body}
      />
      {pending !== null && (
        <QuickAccountModal
          initialName={pending}
          initialFolderId={defaultFolderId}
          folders={folders}
          onClose={() => setPending(null)}
          onFolderCreated={onFolderCreated}
          onCreated={(acct, { keepOpen }) => {
            onAccountCreated?.(acct)
            if (!keepOpen) { onChange(acct.name, acct); setPending(null) }
          }}
        />
      )}
    </>
  )
}
