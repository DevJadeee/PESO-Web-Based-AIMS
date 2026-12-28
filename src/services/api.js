const API_BASE = import.meta.env.VITE_API_URL || ''
export const SERVER_WEB_URL = import.meta.env.VITE_API_URL || ''

// Principle 1 - Professional Coding Standards and Practices: centralizes HTTP request logic and validates responses in one place to keep the client consistent and maintainable.
async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    },
    ...options,
  });
      break;
    } catch (err) {
      if (attempt === 2) throw new Error('Connection to the PESO server was interrupted while uploading. Please try again.');
      await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
    }
  }
  if (!response.ok) {
    let msg = `Request failed: ${response.status}`
    try {
      const errJson = await response.json()
      if (errJson?.message) msg = errJson.message
    } catch {}
    throw new Error(msg)
  }
  return response.json()
}

export const api = {
  get: request,
  login: async (credentials) => {
    const csrf = await request('/api/csrf-token')
    return request('/login', {
      method: 'POST',
      body: JSON.stringify({ ...credentials, _token: csrf.token }),
    })
  },
  logout: () => request('/logout', { method: 'POST' }),
  sendRegistrationCode:(p)=>request("/api/auth/register/send-code",{method:"POST",body:JSON.stringify(p)}),requestPasswordReset: (email) => request('/api/auth/forgot-password/request', { method: 'POST', body: JSON.stringify({ email }) }),
  confirmPasswordReset: (payload) => request('/api/auth/forgot-password/reset', { method: 'POST', body: JSON.stringify(payload) }),
  submitApplication: (payload) => request('/applicant/register', { method: 'POST', body: payload }),
  applicant: {
    dashboard: () => request('/api/applicant/dashboard'),
    matchJobs: () => request('/api/applicant/job-matches'),
    register: (payload) => request('/api/applicant/register-account', { method: 'POST', body: JSON.stringify(payload) }),
    scanResume: (payload) => request('/api/applicant/resume/scan', { method: 'POST', body: payload }),
    confirmResume: (payload) => request('/api/applicant/resume/confirm', { method: 'POST', body: JSON.stringify(payload) }),
    removeResume: () => request('/api/applicant/resume', { method: 'DELETE' }),
    updateProfile: (payload) => request('/api/applicant/profile', { method: 'PUT', body: JSON.stringify(payload) }),
    updateSettings: (payload) => request('/api/applicant/settings', { method: 'PUT', body: JSON.stringify(payload) }),
    changePassword: (payload) => request('/api/applicant/password', { method: 'POST', body: JSON.stringify(payload) }),
    uploadPhoto: (formData) => request('/api/applicant/profile/photo', { method: 'POST', body: formData }),
    removePhoto: () => request('/api/applicant/profile/photo', { method: 'DELETE' }),
    saveCapstone: (payload) => request('/api/applicant/capstone', { method: 'POST', body: JSON.stringify(payload) }),
    submitApplication: (payload) => request('/api/applicant/applications', { method: 'POST', body: JSON.stringify(payload) }),
    submitProgramApplication: (payload) => request('/api/applicant/program-applications', { method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload) }),
    resubmitApplication: (id, payload) => request('/api/applicant/applications/' + id + '/resubmit', { method: 'PUT', body: JSON.stringify(payload) }),
    reportJob: (id, payload) => request(`/api/applicant/jobs/${id}/report`, { method: 'POST', body: JSON.stringify(payload) }),
  },
  employer: {
    profile: () => request('/api/employer/profile'),
    updateProfile: (payload) => request('/api/employer/profile', { method: 'PUT', body: JSON.stringify(payload) }),
    updateSecurity: (payload) => request('/api/employer/settings/security', { method: 'PATCH', body: JSON.stringify(payload) }),
    publicProfile: ({ email = '', name = '' }) => request('/api/employers/public?email=' + encodeURIComponent(email) + '&name=' + encodeURIComponent(name)),
    register: (payload) => request('/api/employer/register-account', { method: 'POST', body: JSON.stringify(payload) }),
    jobs: () => request('/api/employer/jobs'),
    candidates: () => request('/api/employer/candidates'),
    createJob: (payload) => request('/api/employer/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  },
  adminJobs: {
    list: () => request('/api/admin/jobs'),
    approve: (id) => request(`/api/admin/jobs/${id}/approve`, { method: 'PATCH' }),
    reject: (id) => request(`/api/admin/jobs/${id}/reject`, { method: 'PATCH' }),
    update: (id, data) => request(`/api/admin/jobs/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id) => request(`/api/admin/jobs/${id}`, { method: 'DELETE' }),
    restore: (id) => request(`/api/admin/jobs/${id}/restore`, { method: 'POST' }),
    permanentDelete: (id) => request(`/api/admin/jobs/${id}/permanent`, { method: 'DELETE' }),
  },
  notifications: {
    list: () => request('/api/notifications'),
    markRead: (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    markAllRead: function(){ return request('/api/notifications/read-all', { method: 'PATCH' }) }, deleteOne: function(id){ return request('/api/notifications/' + id, { method: 'DELETE' }) }, deleteBulk: function(ids){ return request('/api/notifications/delete-bulk', { method: 'POST', body: JSON.stringify({ ids }) }) },
  },
  programs: () => request('/api/programs'),
  csrfToken: () => request('/api/csrf-token'),
  dashboard: () => request('/api/admin/dashboard'),
  applicants: (params = {}) => request(`/api/admin/applicants?${new URLSearchParams(params)}`),
  admin: {
    applications: (code, params = {}) =>
      request(`/api/admin/programs/${code}/applications?${new URLSearchParams(params)}`),
    application: (id) => request(`/api/admin/applications/${id}`),
    updateApplication: (id, payload) =>
      request(`/api/admin/applications/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    updateStatus: (id, payload) =>
      request(`/api/admin/applications/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    deleteApplication: (id) => request(`/api/admin/applications/${id}`, { method: 'DELETE' }),
    applicant: (id) => request(`/api/admin/applicants/${id}`),
    updateApplicant: (id, payload) =>
      request(`/api/admin/applicants/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    deleteApplicant: (id) => request(`/api/admin/applicants/${id}`, { method: 'DELETE' }),
    reports: (params = {}) => request(`/api/admin/reports?${new URLSearchParams(params)}`),
    settings: () => request('/api/admin/settings'),
    approveEmployer: (id) => request(`/api/admin/employers/${id}/approve`, { method: 'PATCH' }),
    suspendEmployer: (id) => request(`/api/admin/employers/${id}/suspend`, { method: 'PATCH' }),
    activateEmployer: (id) => request(`/api/admin/employers/${id}/activate`, { method: 'PATCH' }),
    updateEmployer: (id, data) => request(`/api/admin/employers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    deleteEmployer: (id) => request(`/api/admin/employers/${id}`, { method: 'DELETE' }),
    rejectEmployer: (id) => request(`/api/admin/employers/${id}/reject`, { method: 'PATCH' }),
    qr: () => request('/api/admin/qr'),
    createUser: (payload) =>
      request('/api/admin/settings/users', { method: 'POST', body: JSON.stringify(payload) }),
  },
  geography: {
    regions: () => request('/api/geography/regions?country=Philippines'),
    provinces: (regionId) => request(`/api/geography/provinces?region_id=${regionId}`),
    cities: (provinceId) =>
      request(`/api/geography/cities-municipalities?province_id=${provinceId}`),
    barangays: (cityId) => request(`/api/geography/barangays?city_municipality_id=${cityId}`),
  },
}
