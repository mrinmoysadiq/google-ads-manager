import api from '../../../utils/api'

// All Google Ads module calls go through here.
export const gApi = {
  // directory
  folders: () => api.get('/google/folders').then(r => r.data),
  createFolder: (data) => api.post('/google/folders', data).then(r => r.data),
  updateFolder: (id, data) => api.patch(`/google/folders/${id}`, data).then(r => r.data),
  deleteFolder: (id) => api.delete(`/google/folders/${id}`).then(r => r.data),

  accounts: (params) => api.get('/google/accounts', { params }).then(r => r.data),
  createAccount: (data) => api.post('/google/accounts', data).then(r => r.data),
  updateAccount: (id, data) => api.patch(`/google/accounts/${id}`, data).then(r => r.data),
  moveAccounts: (ids, folder_id) => api.post('/google/accounts/move', { ids, folder_id }).then(r => r.data),

  buyers: () => api.get('/google/people').then(r => r.data),

  // change log
  changes: (params) => api.get('/google/change-log', { params }).then(r => r.data),
  changeStats: (params) => api.get('/google/change-log/stats', { params }).then(r => r.data),
  changeAccountCounts: (params) => api.get('/google/change-log/account-counts', { params }).then(r => r.data),
  changeSuggestions: (ad_account) => api.get('/google/change-log/suggestions', { params: { ad_account } }).then(r => r.data),
  hideSavedName: (data) => api.post('/google/saved-names/hide', data).then(r => r.data),
  createChange: (data) => api.post('/google/change-log', data).then(r => r.data),
  updateChange: (id, data) => api.patch(`/google/change-log/${id}`, data).then(r => r.data),
  deleteChange: (id) => api.delete(`/google/change-log/${id}`).then(r => r.data),
  // action items
  actions: (params) => api.get('/google/action-items', { params }).then(r => r.data),
  createAction: (data) => api.post('/google/action-items', data).then(r => r.data),
  updateAction: (id, data) => api.patch(`/google/action-items/${id}`, data).then(r => r.data),
  // `why` is only used when closing without a change (the change carries its own Why).
  completeAction: (id, change, why) => api.post(`/google/action-items/${id}/complete`, { change, why }).then(r => r.data),
  deleteAction: (id) => api.delete(`/google/action-items/${id}`).then(r => r.data),

  exportChanges: (params) => api.get('/google/change-log/export', { params, responseType: 'blob' }),
}

export const apiError = (err, fallback) => err?.response?.data?.error || fallback
