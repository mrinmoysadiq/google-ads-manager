// Shared look + vocab for the Google Ads module.

import { C as BASE } from '../../facebook/shared/fbUi'
export { selectStyles, inputStyle, labelStyle, btn, TAGS, tagStyle, tagName } from '../../facebook/shared/fbUi'

// Same Notion-style light theme as the Meta module.
export const C = { ...BASE, google: '#4285F4' }

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account', short: 'Account', color: '#df5452', fields: [] },
  { value: 'Campaign', short: 'Campaign', color: '#529cca', fields: ['campaign_name'] },
  { value: 'Ad group', short: 'Ad group', color: '#9d68d3', fields: ['campaign_name', 'ad_group_name'] },
  { value: 'Ad / asset', short: 'Ad / asset', color: '#ca9849', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
  { value: 'Keyword', short: 'Keyword', color: '#529e72', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_group_name', 'ad_name'] }

// Google campaign types. PMax uses asset groups instead of ad groups.
export const CAMPAIGN_TYPES = [
  { value: 'Search', short: 'Search', color: '#4285F4' },
  { value: 'Performance Max', short: 'PMax', color: '#9d68d3' },
  { value: 'Demand Gen', short: 'Demand Gen', color: '#d15796' },
  { value: 'Display', short: 'Display', color: '#34A853' },
  { value: 'Video', short: 'Video', color: '#EA4335' },
  { value: 'Shopping', short: 'Shopping', color: '#FBBC05' },
  { value: 'App', short: 'App', color: '#529e72' },
]
export const campaignTypeMeta = (value) => CAMPAIGN_TYPES.find(t => t.value === value) || { value, short: value || '—', color: C.muted }
export const isPmax = (type) => type === 'Performance Max'

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#529e72', numeric: true },
  { value: 'Bidding / Target', icon: '⇡', color: '#d15796', numeric: true },
  { value: 'Keywords', icon: '#', color: '#529cca' },
  { value: 'Negative keywords', icon: '⊘', color: '#df5452' },
  { value: 'Search terms', icon: '⌕', color: '#529cca' },
  { value: 'Ads & assets', icon: '▣', color: '#ca9849' },
  { value: 'Audiences', icon: '◎', color: '#9d68d3' },
  { value: 'Locations & schedule', icon: '◷', color: '#c77d48' },
  { value: 'Devices', icon: '▯', color: '#529e72' },
  { value: 'Conversion tracking', icon: '◆', color: '#529e72' },
  { value: 'Landing page', icon: '⌂', color: '#529cca' },
  { value: 'Campaign settings', icon: '⚙', color: '#529cca' },
  { value: 'Pause / enable', icon: '❚❚', color: '#a6a5a1' },
  { value: 'Other', icon: '…', color: '#a6a5a1' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#2383e2', '#4285F4', '#529e72', '#ca9849', '#df5452', '#d15796', '#529e72', '#9d68d3', '#c77d48', '#a6a5a1']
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

export function initials(name = '') {
  return name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
}
