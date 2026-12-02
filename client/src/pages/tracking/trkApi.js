import api from '../../utils/api'

// All calls of the daily tracking check go through here.
export const trkApi = {
  settings: () => api.get('/tracking/settings').then(r => r.data),
  updateSettings: (data) => api.patch('/tracking/settings', data).then(r => r.data),

  accounts: () => api.get('/tracking/accounts').then(r => r.data),
  clients: () => api.get('/tracking/clients').then(r => r.data),
  createClient: (data) => api.post('/tracking/clients', data).then(r => r.data),
  createClients: (clients) => api.post('/tracking/clients', { clients }).then(r => r.data),
  updateClient: (id, data) => api.patch(`/tracking/clients/${id}`, data).then(r => r.data),
  deleteClient: (id) => api.delete(`/tracking/clients/${id}`).then(r => r.data),

  steps: () => api.get('/tracking/steps').then(r => r.data),
  createStep: (data) => api.post('/tracking/steps', data).then(r => r.data),
  updateStep: (id, data) => api.patch(`/tracking/steps/${id}`, data).then(r => r.data),
  reorderSteps: (ids) => api.post('/tracking/steps/reorder', { ids }).then(r => r.data),
  deleteStep: (id) => api.delete(`/tracking/steps/${id}`).then(r => r.data),

  day: (date) => api.get('/tracking/day', { params: { date } }).then(r => r.data),
  saveCheck: (data) => api.put('/tracking/checks', data).then(r => r.data),
  deleteCheck: (id) => api.delete(`/tracking/checks/${id}`).then(r => r.data),
  cleanup: (data) => api.post('/tracking/cleanup', data).then(r => r.data),

  issues: (status = 'open') => api.get('/tracking/issues', { params: { status } }).then(r => r.data),
  setInformed: (id, informed = true) => api.patch(`/tracking/issues/${id}/informed`, { informed }).then(r => r.data),
  fixIssue: (id, data) => api.post(`/tracking/issues/${id}/fix`, data).then(r => r.data),

  history: (from, to) => api.get('/tracking/history', { params: { from, to } }).then(r => r.data),
}
