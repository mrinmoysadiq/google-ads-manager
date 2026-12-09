import api from '../../../utils/api'

// All Meta Ads module calls go through here.
export const fbApi = {
  // directory
  folders: () => api.get('/facebook/folders').then(r => r.data),
  createFolder: (data) => api.post('/facebook/folders', data).then(r => r.data),
  updateFolder: (id, data) => api.patch(`/facebook/folders/${id}`, data).then(r => r.data),
  deleteFolder: (id) => api.delete(`/facebook/folders/${id}`).then(r => r.data),

  accounts: (params) => api.get('/facebook/ad-accounts', { params }).then(r => r.data),
  createAccount: (data) => api.post('/facebook/ad-accounts', data).then(r => r.data),
  updateAccount: (id, data) => api.patch(`/facebook/ad-accounts/${id}`, data).then(r => r.data),
  moveAccounts: (ids, folder_id) => api.post('/facebook/ad-accounts/move', { ids, folder_id }).then(r => r.data),

  buyers: () => api.get('/facebook/media-buyers').then(r => r.data),

  // change log
  changes: (params) => api.get('/facebook/change-log', { params }).then(r => r.data),
  changeStats: (params) => api.get('/facebook/change-log/stats', { params }).then(r => r.data),
  changeAccountCounts: (params) => api.get('/facebook/change-log/account-counts', { params }).then(r => r.data),
  changeSuggestions: (ad_account) => api.get('/facebook/change-log/suggestions', { params: { ad_account } }).then(r => r.data),
  saveName: (data) => api.post('/facebook/saved-names', data).then(r => r.data),
  hideSavedName: (data) => api.post('/facebook/saved-names/hide', data).then(r => r.data),
  createChange: (data) => api.post('/facebook/change-log', data).then(r => r.data),
  updateChange: (id, data) => api.patch(`/facebook/change-log/${id}`, data).then(r => r.data),
  deleteChange: (id) => api.delete(`/facebook/change-log/${id}`).then(r => r.data),
  // action items
  actions: (params) => api.get('/facebook/action-items', { params }).then(r => r.data),
  createAction: (data) => api.post('/facebook/action-items', data).then(r => r.data),
  updateAction: (id, data) => api.patch(`/facebook/action-items/${id}`, data).then(r => r.data),
  // `why` is only used when closing without a change (the change carries its own Why).
  completeAction: (id, change, why) => api.post(`/facebook/action-items/${id}/complete`, { change, why }).then(r => r.data),
  deleteAction: (id) => api.delete(`/facebook/action-items/${id}`).then(r => r.data),

  exportChanges: (params) => api.get('/facebook/change-log/export', { params, responseType: 'blob' }),
}

export const apiError = (err, fallback) => err?.response?.data?.error || fallback
