import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { fbApi } from './fbApi'

// Folders + ad accounts, kept in sync after quick-adds anywhere in the module.
export function useFbDirectory({ all = false } = {}) {
  const [folders, setFolders] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const [f, a] = await Promise.all([fbApi.folders(), fbApi.accounts(all ? { all: '1' } : undefined)])
      setFolders(f)
      setAccounts(a)
    } catch {
      toast.error('Failed to load clients')
    } finally {
      setLoading(false)
    }
  }, [all])

  useEffect(() => { refresh() }, [refresh])

  // Optimistic local inserts so a freshly created item can be selected immediately
  const addAccount = useCallback((acct) => {
    setAccounts(prev => [...prev.filter(a => a.id !== acct.id), acct].sort((x, y) => x.name.localeCompare(y.name)))
    if (acct.folder_id) setFolders(prev => prev.map(f => f.id === acct.folder_id ? { ...f, account_count: (f.account_count || 0) + 1 } : f))
  }, [])
  const addFolder = useCallback((folder) => {
    setFolders(prev => [...prev.filter(f => f.id !== folder.id), { account_count: 0, ...folder }])
  }, [])

  return { folders, accounts, loading, refresh, addAccount, addFolder, setAccounts, setFolders }
}
