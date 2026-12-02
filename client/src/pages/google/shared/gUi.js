// Shared look + vocab for the Google Ads module.

export const C = {
  page: '#131315',
  card: '#1b1b1f',
  raised: '#222226',
  panel: '#17171a',
  text: '#ece9e3',
  muted: '#9a968f',
  faint: '#6a665f',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.12)',
  // Layered surface: hairline highlight on top + soft drop shadow.
  shadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 2px rgba(0,0,0,0.35), 0 12px 32px -16px rgba(0,0,0,0.7)',
  shadowLg: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 4px rgba(0,0,0,0.3), 0 24px 60px -20px rgba(0,0,0,0.8)',
  surface: 'linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0) 100%), #1b1b1f',
  accent: '#575ECF',
  accentSoft: 'rgba(87,94,207,0.14)',
  accentText: '#a5aaee',
  google: '#4285F4',
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
}

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account', short: 'Account', color: '#f87171', fields: [] },
  { value: 'Campaign', short: 'Campaign', color: '#818cf8', fields: ['campaign_name'] },
  { value: 'Ad group', short: 'Ad group', color: '#c084fc', fields: ['campaign_name', 'ad_group_name'] },
  { value: 'Ad / asset', short: 'Ad / asset', color: '#fbbf24', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
  { value: 'Keyword', short: 'Keyword', color: '#2dd4bf', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_group_name', 'ad_name'] }

// Google campaign types. PMax uses asset groups instead of ad groups.
export const CAMPAIGN_TYPES = [
  { value: 'Search', short: 'Search', color: '#4285F4' },
  { value: 'Performance Max', short: 'PMax', color: '#a78bfa' },
  { value: 'Demand Gen', short: 'Demand Gen', color: '#f472b6' },
  { value: 'Display', short: 'Display', color: '#34A853' },
  { value: 'Video', short: 'Video', color: '#EA4335' },
  { value: 'Shopping', short: 'Shopping', color: '#FBBC05' },
  { value: 'App', short: 'App', color: '#2dd4bf' },
]
export const campaignTypeMeta = (value) => CAMPAIGN_TYPES.find(t => t.value === value) || { value, short: value || '—', color: C.muted }
export const isPmax = (type) => type === 'Performance Max'

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#4ade80', numeric: true },
  { value: 'Bidding / Target', icon: '⇡', color: '#f472b6', numeric: true },
  { value: 'Keywords', icon: '#', color: '#60a5fa' },
  { value: 'Negative keywords', icon: '⊘', color: '#f87171' },
  { value: 'Search terms', icon: '⌕', color: '#38bdf8' },
  { value: 'Ads & assets', icon: '▣', color: '#fbbf24' },
  { value: 'Audiences', icon: '◎', color: '#c084fc' },
  { value: 'Locations & schedule', icon: '◷', color: '#fb923c' },
  { value: 'Devices', icon: '▯', color: '#2dd4bf' },
  { value: 'Conversion tracking', icon: '◆', color: '#a3e635' },
  { value: 'Landing page', icon: '⌂', color: '#7dd3fc' },
  { value: 'Campaign settings', icon: '⚙', color: '#818cf8' },
  { value: 'Pause / enable', icon: '❚❚', color: '#a8a29e' },
  { value: 'Other', icon: '…', color: '#9a968f' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#575ECF', '#4285F4', '#22c55e', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#a78bfa', '#fb923c', '#9a968f']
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
    borderRadius: 9,
    minHeight: compact ? 38 : 42,
    fontSize: 14,
    cursor: 'pointer',
  }),
  menu: (base) => ({ ...base, backgroundColor: '#1f1f24', border: `1px solid ${C.borderStrong}`, borderRadius: 12, overflow: 'hidden', zIndex: 60, boxShadow: '0 20px 50px -10px rgba(0,0,0,0.7)' }),
  menuPortal: (base) => ({ ...base, zIndex: 1300 }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 320 }),
  group: (base) => ({ ...base, padding: '4px 0' }),
  groupHeading: (base) => ({ ...base, color: C.muted, fontSize: 11.5, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '8px 10px 4px', margin: 0 }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isSelected ? 'rgba(87,94,207,0.85)' : state.isFocused ? 'rgba(255,255,255,0.06)' : 'transparent',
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
  borderRadius: 9,
  padding: '10px 12px',
  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.25)',
  color: C.text,
  fontSize: 14,
  outline: 'none',
  fontFamily: 'inherit',
})

export const labelStyle = { display: 'block', color: C.muted, fontSize: 13, fontWeight: 500, marginBottom: 7 }

export const btn = {
  primary: { background: 'linear-gradient(180deg, #6b72e3 0%, #565dcf 100%)', color: '#fff', border: '1px solid rgba(255,255,255,0.10)', borderRadius: 9, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.20), 0 1px 2px rgba(0,0,0,0.45), 0 6px 18px -6px rgba(87,94,207,0.65)', letterSpacing: '-0.005em' },
  ghost: { background: 'linear-gradient(180deg, rgba(255,255,255,0.055), rgba(255,255,255,0.025))', color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 9, padding: '9px 16px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 2px rgba(0,0,0,0.35)' },
  danger: { background: 'linear-gradient(180deg, rgba(239,68,68,0.16), rgba(239,68,68,0.09))', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 9, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 1px 2px rgba(0,0,0,0.35)' },
  icon: { background: 'transparent', color: C.muted, border: 'none', borderRadius: 7, width: 28, height: 28, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
}

export function initials(name = '') {
  return name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}
