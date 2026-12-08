// Shared look + vocab for the Meta Ads module.

// Notion-style light theme: white page, warm-grey text, hairline borders, pastel tags.
export const C = {
  page: '#ffffff',
  card: '#ffffff',
  raised: '#f7f7f5',
  panel: '#fbfbfa',
  hover: 'rgba(55,53,47,0.06)',
  text: '#37352f',
  muted: '#787774',
  faint: '#9b9a97',
  border: 'rgba(55,53,47,0.09)',
  borderStrong: 'rgba(55,53,47,0.16)',
  shadow: '0 0 0 transparent', // safe to combine with other shadows
  // Popovers / drawers / modals.
  shadowLg: 'rgba(15,15,15,0.05) 0 0 0 1px, rgba(15,15,15,0.1) 0 3px 6px, rgba(15,15,15,0.2) 0 9px 24px',
  surface: '#ffffff',
  accent: '#2383e2',
  accentSoft: 'rgba(35,131,226,0.1)',
  accentText: '#2383e2',
  meta: '#1877f2',
  success: '#448361',
  warning: '#cb912f',
  danger: '#d44c47',
  serif: 'Lyon-Text, Georgia, ui-serif, "Times New Roman", serif',
}

// Notion tag colours: [text, background]. Use `tagStyle(color)` for pills.
export const TAGS = {
  gray: ['#32302c', '#e3e2e0'], brown: ['#442a1e', '#eee0da'], orange: ['#49290e', '#fadec9'], yellow: ['#402c1b', '#fdecc8'],
  green: ['#1c3829', '#dbeddb'], blue: ['#183347', '#d3e5ef'], purple: ['#412454', '#e8deee'], pink: ['#4c2337', '#f5e0e9'], red: ['#5d1715', '#ffe2dd'],
}
// Map any hex used across the modules to the nearest Notion tag colour.
const TAG_OF = {
  '#448361': 'green', '#d44c47': 'red', '#c4403b': 'red', '#cb912f': 'yellow', '#d9730d': 'orange', '#9065b0': 'purple', '#c14c8a': 'pink',
  '#337ea9': 'blue', '#2383e2': 'blue', '#1877f2': 'blue', '#4285f4': 'blue', '#787774': 'gray', '#9b9a97': 'gray', '#9f6b53': 'brown',
}
export const tagName = color => TAG_OF[String(color || '').toLowerCase()] || 'gray'
export const tagStyle = (color, extra = {}) => {
  const [fg, bg] = TAGS[TAGS[color] ? color : tagName(color)]
  return { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 6px', height: 20, borderRadius: 3, fontSize: 13.5, lineHeight: '20px', color: fg, background: bg, whiteSpace: 'nowrap', ...extra }
}

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account Level', short: 'Account', color: '#d44c47', fields: [] },
  { value: 'Campaign Level', short: 'Campaign', color: '#337ea9', fields: ['campaign_name'] },
  { value: 'Ad Set Level', short: 'Ad set', color: '#9065b0', fields: ['campaign_name', 'ad_set_name'] },
  { value: 'Ad Level', short: 'Ad', color: '#cb912f', fields: ['campaign_name', 'ad_set_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_set_name', 'ad_name'] }

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#448361' },
  { value: 'Ads / Creatives', icon: '▣', color: '#cb912f' },
  { value: 'Audience / Targeting', icon: '◎', color: '#337ea9' },
  { value: 'Bidding / Optimization', icon: '⇡', color: '#c14c8a' },
  { value: 'Campaign Settings', icon: '⚙', color: '#337ea9' },
  { value: 'Ad Set Settings', icon: '⚙', color: '#9065b0' },
  { value: 'Placements', icon: '▦', color: '#448361' },
  { value: 'Schedule', icon: '◷', color: '#d9730d' },
  { value: 'Landing Page', icon: '⌂', color: '#337ea9' },
  { value: 'Other', icon: '…', color: '#787774' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#2383e2', '#1877f2', '#448361', '#cb912f', '#d44c47', '#c14c8a', '#448361', '#9065b0', '#d9730d', '#787774']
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
    backgroundColor: '#ffffff',
    borderColor: error ? 'rgba(212,76,71,0.6)' : state.isFocused ? 'rgba(35,131,226,0.6)' : C.borderStrong,
    boxShadow: state.isFocused ? '0 0 0 2px rgba(35,131,226,0.2)' : 'none',
    '&:hover': { borderColor: state.isFocused ? 'rgba(35,131,226,0.6)' : 'rgba(55,53,47,0.24)' },
    borderRadius: 6,
    minHeight: compact ? 32 : 36,
    fontSize: 14,
    cursor: 'pointer',
  }),
  menu: (base) => ({ ...base, backgroundColor: '#ffffff', border: 'none', borderRadius: 8, overflow: 'hidden', zIndex: 60, boxShadow: C.shadowLg }),
  menuPortal: (base) => ({ ...base, zIndex: 1300 }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 320 }),
  group: (base) => ({ ...base, padding: '4px 0' }),
  groupHeading: (base) => ({ ...base, color: C.faint, fontSize: 12, fontWeight: 500, letterSpacing: 0, textTransform: 'none', padding: '6px 8px 4px', margin: 0 }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isFocused ? C.hover : 'transparent',
    color: C.text,
    fontWeight: state.isSelected ? 500 : 400,
    fontSize: 14,
    borderRadius: 4,
    padding: '6px 8px',
    cursor: 'pointer',
    '&:active': { backgroundColor: 'rgba(55,53,47,0.09)' },
  }),
  singleValue: (base) => ({ ...base, color: C.text }),
  multiValue: (base) => ({ ...base, backgroundColor: '#e3e2e0', borderRadius: 3 }),
  multiValueLabel: (base) => ({ ...base, color: '#32302c' }),
  placeholder: (base) => ({ ...base, color: C.faint }),
  input: (base) => ({ ...base, color: C.text }),
  indicatorSeparator: () => ({ display: 'none' }),
  dropdownIndicator: (base) => ({ ...base, color: C.faint, padding: compact ? 4 : 6 }),
  clearIndicator: (base) => ({ ...base, color: C.faint, padding: compact ? 4 : 6 }),
  noOptionsMessage: (base) => ({ ...base, color: C.muted, fontSize: 14 }),
})

export const inputStyle = (error = false) => ({
  width: '100%',
  boxSizing: 'border-box',
  background: '#ffffff',
  border: `1px solid ${error ? 'rgba(212,76,71,0.6)' : C.borderStrong}`,
  borderRadius: 6,
  padding: '7px 10px',
  boxShadow: 'none',
  color: C.text,
  fontSize: 14,
  lineHeight: 1.5,
  outline: 'none',
  fontFamily: 'inherit',
})

export const labelStyle = { display: 'block', color: C.muted, fontSize: 13, fontWeight: 500, marginBottom: 6 }

// Notion buttons: flat, 6px corners, no gradients.
export const btn = {
  primary: { background: '#2383e2', color: '#fff', border: '1px solid #2383e2', borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'inset 0 -1px 0 rgba(15,15,15,0.1), 0 1px 2px rgba(15,15,15,0.1)' },
  ghost: { background: '#ffffff', color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'none' },
  danger: { background: '#ffffff', color: '#d44c47', border: '1px solid rgba(212,76,71,0.35)', borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'none' },
  icon: { background: 'transparent', color: C.faint, border: 'none', borderRadius: 4, width: 28, height: 28, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
}

export function initials(name = '') {
  return name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}
