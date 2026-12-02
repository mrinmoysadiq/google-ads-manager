import { useCallback, useRef, useState } from 'react'
import { gApi } from './gApi'

/*
  Campaign / ad group / ad names saved per client account (gads_saved_names).
  useSavedNames() → { items(account), refresh(account), hide(account, kind, name) }
  A saved campaign also carries its campaign type.
*/
export { nameOptions } from '../../facebook/shared/NameCombo'

export function useSavedNames() {
  const [cache, setCache] = useState({})
  const pending = useRef(new Set())

  const load = useCallback(account => {
    if (!account || pending.current.has(account)) return
    pending.current.add(account)
    gApi.changeSuggestions(account)
      .then(s => setCache(c => ({ ...c, [account]: s.items || [] })))
      .catch(() => {})
      .finally(() => pending.current.delete(account))
  }, [])

  const items = useCallback(account => {
    if (!account) return []
    if (!(account in cache)) { Promise.resolve().then(() => load(account)); return [] }
    return cache[account]
  }, [cache, load])

  const refresh = useCallback(account => { if (account) load(account) }, [load])

  const hide = useCallback(async (account, kind, name) => {
    setCache(c => ({ ...c, [account]: (c[account] || []).filter(i => !(i.kind === kind && i.name === name)) }))
    try { await gApi.hideSavedName({ ad_account: account, kind, name }) } catch { load(account) }
  }, [load])

  return { items, refresh, hide }
}

export const NAME_KIND = { campaign_name: 'campaign', ad_group_name: 'ad_group', ad_name: 'ad' }
export const PARENT_OF = { campaign_name: null, ad_group_name: 'campaign_name', ad_name: 'ad_group_name' }

// What picking a known name fills in: its campaign type, the campaign above an ad group,
// or the ad group (and campaign) above an ad / keyword.
export function parentsFor(items, key, value) {
  if (!value) return {}
  const hit = items.find(i => i.kind === NAME_KIND[key] && i.name === value)
  if (!hit) return {}
  const typeOf = campaign => items.find(i => i.kind === 'campaign' && i.name === campaign)?.campaign_type
  const withType = campaign => { const t = typeOf(campaign); return t ? { campaign_type: t } : {} }
  if (key === 'campaign_name') return hit.campaign_type ? { campaign_type: hit.campaign_type } : {}
  if (!hit.parent) return {}
  if (key === 'ad_group_name') return { campaign_name: hit.parent, ...withType(hit.parent) }
  const group = items.find(i => i.kind === 'ad_group' && i.name === hit.parent)
  return { ad_group_name: hit.parent, ...(group?.parent ? { campaign_name: group.parent, ...withType(group.parent) } : {}) }
}
