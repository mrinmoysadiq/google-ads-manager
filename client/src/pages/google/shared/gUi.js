// Shared look + vocab for the Google Ads module.

import { C as BASE } from '../../facebook/shared/fbUi'
export { selectStyles, inputStyle, labelStyle, btn, TAGS, tagStyle, tagName } from '../../facebook/shared/fbUi'

// Same Notion-style light theme as the Meta module.
export const C = { ...BASE, google: '#4285F4' }

// Change levels, from broadest to narrowest. `fields` = which name inputs make sense at that level.
export const LEVELS = [
  { value: 'Account', short: 'Account', color: '#d44c47', fields: [] },
  { value: 'Campaign', short: 'Campaign', color: '#337ea9', fields: ['campaign_name'] },
  { value: 'Ad group', short: 'Ad group', color: '#9065b0', fields: ['campaign_name', 'ad_group_name'] },
  { value: 'Ad / asset', short: 'Ad / asset', color: '#cb912f', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
  { value: 'Keyword', short: 'Keyword', color: '#448361', fields: ['campaign_name', 'ad_group_name', 'ad_name'] },
]
export const levelMeta = (value) =>
  LEVELS.find(l => l.value === value) || { value, short: value || '—', color: C.muted, fields: ['campaign_name', 'ad_group_name', 'ad_name'] }

// Google campaign types. PMax uses asset groups instead of ad groups.
export const CAMPAIGN_TYPES = [
  { value: 'Search', short: 'Search', color: '#4285F4' },
  { value: 'Performance Max', short: 'PMax', color: '#9065b0' },
  { value: 'Demand Gen', short: 'Demand Gen', color: '#c14c8a' },
  { value: 'Display', short: 'Display', color: '#34A853' },
  { value: 'Video', short: 'Video', color: '#EA4335' },
  { value: 'Shopping', short: 'Shopping', color: '#FBBC05' },
  { value: 'App', short: 'App', color: '#448361' },
]
export const campaignTypeMeta = (value) => CAMPAIGN_TYPES.find(t => t.value === value) || { value, short: value || '—', color: C.muted }
export const isPmax = (type) => type === 'Performance Max'

export const CHANGE_TYPES = [
  { value: 'Budget', icon: '$', color: '#448361', numeric: true },
  { value: 'Bidding / Target', icon: '⇡', color: '#c14c8a', numeric: true },
  { value: 'Keywords', icon: '#', color: '#337ea9' },
  { value: 'Negative keywords', icon: '⊘', color: '#d44c47' },
  { value: 'Search terms', icon: '⌕', color: '#337ea9' },
  { value: 'Ads & assets', icon: '▣', color: '#cb912f' },
  { value: 'Audiences', icon: '◎', color: '#9065b0' },
  { value: 'Locations & schedule', icon: '◷', color: '#d9730d' },
  { value: 'Devices', icon: '▯', color: '#448361' },
  { value: 'Conversion tracking', icon: '◆', color: '#448361' },
  { value: 'Landing page', icon: '⌂', color: '#337ea9' },
  { value: 'Campaign settings', icon: '⚙', color: '#337ea9' },
  { value: 'Pause / enable', icon: '❚❚', color: '#787774' },
  { value: 'Other', icon: '…', color: '#787774' },
]
export const typeMeta = (value) => CHANGE_TYPES.find(t => t.value === value) || { value, icon: '…', color: C.muted }

export const FOLDER_COLORS = ['#2383e2', '#4285F4', '#448361', '#cb912f', '#d44c47', '#c14c8a', '#448361', '#9065b0', '#d9730d', '#787774']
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
