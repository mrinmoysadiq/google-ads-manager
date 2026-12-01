import { useMemo, useState } from 'react'
import { C, folderColor } from '../shared/fbUi'

const COLLAPSE_KEY = 'fb_changelog_collapsed_folders'
const loadCollapsed = () => { try { return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]')) } catch { return new Set() } }

function Count({ n, active }) {
  if (!n) return null
  return <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: active ? C.text : C.faint, fontVariantNumeric: 'tabular-nums' }}>{n}</span>
}

function Row({ active, depth = 0, onClick, children, actions, title }) {
  const [hover, setHover] = useState(false)
  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} style={{ position: 'relative' }}>
      <button onClick={onClick} title={title}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: `6px 8px 6px ${8 + depth * 16}px`, paddingRight: actions && hover ? 56 : 8, border: 'none', borderRadius: 7, cursor: 'pointer', textAlign: 'left', fontSize: 13, background: active ? C.accentSoft : hover ? 'rgba(255,255,255,0.04)' : 'transparent', color: active ? C.text : '#aaa59d', fontWeight: active ? 600 : 500 }}>
        {children}
      </button>
      {actions && hover && <div style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', display: 'flex', gap: 2 }}>{actions}</div>}
    </div>
  )
}

function MiniBtn({ onClick, label, children }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} title={label} aria-label={label}
      style={{ width: 22, height: 22, border: 'none', borderRadius: 5, background: 'rgba(255,255,255,0.08)', color: C.text, cursor: 'pointer', fontSize: 13, lineHeight: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </button>
  )
}

// Left rail: All → client folders → their ad accounts, with change counts.
export default function ClientSidebar({ folders, accounts, counts, selection, onSelect, onAddAccount, onAddFolder, onEditFolder }) {
  const [collapsed, setCollapsed] = useState(loadCollapsed)
  const [query, setQuery] = useState('')

  const toggle = (id) => setCollapsed(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...next])) } catch { /* ignore */ }
    return next
  })

  const q = query.trim().toLowerCase()
  const tree = useMemo(() => {
    const match = a => !q || a.name.toLowerCase().includes(q)
    const byFolder = new Map()
    accounts.forEach(a => {
      const k = a.folder_id || 0
      if (!byFolder.has(k)) byFolder.set(k, [])
      byFolder.get(k).push(a)
    })
    const sum = list => list.reduce((n, a) => n + (counts[a.name]?.cnt || 0), 0)
    const groups = folders.map(f => {
      const all = byFolder.get(f.id) || []
      const folderHit = !q || f.name.toLowerCase().includes(q)
      const list = folderHit ? all : all.filter(match)
      return { folder: f, accounts: list, total: sum(all), visible: folderHit || list.length > 0 }
    }).filter(g => g.visible)
    const loose = (byFolder.get(0) || []).filter(match)
    return { groups, loose, looseTotal: sum(byFolder.get(0) || []) }
  }, [folders, accounts, counts, q])

  const grandTotal = Object.values(counts).reduce((n, c) => n + c.cnt, 0)
  const is = (type, id) => selection.type === type && (id === undefined || selection.id === id)

  const accountRow = (a, depth) => (
    <Row key={a.id} depth={depth} active={is('account', a.name)} onClick={() => onSelect({ type: 'account', id: a.name })} title={a.name}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: counts[a.name]?.cnt ? C.success : 'rgba(255,255,255,0.15)', flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
      <Count n={counts[a.name]?.cnt} active={is('account', a.name)} />
    </Row>
  )

  return (
    <nav aria-label="Clients" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ padding: '14px 12px 8px' }}>
        <div style={{ position: 'relative' }}>
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke={C.muted} strokeWidth={2} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}><path strokeLinecap="round" d="M21 21l-5-5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a client…"
            style={{ width: '100%', boxSizing: 'border-box', background: C.raised, border: `1px solid ${C.border}`, borderRadius: 8, padding: '7px 10px 7px 30px', color: C.text, fontSize: 12.5, outline: 'none' }} />
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
        {!q && (
          <Row active={is('all')} onClick={() => onSelect({ type: 'all' })}>
            <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
            All clients
            <Count n={grandTotal} active={is('all')} />
          </Row>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 8px 4px' }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.faint }}>Folders</span>
          <button onClick={onAddFolder} style={{ border: 'none', background: 'none', color: C.muted, cursor: 'pointer', fontSize: 11.5, padding: 0 }}>+ New</button>
        </div>
        {tree.groups.length === 0 && !q && (
          <button onClick={onAddFolder} style={{ width: '100%', textAlign: 'left', border: `1px dashed ${C.borderStrong}`, borderRadius: 8, background: 'transparent', color: C.muted, fontSize: 12, padding: '8px 10px', cursor: 'pointer', margin: '2px 0 6px' }}>
            Create a folder for each agency, then add its accounts inside.
          </button>
        )}
        {tree.groups.map(({ folder, accounts: list, total }) => {
          const open = q || !collapsed.has(folder.id)
          const color = folderColor(folder)
          return (
            <div key={folder.id}>
              <Row active={is('folder', folder.id)} onClick={() => onSelect({ type: 'folder', id: folder.id })} title={folder.name}
                actions={<>
                  <MiniBtn label={`Add account to ${folder.name}`} onClick={() => onAddAccount(folder.id)}>+</MiniBtn>
                  <MiniBtn label="Edit folder" onClick={() => onEditFolder(folder)}>⋯</MiniBtn>
                </>}>
                <span role="button" aria-label={open ? 'Collapse' : 'Expand'} onClick={e => { e.stopPropagation(); toggle(folder.id) }}
                  style={{ width: 14, display: 'inline-flex', justifyContent: 'center', color: C.faint, transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .12s', fontSize: 10 }}>▶</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill={color} style={{ flexShrink: 0, opacity: 0.9 }}><path d="M3 6.5A2.5 2.5 0 015.5 4h3.6c.6 0 1.2.2 1.6.7L12 6h6.5A2.5 2.5 0 0121 8.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5v-11z" /></svg>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{folder.name}</span>
                <Count n={total} active={is('folder', folder.id)} />
              </Row>
              {open && (
                <div style={{ marginLeft: 14, borderLeft: `1px solid ${C.border}`, paddingLeft: 2 }}>
                  {list.map(a => accountRow(a, 0))}
                  {list.length === 0 && (
                    <button onClick={() => onAddAccount(folder.id)} style={{ border: 'none', background: 'none', color: C.faint, fontSize: 12, padding: '5px 10px', cursor: 'pointer' }}>+ Add first account</button>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {(tree.loose.length > 0 || !q) && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 8px 4px' }}>
              <button onClick={() => onSelect({ type: 'unfiled' })}
                style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: is('unfiled') ? C.accentText : C.faint }}>
                {folders.length ? 'Not in a folder' : 'Accounts'}
              </button>
              <span style={{ fontSize: 11, color: C.faint }}>{tree.looseTotal || ''}</span>
            </div>
            {tree.loose.map(a => accountRow(a, 0))}
          </>
        )}
        {q && tree.groups.length === 0 && tree.loose.length === 0 && (
          <p style={{ color: C.muted, fontSize: 12.5, padding: '10px 8px' }}>No client matches “{query}”.</p>
        )}
      </div>

      <div style={{ padding: 10, borderTop: `1px solid ${C.border}` }}>
        <button onClick={() => onAddAccount(selection.type === 'folder' ? selection.id : null)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: `1px solid ${C.borderStrong}`, background: 'rgba(255,255,255,0.03)', color: C.text, borderRadius: 8, padding: '8px 10px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
          + Add ad account
        </button>
      </div>
    </nav>
  )
}
