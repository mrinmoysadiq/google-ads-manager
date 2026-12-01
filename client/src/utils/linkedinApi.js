import axios from 'axios'
import { getToken } from './auth'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use(config => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Leads
export const getLinkedInLeads = (params) => api.get('/linkedin/leads', { params }).then(r => r.data)
export const createLinkedInLead = (data) => api.post('/linkedin/leads', data).then(r => r.data)
export const getLinkedInLead = (id) => api.get(`/linkedin/leads/${id}`).then(r => r.data)
export const updateLinkedInLead = (id, data) => api.patch(`/linkedin/leads/${id}`, data).then(r => r.data)
export const deleteLinkedInLead = (id) => api.delete(`/linkedin/leads/${id}`).then(r => r.data)
export const getLinkedInTrash = () => api.get('/linkedin/trash').then(r => r.data)
export const restoreLinkedInTrashLead = (id) => api.post(`/linkedin/trash/restore/${id}`).then(r => r.data)
export const permanentDeleteLinkedInLead = (id) => api.delete(`/linkedin/trash/permanent/${id}`).then(r => r.data)
export const checkLinkedInDuplicate = (params) => api.get('/linkedin/leads/duplicate-check', { params }).then(r => r.data)
export const getLinkedInDuplicateLeads = () => api.get('/linkedin/leads/duplicates').then(r => r.data)

// Engagements
export const getEngagements = (leadId) => api.get(`/linkedin/leads/${leadId}/engagements`).then(r => r.data)
export const createEngagement = (leadId, data) => api.post(`/linkedin/leads/${leadId}/engagements`, data).then(r => r.data)
export const deleteEngagement = (leadId, id) => api.delete(`/linkedin/leads/${leadId}/engagements/${id}`).then(r => r.data)

// Follow-ups
export const getFollowups = (leadId) => api.get(`/linkedin/leads/${leadId}/followups`).then(r => r.data)
export const upsertFollowup = (leadId, stageKey, data) => api.put(`/linkedin/leads/${leadId}/followups/${encodeURIComponent(stageKey)}`, data).then(r => r.data)
export const toggleFollowupSeen = (leadId, stageKey, isSeen) => api.patch(`/linkedin/leads/${leadId}/followups/${encodeURIComponent(stageKey)}/seen`, { is_seen: isSeen }).then(r => r.data)

// Replies
export const getReplies = (leadId) => api.get(`/linkedin/leads/${leadId}/replies`).then(r => r.data)
export const createReply = (leadId, data) => api.post(`/linkedin/leads/${leadId}/replies`, data).then(r => r.data)
export const deleteReply = (leadId, id) => api.delete(`/linkedin/leads/${leadId}/replies/${id}`).then(r => r.data)

// Lead magnets
export const getLeadMagnets = (leadId) => api.get(`/linkedin/leads/${leadId}/magnets`).then(r => r.data)
export const createLeadMagnet = (leadId, data) => api.post(`/linkedin/leads/${leadId}/magnets`, data).then(r => r.data)
export const deleteLeadMagnet = (leadId, id) => api.delete(`/linkedin/leads/${leadId}/magnets/${id}`).then(r => r.data)

// Comments
export const getComments = (leadId) => api.get(`/linkedin/leads/${leadId}/comments`).then(r => r.data)
export const createComment = (leadId, data) => api.post(`/linkedin/leads/${leadId}/comments`, data).then(r => r.data)
export const markCommentsRead = (leadId) => api.patch(`/linkedin/leads/${leadId}/comments/mark-read`).then(r => r.data)
export const toggleCommentRead = (leadId, id, isRead) => api.patch(`/linkedin/leads/${leadId}/comments/${id}/read`, { is_read: isRead }).then(r => r.data)
export const deleteComment = (leadId, id) => api.delete(`/linkedin/leads/${leadId}/comments/${id}`).then(r => r.data)

// Daily checklist
export const getLinkedInChecklist = (params) => api.get('/linkedin/checklist', { params }).then(r => r.data)

// Dashboard
export const getLinkedInDashboard = (params) => api.get('/linkedin/dashboard', { params }).then(r => r.data)
export const getStaleEngagementLeads = (params) => api.get('/linkedin/stale-engagement', { params }).then(r => r.data)
export const getLinkedInActivity = (params) => api.get('/linkedin/activity', { params }).then(r => r.data)
export const getLinkedInActivityLeads = (params) => api.get('/linkedin/activity/leads', { params }).then(r => r.data)

// Dashboard Cards
export const getLinkedInDashboardCards = () => api.get('/linkedin/dashboard/cards').then(r => r.data)
export const createLinkedInDashboardCard = (data) => api.post('/linkedin/dashboard/cards', data).then(r => r.data)
export const updateLinkedInDashboardCard = (id, data) => api.patch(`/linkedin/dashboard/cards/${id}`, data).then(r => r.data)
export const deleteLinkedInDashboardCard = (id) => api.delete(`/linkedin/dashboard/cards/${id}`).then(r => r.data)

// Pipeline Stages
export const getLinkedInPipelineStages = () => api.get('/linkedin/pipeline-stages').then(r => r.data)
export const createLinkedInPipelineStage = (data) => api.post('/linkedin/pipeline-stages', data).then(r => r.data)
export const updateLinkedInPipelineStage = (id, data) => api.patch(`/linkedin/pipeline-stages/${id}`, data).then(r => r.data)
export const deleteLinkedInPipelineStage = (id) => api.delete(`/linkedin/pipeline-stages/${id}`).then(r => r.data)

// Settings
export const getLinkedInSettings = () => api.get('/linkedin/settings').then(r => r.data)
export const updateLinkedInSettings = (data) => api.patch('/linkedin/settings', data).then(r => r.data)
