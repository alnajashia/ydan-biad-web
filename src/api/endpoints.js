import { api, qs } from './client';

// ---------- auth ----------
export const authApi = {
  login: (phone, password) => api('/login', { method: 'POST', body: { phone, password }, auth: false }),
  logout: () => api('/logout', { method: 'POST' }),
  me: () => api('/user'),
  forgotPassword: (phone) => api('/auth/forgot-password', { method: 'POST', body: { phone }, auth: false }),
  resetPassword: (phone, code, new_password, new_password_confirmation) =>
    api('/auth/reset-password', { method: 'POST', body: { phone, code, new_password, new_password_confirmation }, auth: false }),
  changePassword: (current_password, new_password, new_password_confirmation) =>
    api('/me/password', { method: 'POST', body: { current_password, new_password, new_password_confirmation } }),
};

// ---------- admin: users / employees ----------
export const usersApi = {
  // Optional server-side filters ({ role, status, search }): the
  // admin «العملاء» page lists role=customer across every page.
  // No filters = the full account list (employees account picker).
  list: (page = 1, perPage = 50, filters = {}) => api(`/users${qs({ page, per_page: perPage, ...filters })}`),
  get: (id) => api(`/users/${id}`),
  create: (payload) => api('/users', payload instanceof FormData ? { method: 'POST', form: payload } : { method: 'POST', body: payload }),
  update: (id, body) => api(`/users/${id}`, { method: 'PATCH', body }),
  // Multipart update (identity image replacement): PHP does not parse
  // multipart bodies on PATCH, so this posts with _method spoofing.
  updateForm: (id, formData) => {
    formData.append('_method', 'PATCH');
    return api(`/users/${id}`, { method: 'POST', form: formData });
  },
  remove: (id) => api(`/users/${id}`, { method: 'DELETE' }),
  // «حماية هذا المستخدم» on/off through its dedicated endpoint, so
  // an eligible admin (explicit permissions.manage grant) can also
  // stop protection on a protected account whose other fields stay
  // locked. Never sent by anyone else — the option is absent for them.
  setProtection: (id, isProtected) => api(`/users/${id}/protection`, { method: 'PATCH', body: { is_protected: !!isProtected } }),
  activate: (id) => api(`/users/${id}/activate`, { method: 'PATCH' }),
  suspend: (id) => api(`/users/${id}/suspend`, { method: 'PATCH' }),
};

export const employeesApi = {
  list: (page = 1, perPage = 100) => api(`/employees${qs({ page, per_page: perPage })}`),
  create: (body) => api('/employees', { method: 'POST', body }),
  createWithAccount: (payload) => api('/admin/employees/with-account', payload instanceof FormData ? { method: 'POST', form: payload } : { method: 'POST', body: payload }),
  update: (id, body) => api(`/employees/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/employees/${id}`, { method: 'DELETE' }),
};

export const jobsApi = {
  list: (page = 1, perPage = 100) => api(`/jobs${qs({ page, per_page: perPage })}`),
  create: (body) => api('/jobs', { method: 'POST', body }),
  update: (id, body) => api(`/jobs/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/jobs/${id}`, { method: 'DELETE' }),
};

// ---------- admin: permissions (role defaults + per-employee overrides) ----------
// Catalog: [{code, label_ar, group}] + role defaults; per-user overrides
// are {code: true|false|null} where null returns to the role default.
export const permissionsApi = {
  catalog: () => api('/admin/permissions'),
  forUser: (id) => api(`/admin/users/${id}/permissions`),
  saveForUser: (id, overrides) => api(`/admin/users/${id}/permissions`, { method: 'PUT', body: { overrides } }),
  forJob: (id) => api(`/admin/jobs/${id}/permissions`),
  saveForJob: (id, overrides) => api(`/admin/jobs/${id}/permissions`, { method: 'PUT', body: { overrides } }),
  forRole: (role) => api(`/admin/roles/${role}/permissions`),
  saveForRole: (role, permissions) => api(`/admin/roles/${role}/permissions`, { method: 'PUT', body: { permissions } }),
  // Never cached: a fresh explicit deny must hide UI at once.
  mine: () => api('/me/permissions', { noCache: true }),
};

// ---------- admin: locations & pricing ----------
export const locationsApi = {
  branches: (page = 1, perPage = 100) => api(`/branches${qs({ page, per_page: perPage })}`),
  createBranch: (body) => api('/branches', { method: 'POST', body }),
  updateBranch: (id, body) => api(`/branches/${id}`, { method: 'PATCH', body }),
  removeBranch: (id) => api(`/branches/${id}`, { method: 'DELETE' }),
  // Per-branch shipment permissions matrix:
  // PATCH /api/admin/branches/{id}/shipment-permissions
  // { shipment_permissions: { view: [scopes], create: [scopes],
  //   edit: [scopes], delete: [scopes] } }
  // with each scope one of all|branch|warehouse|district|city.
  updateBranchShipmentPermissions: (id, shipmentPermissions) =>
    api(`/admin/branches/${id}/shipment-permissions`, { method: 'PATCH', body: { shipment_permissions: shipmentPermissions } }),
  cities: (page = 1, perPage = 100) => api(`/cities${qs({ page, per_page: perPage })}`),
  createCity: (body) => api('/cities', { method: 'POST', body }),
  updateCity: (id, body) => api(`/cities/${id}`, { method: 'PATCH', body }),
  removeCity: (id) => api(`/cities/${id}`, { method: 'DELETE' }),
  districts: (page = 1, perPage = 100, cityId = null) => api(`/districts${qs({ page, per_page: perPage, city_id: cityId })}`),
  createDistrict: (body) => api('/districts', { method: 'POST', body }),
  updateDistrict: (id, body) => api(`/districts/${id}`, { method: 'PATCH', body }),
  removeDistrict: (id) => api(`/districts/${id}`, { method: 'DELETE' }),
  prices: (page = 1, perPage = 100) => api(`/prices${qs({ page, per_page: perPage })}`),
  createPrice: (body) => api('/prices', { method: 'POST', body }),
  updatePrice: (id, body) => api(`/prices/${id}`, { method: 'PATCH', body }),
  removePrice: (id) => api(`/prices/${id}`, { method: 'DELETE' }),
};

// Users/employees are capped at 100 rows/page server-side and the
// users list includes customers, newest first — matching an employee
// against only the first page made older staff render as
// «مستخدم غير معروف» once accounts passed 100 (2026-12-22). Employee
// rows carry their own embedded user, so display never needs this;
// these helpers exist only for pickers that must offer every account.
async function fetchAllPages(listFn) {
  const all = [];
  let page = 1;
  for (;;) {
    const res = await listFn(page, 100);
    const items = res.data || [];
    all.push(...items);
    if (items.length < 100 || all.length >= (res.meta?.total ?? all.length)) break;
    page += 1;
  }
  return { data: all, meta: { total: all.length } };
}

export const fetchAllUsers = () => fetchAllPages(usersApi.list);
export const fetchAllEmployees = () => fetchAllPages(employeesApi.list);
export const fetchAllBranches = () => fetchAllPages(locationsApi.branches);
// Same first-page trap for the job/branch pickers and filters on the
// Employees page: «مدير نظام» must be offered/filterable even if the
// jobs or branches list ever grows past one page.
export const fetchAllJobs = () => fetchAllPages(jobsApi.list);
export const fetchAllCities = () => fetchAllPages(locationsApi.cities);

// Districts are capped at 100 rows/page server-side (333 rows total),
// so any display that needs names from any city must page through
// them all instead of filtering the first page client-side.
export async function fetchAllDistricts() {
  const all = [];
  let page = 1;
  for (;;) {
    const res = await locationsApi.districts(page, 100);
    const items = res.data || [];
    all.push(...items);
    if (items.length < 100 || all.length >= (res.meta?.total ?? all.length)) break;
    page += 1;
  }
  return { data: all, meta: { total: all.length } };
}

// ---------- admin: fleet ----------
export const fleetApi = {
  vehicles: (page = 1, perPage = 100) => api(`/vehicles${qs({ page, per_page: perPage })}`),
  createVehicle: (body) => api('/vehicles', { method: 'POST', body }),
  updateVehicle: (id, body) => api(`/vehicles/${id}`, { method: 'PATCH', body }),
  removeVehicle: (id) => api(`/vehicles/${id}`, { method: 'DELETE' }),
  vehicleTypes: () => api('/admin/vehicle-types'),
  createVehicleType: (body) => api('/admin/vehicle-types', { method: 'POST', body }),
  removeVehicleType: (id) => api(`/admin/vehicle-types/${id}`, { method: 'DELETE' }),
  drivers: () => api('/drivers'),
};

// ---------- admin: parcel types catalog + requests ----------
export const parcelTypesApi = {
  list: () => api('/admin/parcel-types'),
  create: (body) => api('/admin/parcel-types', { method: 'POST', body }),
  update: (id, body) => api(`/admin/parcel-types/${id}`, { method: 'PUT', body }),
  remove: (id) => api(`/admin/parcel-types/${id}`, { method: 'DELETE' }),
};

export const parcelTypeRequestsApi = {
  list: (params = {}) => api(`/admin/parcel-types/requests${qs({ per_page: 25, ...params })}`),
  approve: (id) => api(`/admin/parcel-types/requests/${id}/approve`, { method: 'POST' }),
  reject: (id) => api(`/admin/parcel-types/requests/${id}/reject`, { method: 'POST' }),
};

// ---------- admin: branch schedules (holidays + working days) ----------
export const holidaysApi = {
  list: (params = {}) => api(`/holidays${qs({ per_page: 100, ...params })}`),
  create: (body) => api('/holidays', { method: 'POST', body }),
  remove: (id) => api(`/holidays/${id}`, { method: 'DELETE' }),
};

export const workingDaysApi = {
  // branch_id is required: the backend answers 422 without one.
  list: (branchId) => api(`/working-days${qs({ branch_id: branchId })}`),
  // Upsert one weekday for a branch.
  save: (body) => api('/working-days', { method: 'POST', body }),
};

// ---------- admin: shipment status actions ----------
// cancel/hold: any non-terminal status; resume: on_hold only and
// uncancel: cancelled only (both restore the stored previous status).
export const adminShipmentsApi = {
  // Actual-weight entry/correction (kg, 0.01–50000); price calculated
  // from it. Pre-departure only; never assigns the sender branch.
  recordActualWeight: (id, actualWeight) =>
    api(`/shipments/${id}/actual-weight`, { method: 'POST', body: { actual_weight: actualWeight } }),
  cancel: (id) => api(`/admin/shipments/${id}/cancel`, { method: 'POST' }),
  hold: (id) => api(`/admin/shipments/${id}/hold`, { method: 'POST' }),
  resume: (id) => api(`/admin/shipments/${id}/resume`, { method: 'POST' }),
  uncancel: (id) => api(`/admin/shipments/${id}/uncancel`, { method: 'POST' }),
};

// ---------- trips (admin) ----------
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
  arrive: (id, code) => api(`/trips/${id}/arrive`, { method: 'POST', body: { code } }),
  cancel: (id) => api(`/trips/${id}/cancel`, { method: 'POST' }),
};

// ---------- admin: reports / dashboard ----------
export const reportsApi = {
  dashboard: () => api('/admin/dashboard'),
  branches: () => api('/admin/reports/branches'),
  shipments: (params = {}) => api(`/admin/reports/shipments${qs({ per_page: 25, ...params })}`),
  revenue: (params = {}) => api(`/admin/reports/revenue${qs(params)}`),
};

// ---------- customers (admin-managed customer profiles: the address
// fields of a customer user live here, not on /users) ----------
export const customersApi = {
  list: (page = 1, perPage = 100) => api(`/customers${qs({ page, per_page: perPage })}`),
  get: (id) => api(`/customers/${id}`),
  create: (body) => api('/customers', { method: 'POST', body }),
  update: (id, body) => api(`/customers/${id}`, { method: 'PATCH', body }),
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

// ---------- admin: Android SMS Gateway ("يد بيد SMS Sender") ----------
export const smsGatewayApi = {
  settings: (options = {}) => api('/admin/sms-gateway/settings', options),
  live: () => api('/admin/sms-gateway/live', { noCache: true }),
  updateSettings: (body) => api('/admin/sms-gateway/settings', { method: 'PATCH', body }),
  messages: (params = {}, options = {}) => api(`/admin/sms-gateway/messages${qs(params)}`, options),
  sendTest: (body) => api('/admin/sms-gateway/test', { method: 'POST', body }),
  retry: (id) => api(`/admin/sms-gateway/messages/${id}/retry`, { method: 'POST' }),
  devices: (options = {}) => api('/admin/sms-gateway/devices', options),
  createDevice: (body) => api('/admin/sms-gateway/devices', { method: 'POST', body }),
  updateDevice: (id, body) => api(`/admin/sms-gateway/devices/${id}`, { method: 'PATCH', body }),
  deleteDevice: (id) => api(`/admin/sms-gateway/devices/${id}`, { method: 'DELETE' }),
  approveDevice: (id) => api(`/admin/sms-gateway/devices/${id}/approve`, { method: 'POST' }),
  revokeDevice: (id) => api(`/admin/sms-gateway/devices/${id}/revoke`, { method: 'POST' }),
  sendDeviceTest: (id, body) => api(`/admin/sms-gateway/devices/${id}/test`, { method: 'POST', body }),
};
