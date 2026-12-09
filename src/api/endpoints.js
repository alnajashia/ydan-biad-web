import { api, qs } from './client';

// ---------- auth ----------
export const authApi = {
  login: (phone, password) => api('/login', { method: 'POST', body: { phone, password }, auth: false }),
  logout: () => api('/logout', { method: 'POST' }),
  me: () => api('/user'),
};

// ---------- admin: users / employees ----------
export const usersApi = {
  list: (page = 1, perPage = 50) => api(`/users${qs({ page, per_page: perPage })}`),
  get: (id) => api(`/users/${id}`),
  create: (formData) => api('/users', { method: 'POST', form: formData }),
  update: (id, body) => api(`/users/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/users/${id}`, { method: 'DELETE' }),
  activate: (id) => api(`/users/${id}/activate`, { method: 'PATCH' }),
  suspend: (id) => api(`/users/${id}/suspend`, { method: 'PATCH' }),
};

export const employeesApi = {
  list: (page = 1, perPage = 100) => api(`/employees${qs({ page, per_page: perPage })}`),
  create: (body) => api('/employees', { method: 'POST', body }),
  update: (id, body) => api(`/employees/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/employees/${id}`, { method: 'DELETE' }),
  myProfile: () => api('/employee/profile'),
};

export const jobsApi = {
  list: (page = 1, perPage = 100) => api(`/jobs${qs({ page, per_page: perPage })}`),
  create: (body) => api('/jobs', { method: 'POST', body }),
  update: (id, body) => api(`/jobs/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/jobs/${id}`, { method: 'DELETE' }),
};

// ---------- admin: locations & pricing ----------
export const locationsApi = {
  branches: (page = 1, perPage = 100) => api(`/branches${qs({ page, per_page: perPage })}`),
  createBranch: (body) => api('/branches', { method: 'POST', body }),
  updateBranch: (id, body) => api(`/branches/${id}`, { method: 'PATCH', body }),
  removeBranch: (id) => api(`/branches/${id}`, { method: 'DELETE' }),
  cities: (page = 1, perPage = 100) => api(`/cities${qs({ page, per_page: perPage })}`),
  createCity: (body) => api('/cities', { method: 'POST', body }),
  updateCity: (id, body) => api(`/cities/${id}`, { method: 'PATCH', body }),
  removeCity: (id) => api(`/cities/${id}`, { method: 'DELETE' }),
  districts: (page = 1, perPage = 100) => api(`/districts${qs({ page, per_page: perPage })}`),
  createDistrict: (body) => api('/districts', { method: 'POST', body }),
  updateDistrict: (id, body) => api(`/districts/${id}`, { method: 'PATCH', body }),
  removeDistrict: (id) => api(`/districts/${id}`, { method: 'DELETE' }),
  prices: (page = 1, perPage = 100) => api(`/prices${qs({ page, per_page: perPage })}`),
  createPrice: (body) => api('/prices', { method: 'POST', body }),
  updatePrice: (id, body) => api(`/prices/${id}`, { method: 'PATCH', body }),
  removePrice: (id) => api(`/prices/${id}`, { method: 'DELETE' }),
};

// ---------- admin: fleet ----------
export const fleetApi = {
  vehicles: (page = 1, perPage = 100) => api(`/vehicles${qs({ page, per_page: perPage })}`),
  createVehicle: (body) => api('/vehicles', { method: 'POST', body }),
  updateVehicle: (id, body) => api(`/vehicles/${id}`, { method: 'PATCH', body }),
  removeVehicle: (id) => api(`/vehicles/${id}`, { method: 'DELETE' }),
  drivers: () => api('/drivers'),
};

// ---------- trips (admin + employee) ----------
export const tripsApi = {
  list: (params = {}) => api(`/trips${qs({ per_page: 25, ...params })}`),
  get: (id) => api(`/trips/${id}`),
  create: (body) => api('/trips', { method: 'POST', body }),
  update: (id, body) => api(`/trips/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/trips/${id}`, { method: 'DELETE' }),
  assignShipment: (tripId, shipmentId) =>
    api(`/trips/${tripId}/shipments`, { method: 'POST', body: { shipment_id: shipmentId } }),
  unassignShipment: (tripId, shipmentId) =>
    api(`/trips/${tripId}/shipments/${shipmentId}`, { method: 'DELETE' }),
  depart: (id) => api(`/trips/${id}/depart`, { method: 'POST' }),
  arrive: (id) => api(`/trips/${id}/arrive`, { method: 'POST' }),
  cancel: (id) => api(`/trips/${id}/cancel`, { method: 'POST' }),
};

// ---------- admin: reports / dashboard ----------
export const reportsApi = {
  dashboard: () => api('/admin/dashboard'),
  branches: () => api('/admin/reports/branches'),
  shipments: (params = {}) => api(`/admin/reports/shipments${qs({ per_page: 25, ...params })}`),
  revenue: (params = {}) => api(`/admin/reports/revenue${qs(params)}`),
};

// ---------- employee console ----------
export const employeeApi = {
  searchShipments: (params = {}) => api(`/employee/shipments/search${qs({ per_page: 25, ...params })}`),
  shipment: (id) => api(`/employee/shipments/${id}`),
  transferToWarehouse: (id) => api(`/employee/shipments/${id}/transfer-to-warehouse`, { method: 'POST' }),
  createShipment: (body) => api('/employee/shipments', { method: 'POST', body }),
  verifyBranchHandover: (shipmentId, code) =>
    api(`/shipments/${shipmentId}/verify-branch-handover`, { method: 'POST', body: { code } }),
};

// ---------- customers (for selects) ----------
export const customersApi = {
  list: (page = 1, perPage = 100) => api(`/customers${qs({ page, per_page: perPage })}`),
};

// ---------- shared ----------
export const notificationsApi = {
  list: (page = 1, perPage = 20) => api(`/notifications${qs({ page, per_page: perPage })}`),
  markRead: (id) => api(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => api('/notifications/read-all', { method: 'POST' }),
};

export const referenceApi = {
  cities: () => api('/customer/reference/cities', { auth: false }),
  branches: () => api('/customer/reference/branches', { auth: false }),
  prices: () => api('/customer/reference/prices', { auth: false }),
  parcelTypes: () => api('/customer/reference/parcel-types', { auth: false }),
};
