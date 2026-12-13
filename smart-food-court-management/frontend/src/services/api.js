const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export function getAuthToken() {
  return localStorage.getItem('sfc_token');
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('sfc_token', token);
  } else {
    localStorage.removeItem('sfc_token');
  }
}

export async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({
    success: false,
    message: `Request failed with status ${response.status}`,
  }));

  if (!response.ok) {
    const error = new Error(payload.message || 'API request failed');
    error.status = response.status;
    error.data = payload.errors || payload.data;
    throw error;
  }

  return payload;
}

export const authApi = {
  login: (body) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  getProfile: () => apiRequest('/auth/profile'),
  updateProfile: (body) => apiRequest('/auth/profile', { method: 'PUT', body: JSON.stringify(body) }),
};

export const publicApi = {
  listVendors: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/vendors${qs ? `?${qs}` : ''}`);
  },
  getVendor: (id) => apiRequest(`/vendors/${id}`),
  listCategories: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/categories${qs ? `?${qs}` : ''}`);
  },
  listMenu: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/menu${qs ? `?${qs}` : ''}`);
  },
  getMenuItem: (id) => apiRequest(`/menu/${id}`),
};

export const cartApi = {
  getCart: () => apiRequest('/cart'),
  addItem: (body) => apiRequest('/cart', { method: 'POST', body: JSON.stringify(body) }),
  updateItem: (id, body) => apiRequest(`/cart/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  removeItem: (id) => apiRequest(`/cart/${id}`, { method: 'DELETE' }),
  clearCart: () => apiRequest('/cart', { method: 'DELETE' }),
};

export const orderApi = {
  placeOrder: (body, idempotencyKey) =>
    apiRequest('/orders', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      body: JSON.stringify(body),
    }),
  listOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/orders${qs ? `?${qs}` : ''}`);
  },
  getOrder: (id) => apiRequest(`/orders/${id}`),
  getInvoice: (id) => apiRequest(`/orders/${id}/invoice`),
  updateStatus: (id, body) => apiRequest(`/orders/${id}/status`, { method: 'PUT', body: JSON.stringify(body) }),
};

export const vendorApi = {
  getDashboard: () => apiRequest('/vendor/dashboard'),
  getOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/vendor/orders${qs ? `?${qs}` : ''}`);
  },
  getMenu: () => apiRequest('/vendor/menu'),
  getReports: (days = 30) => apiRequest(`/vendor/reports?days=${days}`),
  updateVendorProfile: (id, body) => apiRequest(`/vendors/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  createMenuItem: (body) => apiRequest('/menu', { method: 'POST', body: JSON.stringify(body) }),
  updateMenuItem: (id, body) => apiRequest(`/menu/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteMenuItem: (id) => apiRequest(`/menu/${id}`, { method: 'DELETE' }),
  uploadImage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return apiRequest('/menu/upload-image', { method: 'POST', body: formData });
  },
};

export const kitchenApi = {
  getOrders: (view = 'active') => apiRequest(`/kitchen/orders?view=${view}`),
  claimOrder: (id) => apiRequest(`/kitchen/orders/${id}/claim`, { method: 'PUT' }),
  updateStatus: (id, body) => apiRequest(`/kitchen/orders/${id}/status`, { method: 'PUT', body: JSON.stringify(body) }),
};

export const adminApi = {
  getDashboard: () => apiRequest('/admin/dashboard'),
  listUsers: (role = '') => apiRequest(`/admin/users${role ? `?role=${role}` : ''}`),
  toggleUserStatus: (id, is_active) =>
    apiRequest(`/admin/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ is_active }) }),
  listVendors: () => apiRequest('/admin/vendors'),
  approveVendor: (id, approval_status, reason = '') =>
    apiRequest(`/admin/vendors/${id}/approve`, {
      method: 'PUT',
      body: JSON.stringify({ approval_status, reason }),
    }),
  blockVendor: (id, block = true, reason = '') =>
    apiRequest(`/admin/vendors/${id}/block`, { method: 'PUT', body: JSON.stringify({ block, reason }) }),
  listKitchenStaff: () => apiRequest('/admin/kitchen-staff'),
  createKitchenStaff: (body) => apiRequest('/admin/kitchen-staff', { method: 'POST', body: JSON.stringify(body) }),
  updateKitchenStaff: (id, body) =>
    apiRequest(`/admin/kitchen-staff/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  listCategories: () => apiRequest('/categories?include_inactive=true'),
  createCategory: (body) => apiRequest('/categories', { method: 'POST', body: JSON.stringify(body) }),
  updateCategory: (id, body) => apiRequest(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCategory: (id) => apiRequest(`/categories/${id}`, { method: 'DELETE' }),
  listOrders: () => apiRequest('/admin/orders'),
  listPayments: () => apiRequest('/admin/payments'),
  getReports: (days = 30) => apiRequest(`/admin/reports?days=${days}`),
  getAuditLogs: () => apiRequest('/admin/audit-logs'),
};

export const notificationApi = {
  list: () => apiRequest('/notifications'),
  markRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'PUT' }),
  markAllRead: () => apiRequest('/notifications/read-all', { method: 'PUT' }),
};
