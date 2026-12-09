// Shared look + vocab for the Meta Ads module.

// Notion-style dark theme: #191919 page, soft white text, hairline borders, muted tags.
export const C = {
  page: '#191919',
  card: '#202020',
  raised: '#252525',
  panel: '#232323',
  hover: 'rgba(255,255,255,0.055)',
  text: '#e3e2e0',
  muted: '#a6a5a1',
  faint: '#8b8a86',
  border: 'rgba(255,255,255,0.094)',
  borderStrong: 'rgba(255,255,255,0.16)',
  shadow: '0 0 0 transparent', // safe to combine with other shadows
  // Popovers / drawers / modals.
  shadowLg: 'rgba(255,255,255,0.094) 0 0 0 1px, rgba(0,0,0,0.3) 0 3px 6px, rgba(0,0,0,0.5) 0 9px 24px',
  surface: '#252525',
  accent: '#2383e2',
  accentSoft: 'rgba(35,131,226,0.16)',
  accentText: '#529cca',
  meta: '#1877f2',
  success: '#529e72',
  warning: '#ca9849',
  danger: '#df5452',
  serif: 'Lyon-Text, Georgia, ui-serif, "Times New Roman", serif',
}

// Notion dark tag colours: [text, background]. Use `tagStyle(color)` for pills.
const TAG_TEXT = '#e8e7e4'
export const TAGS = {
  gray: [TAG_TEXT, '#373737'], brown: [TAG_TEXT, '#603b2c'], orange: [TAG_TEXT, '#854c1d'], yellow: [TAG_TEXT, '#89632a'],
  green: [TAG_TEXT, '#2b593f'], blue: [TAG_TEXT, '#28456c'], purple: [TAG_TEXT, '#492f64'], pink: [TAG_TEXT, '#69314c'], red: [TAG_TEXT, '#6e3630'],
}
// Map any hex used across the modules (current or stored in the DB from older palettes) to the nearest Notion tag colour.
const TAG_OF = {
  '#448361': 'green', '#529e72': 'green', '#d44c47': 'red', '#df5452': 'red', '#c4403b': 'red', '#e5605b': 'red', '#cb912f': 'yellow', '#ca9849': 'yellow',
  '#d9730d': 'orange', '#c77d48': 'orange', '#9065b0': 'purple', '#9d68d3': 'purple', '#c14c8a': 'pink', '#d15796': 'pink',
  '#337ea9': 'blue', '#529cca': 'blue', '#2383e2': 'blue', '#1877f2': 'blue', '#4285f4': 'blue', '#5f5e5b': 'gray', '#a6a5a1': 'gray',
  '#87857f': 'gray', '#8b8a86': 'gray', '#9f6b53': 'brown', '#ba856f': 'brown',
}
export const tagName = color => TAG_OF[String(color || '').toLowerCase()] || 'gray'
export const tagStyle = (color, extra = {}) => {
  const [fg, bg] = TAGS[TAGS[color] ? color : tagName(color)]
  return { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 6px', height: 20, borderRadius: 3, fontSize: 13.5, lineHeight: '20px', color: fg, background: bg, whiteSpace: 'nowrap', ...extra }
}

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account Level', short: 'Account', color: '#df5452', fields: [] },
  { value: 'Campaign Level', short: 'Campaign', color: '#529cca', fields: ['campaign_name'] },
  { value: 'Ad Set Level', short: 'Ad set', color: '#9d68d3', fields: ['campaign_name', 'ad_set_name'] },
  { value: 'Ad Level', short: 'Ad', color: '#ca9849', fields: ['campaign_name', 'ad_set_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_set_name', 'ad_name'] }

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#529e72' },
  { value: 'Ads / Creatives', icon: '▣', color: '#ca9849' },
  { value: 'Audience / Targeting', icon: '◎', color: '#529cca' },
  { value: 'Bidding / Optimization', icon: '⇡', color: '#d15796' },
  { value: 'Campaign Settings', icon: '⚙', color: '#529cca' },
  { value: 'Ad Set Settings', icon: '⚙', color: '#9d68d3' },
  { value: 'Placements', icon: '▦', color: '#529e72' },
  { value: 'Schedule', icon: '◷', color: '#c77d48' },
  { value: 'Landing Page', icon: '⌂', color: '#529cca' },
  { value: 'Other', icon: '…', color: '#a6a5a1' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#2383e2', '#1877f2', '#529e72', '#ca9849', '#df5452', '#d15796', '#529e72', '#9d68d3', '#c77d48', '#a6a5a1']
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
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderColor: error ? 'rgba(223,84,82,0.6)' : state.isFocused ? 'rgba(35,131,226,0.6)' : C.borderStrong,
    boxShadow: state.isFocused ? '0 0 0 2px rgba(35,131,226,0.2)' : 'none',
    '&:hover': { borderColor: state.isFocused ? 'rgba(35,131,226,0.6)' : 'rgba(255,255,255,0.25)' },
    borderRadius: 6,
    minHeight: compact ? 32 : 36,
    fontSize: 14,
    cursor: 'pointer',
  }),
  menu: (base) => ({ ...base, backgroundColor: C.surface, border: 'none', borderRadius: 8, overflow: 'hidden', zIndex: 60, boxShadow: C.shadowLg }),
  menuPortal: (base) => ({ ...base, zIndex: 1300 }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 320 }),
  group: (base) => ({ ...base, padding: '4px 0' }),
  groupHeading: (base) => ({ ...base, color: C.faint, fontSize: 13, fontWeight: 500, letterSpacing: 0, textTransform: 'none', padding: '6px 8px 4px', margin: 0 }),
  option: (base, state) => ({
    ...base,
    backgroundColor: state.isFocused ? C.hover : 'transparent',
    color: C.text,
    fontWeight: state.isSelected ? 500 : 400,
    fontSize: 14,
    borderRadius: 4,
    padding: '6px 8px',
    cursor: 'pointer',
    '&:active': { backgroundColor: 'rgba(255,255,255,0.094)' },
  }),
  singleValue: (base) => ({ ...base, color: C.text }),
  multiValue: (base) => ({ ...base, backgroundColor: '#373737', borderRadius: 3 }),
  multiValueLabel: (base) => ({ ...base, color: '#e8e7e4' }),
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
  background: 'rgba(255,255,255,0.055)',
  border: `1px solid ${error ? 'rgba(223,84,82,0.6)' : C.borderStrong}`,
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
  primary: { background: '#2383e2', color: '#fff', border: '1px solid #2383e2', borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.3)' },
  ghost: { background: 'transparent', color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'none' },
  danger: { background: 'transparent', color: '#df5452', border: '1px solid rgba(223,84,82,0.4)', borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', boxShadow: 'none' },
  icon: { background: 'transparent', color: C.faint, border: 'none', borderRadius: 4, width: 28, height: 28, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
}

export function initials(name = '') {
  return name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}
