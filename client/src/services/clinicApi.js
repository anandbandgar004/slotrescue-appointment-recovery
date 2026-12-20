import api from './api';

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  me: () => api.get('/auth/me'),
  updateMe: (payload) => api.patch('/auth/me', payload),
};

export const serviceApi = {
  list: (includeInactive = false) =>
    api.get('/services', { params: includeInactive ? { includeInactive: true } : {} }),
  create: (payload) => api.post('/services', payload),
  update: (id, payload) => api.patch(`/services/${id}`, payload),
};

export const slotApi = {
  list: (params) => api.get('/slots', { params }),
  generate: (payload) => api.post('/slots/generate', payload),
  update: (id, payload) => api.patch(`/slots/${id}`, payload),
  remove: (id) => api.delete(`/slots/${id}`),
};

export const appointmentApi = {
  book: (slotId) => api.post('/appointments', { slotId }),
  myList: (params) => api.get('/appointments/my', { params }),
  adminList: (params) => api.get('/appointments', { params }),
  cancel: (id, reason = '') => api.post(`/appointments/${id}/cancel`, { reason }),
};

export const waitlistApi = {
  join: (payload) => api.post('/waitlist', payload),
  myList: (params) => api.get('/waitlist/my', { params }),
  cancel: (id) => api.delete(`/waitlist/${id}`),
  adminList: (params) => api.get('/waitlist', { params }),
};

export const offerApi = {
  myList: (params) => api.get('/offers/my', { params }),
  accept: (id) => api.post(`/offers/${id}/accept`),
  decline: (id) => api.post(`/offers/${id}/decline`),
  adminList: (params) => api.get('/offers', { params }),
};

export const notificationApi = {
  myList: (params) => api.get('/notifications/my', { params }),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
};

export const adminApi = {
  analytics: () => api.get('/admin/analytics'),
  activityLogs: (params) => api.get('/admin/activity-logs', { params }),
};
