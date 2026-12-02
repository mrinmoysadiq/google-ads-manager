// Shared look + vocab for the Meta Ads module.

export const C = {
  page: '#1b1b1b',
  card: '#242424',
  raised: '#2a2a2a',
  panel: '#1f1f1f',
  text: '#d6d2ca',
  muted: '#8a8680',
  faint: '#5f5c57',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.12)',
  accent: '#575ECF',
  accentSoft: 'rgba(87,94,207,0.14)',
  accentText: '#a5aaee',
  meta: '#1877f2',
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
}

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account Level', short: 'Account', color: '#f87171', fields: [] },
  { value: 'Campaign Level', short: 'Campaign', color: '#818cf8', fields: ['campaign_name'] },
  { value: 'Ad Set Level', short: 'Ad set', color: '#c084fc', fields: ['campaign_name', 'ad_set_name'] },
  { value: 'Ad Level', short: 'Ad', color: '#fbbf24', fields: ['campaign_name', 'ad_set_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_set_name', 'ad_name'] }

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#4ade80' },
  { value: 'Ads / Creatives', icon: '▣', color: '#fbbf24' },
  { value: 'Audience / Targeting', icon: '◎', color: '#60a5fa' },
  { value: 'Bidding / Optimization', icon: '⇡', color: '#f472b6' },
  { value: 'Campaign Settings', icon: '⚙', color: '#818cf8' },
  { value: 'Ad Set Settings', icon: '⚙', color: '#c084fc' },
  { value: 'Placements', icon: '▦', color: '#2dd4bf' },
  { value: 'Schedule', icon: '◷', color: '#fb923c' },
  { value: 'Landing Page', icon: '⌂', color: '#38bdf8' },
  { value: 'Other', icon: '…', color: '#8a8680' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#575ECF', '#1877f2', '#22c55e', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#a78bfa', '#fb923c', '#8a8680']
export const folderColor = (f) => f?.color || f?.folder_color || C.accent

// Account options grouped by folder for react-select. Accounts outside any folder come last.
export function groupAccountOptions(accounts, folders = []) {
  const byFolder = new Map()
  accounts.forEach(a => {
    const key = a.folder_id || 0
    if (!byFolder.has(key)) byFolder.set(key, [])
    byFolder.get(key).push({ value: a.name, label: a.name, account: a })
  })
  const groups = folders
    .filter(f => byFolder.has(f.id))
    .map(f => ({ label: f.name, color: folderColor(f), options: byFolder.get(f.id) }))
  if (byFolder.has(0)) groups.push({ label: folders.length ? 'No folder' : 'Accounts', color: C.faint, options: byFolder.get(0) })
  return groups
}

export const selectStyles = ({ error = false, compact = false } = {}) => ({
  control: (base, state) => ({
    ...base,
    backgroundColor: C.raised,
    borderColor: error ? 'rgba(239,68,68,0.6)' : state.isFocused ? C.accent : C.borderStrong,
    boxShadow: state.isFocused ? '0 0 0 3px rgba(87,94,207,0.18)' : 'none',
    '&:hover': { borderColor: state.isFocused ? C.accent : 'rgba(255,255,255,0.22)' },
    borderRadius: 8,
    minHeight: compact ? 38 : 42,
    fontSize: 14,
    cursor: 'pointer',
  }),
  menu: (base) => ({ ...base, backgroundColor: '#262626', border: `1px solid ${C.borderStrong}`, borderRadius: 10, overflow: 'hidden', zIndex: 60, boxShadow: '0 16px 40px rgba(0,0,0,0.45)' }),
  menuPortal: (base) => ({ ...base, zIndex: 1300 }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 320 }),
  group: (base) => ({ ...base, padding: '4px 0' }),
  groupHeading: (base) => ({ ...base, color: C.muted, fontSize: 11.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '8px 10px 4px', margin: 0 }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected ? C.accent : state.isFocused ? 'rgba(255,255,255,0.06)' : 'transparent',
    color: state.isSelected ? '#fff' : C.text,
    fontSize: 14,
    borderRadius: 6,
    padding: '8px 10px',
    cursor: 'pointer',
  }),
  singleValue: (base) => ({ ...base, color: C.text }),
  multiValue: (base) => ({ ...base, backgroundColor: C.accentSoft, borderRadius: 6 }),
  multiValueLabel: (base) => ({ ...base, color: C.accentText }),
  placeholder: (base) => ({ ...base, color: C.muted }),
  input: (base) => ({ ...base, color: C.text }),
  indicatorSeparator: () => ({ display: 'none' }),
  dropdownIndicator: (base) => ({ ...base, color: C.muted, padding: compact ? 6 : 8 }),
  clearIndicator: (base) => ({ ...base, color: C.muted, padding: compact ? 6 : 8 }),
  noOptionsMessage: (base) => ({ ...base, color: C.muted, fontSize: 14 }),
})

export const inputStyle = (error = false) => ({
  width: '100%',
  boxSizing: 'border-box',
  background: C.raised,
  border: `1px solid ${error ? 'rgba(239,68,68,0.6)' : C.borderStrong}`,
  borderRadius: 8,
  padding: '10px 12px',
  color: C.text,
  fontSize: 14,
  outline: 'none',
  fontFamily: 'inherit',
})

export const labelStyle = { display: 'block', color: C.muted, fontSize: 13, fontWeight: 500, marginBottom: 7 }

export const btn = {
  primary: { background: C.accent, color: '#fff', border: '1px solid transparent', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' },
  ghost: { background: 'rgba(255,255,255,0.04)', color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' },
  danger: { background: 'rgba(239,68,68,0.1)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' },
  icon: { background: 'transparent', color: C.muted, border: 'none', borderRadius: 6, width: 28, height: 28, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
}

export function initials(name = '') {
  return name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}
