import axios from 'axios'

const rawApiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '')
const defaultBaseURL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`

const api = axios.create({
  baseURL: defaultBaseURL,
  timeout: 60000,
  withCredentials: false,
})

// Request interceptor – attach token & handle dynamic local IP for mobile browsers
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('pm_token')
    if (token) config.headers.Authorization = `Bearer ${token}`

    // Only route through local Next.js /api rewrite when accessing a dev backend over LAN/Wi-Fi IP
    const hostname = window.location.hostname
    const isLanIp = /^(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(hostname)
    const isLocalBase = !config.baseURL || config.baseURL.includes('localhost') || config.baseURL.includes('127.0.0.1')
    if (isLanIp && isLocalBase) {
      config.baseURL = '/api'
    }
  }
  return config
})

// Response interceptor – handle auth errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status
    if (status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('pm_token')
      localStorage.removeItem('pm_user')
      window.location.href = '/auth/login'
    }
    return Promise.reject(error?.response?.data || error)
  }
)

export default api

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data: any) => api.post('/auth/register', data),
  login: (email: string, password: string) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (access_token: string, password: string) => api.post('/auth/reset-password', { access_token, password }),
  updateProfile: (data: any) => api.patch('/users/me', data),
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboardApi = {
  get: () => api.get('/dashboard'),
}

// ─── Projects ─────────────────────────────────────────────────────────────────
export const projectsApi = {
  list: (params?: any) => api.get('/projects', { params }),
  get: (id: string) => api.get(`/projects/${id}`),
  create: (data: any) => api.post('/projects', data),
  update: (id: string, data: any) => api.patch(`/projects/${id}`, data),
  delete: (id: string) => api.delete(`/projects/${id}`),
  stats: (id: string) => api.get(`/projects/${id}/stats`),
  logTime: (id: string, data: any) => api.post(`/projects/${id}/time`, data),
  updateMembers: (id: string, members: any[]) => api.post(`/projects/${id}/members`, { members }),
}

// ─── Meetings ─────────────────────────────────────────────────────────────────
export const meetingsApi = {
  list: (params?: any) => api.get('/meetings', { params }),
  get: (id: string) => api.get(`/meetings/${id}`),
  create: (data: any) => api.post('/meetings', data),
  update: (id: string, data: any) => api.patch(`/meetings/${id}`, data),
  delete: (id: string) => api.delete(`/meetings/${id}`),
}

// ─── Tasks ────────────────────────────────────────────────────────────────────
export const tasksApi = {
  list: (params?: any) => api.get('/tasks', { params }),
  get: (id: string) => api.get(`/tasks/${id}`),
  create: (data: any) => api.post('/tasks', data),
  update: (id: string, data: any) => api.patch(`/tasks/${id}`, data),
  bulkUpdate: (updates: any[]) => api.patch('/tasks/bulk-update', { updates }),
  delete: (id: string) => api.delete(`/tasks/${id}`),
  addComment: (id: string, data: any) => api.post(`/tasks/${id}/comments`, data),
  logTime: (id: string, data: any) => api.post(`/tasks/${id}/time`, data),
}

// ─── Invoices ─────────────────────────────────────────────────────────────────
export const invoicesApi = {
  list: (params?: any) => api.get('/invoices', { params }),
  get: (id: string) => api.get(`/invoices/${id}`),
  create: (data: any) => api.post('/invoices', data),
  update: (id: string, data: any) => api.patch(`/invoices/${id}`, data),
  send: (id: string) => api.post(`/invoices/${id}/send`),
  delete: (id: string) => api.delete(`/invoices/${id}`),
}

// ─── Payments ─────────────────────────────────────────────────────────────────
export const paymentsApi = {
  list: (params?: any) => api.get('/payments', { params }),
  create: (data: any) => api.post('/payments', data),
  verify: (id: string) => api.patch(`/payments/${id}/verify`),
  processDummyPayment: (data: any) => api.post('/payments/dummy/process', data),
}

// ─── Teams ────────────────────────────────────────────────────────────────────
export const teamsApi = {
  list: (params?: any) => api.get('/teams', { params }),
  get: (id: string) => api.get(`/teams/${id}`),
  create: (data: any) => api.post('/teams', data),
  update: (id: string, data: any) => api.patch(`/teams/${id}`, data),
  delete: (id: string) => api.delete(`/teams/${id}`),
}

// ─── Clients ──────────────────────────────────────────────────────────────────
export const clientsApi = {
  list: (params?: any) => api.get('/clients', { params }),
  listWithBudgets: () => api.get('/clients/with-budgets'),
  get: (id: string) => api.get(`/clients/${id}`),
  create: (data: any) => api.post('/clients', data),
  update: (id: string, data: any) => api.patch(`/clients/${id}`, data),
  delete: (id: string) => api.delete(`/clients/${id}`),
}

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersApi = {
  list: (params?: any) => api.get('/users', { params }),
  update: (id: string, data: any) => api.patch(`/users/${id}`, data),
  listMembers: () => api.get('/users/members'),
}

// ─── Files ────────────────────────────────────────────────────────────────────
export const filesApi = {
  list: (params?: any) => api.get('/files', { params }),
  upload: (file: File, entityType?: string, entityId?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (entityType) form.append('entity_type', entityType)
    if (entityId) form.append('entity_id', entityId)
    return api.post('/files/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  delete: (id: string) => api.delete(`/files/${id}`),
}

// ─── Chat ─────────────────────────────────────────────────────────────────────
export const chatApi = {
  getRooms: () => api.get('/chat/rooms'),
  getUsers: () => api.get('/chat/users'),
  getMessages: (roomId: string, params?: any) => api.get(`/chat/rooms/${roomId}/messages`, { params }),
  sendMessage: (roomId: string, data: any) => api.post(`/chat/rooms/${roomId}/messages`, data),
  createRoom: (data: any) => api.post('/chat/rooms', data),
}

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsApi = {
  list: (params?: any) => api.get('/notifications', { params }),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
}

// ─── Analytics ────────────────────────────────────────────────────────────────
export const analyticsApi = {
  revenue: (params?: any) => api.get('/analytics/revenue', { params }),
  projects: () => api.get('/analytics/projects'),
  team: () => api.get('/analytics/team'),
}

// ─── AI ───────────────────────────────────────────────────────────────────────
export const aiApi = {
  chat: (message: string, context?: any) => api.post('/ai/chat', { message, context }),
  generateProposal: (data: any) => api.post('/ai/generate-proposal', data),
  taskSuggestions: (data: any) => api.post('/ai/task-suggestions', data),
}

// ─── HR ───────────────────────────────────────────────────────────────────────
export const hrApi = {
  createEmployee: (data: any) => api.post('/hr/employees', data),
  listEmployees: (params?: any) => api.get('/hr/employees', { params }),
  getEmployee: (id: string) => api.get(`/hr/employees/${id}`),
  updateRole: (id: string, data: { role: string; department?: string }) =>
    api.patch(`/hr/employees/${id}/role`, data),
  updateSalary: (id: string, salary: number) =>
    api.patch(`/hr/employees/${id}/salary`, { salary }),
  updateStatus: (id: string, is_active: boolean) =>
    api.patch(`/hr/employees/${id}/status`, { is_active }),
  getDepartments: () => api.get('/hr/departments'),
  deleteEmployee: (id: string) => api.delete(`/hr/employees/${id}`),
}

// ─── Payslips ─────────────────────────────────────────────────────────────────
export const payslipsApi = {
  list: (params?: any) => api.get('/payslips', { params }),
  get: (id: string) => api.get(`/payslips/${id}`),
  create: (data: any) => api.post('/payslips', data),
  update: (id: string, data: any) => api.patch(`/payslips/${id}`, data),
  approve: (id: string) => api.patch(`/payslips/${id}/approve`),
  markPaid: (id: string, data: any) => api.patch(`/payslips/${id}/mark-paid`, data),
  delete: (id: string) => api.delete(`/payslips/${id}`),
}
