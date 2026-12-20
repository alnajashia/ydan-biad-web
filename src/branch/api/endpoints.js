import { api, qs } from './client';

// ---------- auth ----------
export const authApi = {
  login: (phone, password) => api('/login', { method: 'POST', body: { phone, password }, auth: false }),
  logout: () => api('/logout', { method: 'POST' }),
  me: () => api('/user'),
  forgotPassword: (phone) => api('/auth/forgot-password', { method: 'POST', body: { phone }, auth: false }),
  // Backend contract: POST /api/auth/reset-password
  // { phone, code, new_password, new_password_confirmation }.
  resetPassword: (phone, code, password, password_confirmation) =>
    api('/auth/reset-password', {
      method: 'POST',
      body: { phone, code, new_password: password, new_password_confirmation: password_confirmation },
      auth: false,
    }),
  // Backend contract: POST /api/me/password
  // { current_password, new_password, new_password_confirmation }.
  changePassword: (current_password, password, password_confirmation) =>
    api('/me/password', {
      method: 'POST',
      body: { current_password, new_password: password, new_password_confirmation: password_confirmation },
    }),
};

// ---------- employees (manager: own branch only; delete is admin-only) ----------
// Creation is ONE merged form (user account + employee profile): the
// manager enters human fields only — name, phone, password, identity,
// job — and the backend creates the account in his own branch. No raw
// user/job ids are ever shown or typed.
export const employeesApi = {
  list: (page = 1, perPage = 100) => api(`/employees${qs({ page, per_page: perPage })}`),
  get: (id) => api(`/employees/${id}`),
  create: (payload) => api('/branch-manager/employees', payload instanceof FormData ? { method: 'POST', form: payload } : { method: 'POST', body: payload }),
  availableUsers: () => api('/branch-manager/available-users'),
  createExisting: (body) => api('/branch-manager/employees/existing', { method: 'POST', body }),
  update: (id, form) => api(`/branch-manager/employees/${id}`, { method: 'POST', form }),
  jobs: () => api('/branch-manager/jobs'),
  myProfile: () => api('/employee/profile'),
  branchProfile: () => api('/branch-manager/branch-profile'),
};

// ---------- trips ----------
// NOTE: GET /trips is unscoped server-side (any staff role lists every
// trip); the UI filters to trips touching the user's own branch, and all
// mutations are branch-checked server-side (TripAuthorizer).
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
  // depart returns { trip, otp_code } — the one trip OTP, shown to the
  // manager here and sent to the driver in a notification.
  depart: (id) => api(`/trips/${id}/depart`, { method: 'POST' }),
  // arrive requires the same trip OTP: { code } (6 digits).
  arrive: (id, code) => api(`/trips/${id}/arrive`, { method: 'POST', body: { code } }),
  // Source-branch handover: employee / warehouse keeper only (the branch
  // manager is NOT a handover party — backend rule).
  verifyDriverHandover: (id, code) =>
    api(`/trips/${id}/verify-driver-handover`, { method: 'POST', body: { code } }),
  cancel: (id) => api(`/trips/${id}/cancel`, { method: 'POST' }),
};

// ---------- branch schedules (manager: own branch only) ----------
export const schedulesApi = {
  holidays: (branchId) => api(`/holidays${qs({ branch_id: branchId, per_page: 100 })}`),
  createHoliday: (body) => api('/holidays', { method: 'POST', body }),
  removeHoliday: (id) => api(`/holidays/${id}`, { method: 'DELETE' }),
  // Always returns the full 7-day week (weekday 0–6), defaults filling
  // missing rows: Saturday–Thursday open 08:00–16:00, Friday closed.
  workingDays: (branchId) => api(`/working-days${qs({ branch_id: branchId })}`),
  upsertWorkingDay: (body) => api('/working-days', { method: 'POST', body }),
  availableDates: (branchId, days = 14) =>
    api(`/branches/${branchId}/available-dates${qs({ days })}`),
};

// ---------- employee console ----------
export const employeeApi = {
  searchShipments: (params = {}) => api(`/employee/shipments/search${qs({ per_page: 25, ...params })}`),
  shipment: (id) => api(`/employee/shipments/${id}`),
  // Step 1 of 2: creates a PENDING transfer; stays at_source_branch
  // (warehouse_state stays not_transferred) until the warehouse keeper
  // confirms it. A second pending transfer for the same shipment is a 422.
  transferToWarehouse: (id) => api(`/employee/shipments/${id}/transfer-to-warehouse`, { method: 'POST' }),
  bulkTransferToWarehouse: (shipmentIds) =>
    api('/employee/shipments/transfer-to-warehouse', { method: 'POST', body: { shipment_ids: shipmentIds } }),
  createShipment: (body) => api('/employee/shipments', { method: 'POST', body }),
  // The customer's pickup code, verified at the branch (one code
  // end-to-end: pickup → branch handover). Role: employee only.
  // actualWeight (kg) is optional server-side: when sent, the price is
  // calculated from it at receipt; when omitted, a weight the courier
  // already recorded is kept, otherwise weight/price stay unknown
  // (لم يوزن بعد / لم يحسب بعد) until weighed.
  verifyBranchHandover: (shipmentId, code, actualWeight = null) =>
    api(`/shipments/${shipmentId}/verify-branch-handover`, {
      method: 'POST',
      body: actualWeight == null ? { code } : { code, actual_weight: actualWeight },
    }),
  // Standalone actual-weight entry/correction at the branch (kg,
  // 0.01–50000); the price is calculated from it. Pre-departure only
  // (awaiting_pickup / to_source_branch / at_source_branch) and it
  // never assigns the sender branch.
  recordActualWeight: (shipmentId, actualWeight) =>
    api(`/shipments/${shipmentId}/actual-weight`, {
      method: 'POST', body: { actual_weight: actualWeight },
    }),
};

// ---------- courier assignment (admin / employee / branch manager) ----------
// Pickup: only while `awaiting_pickup` (still with the sender).
// Delivery: only while `at_destination_branch`.
// Reassignment is allowed while still in the eligible state. There is no
// unassign endpoint in the backend.
export const courierAssignmentApi = {
  assignPickup: (shipmentId, userId) =>
    api(`/shipments/${shipmentId}/assign-pickup-courier`, { method: 'POST', body: { user_id: userId } }),
  assignDelivery: (shipmentId, userId) =>
    api(`/shipments/${shipmentId}/assign-delivery-courier`, { method: 'POST', body: { user_id: userId } }),
};

// ---------- rosters (branch manager) ----------
// Human pickers only: assignment forms choose couriers/drivers/vehicles
// by name — raw account/vehicle ids are never shown or typed.
export const rostersApi = {
  // GET /api/branch-manager/couriers → { couriers: [{ id, full_name, phone }] }
  couriers: () => api('/branch-manager/couriers'),
  // GET /api/branch-manager/drivers → { drivers: [{ id, full_name, phone,
  //   vehicles: [{ id, type, model, plate_number, status }] }] }
  drivers: () => api('/branch-manager/drivers'),
};

// ---------- pickup queue (branch manager) ----------
// Shipments awaiting a pickup courier that this manager's branch may
// claim (pickup district = branch district, or its city when the
// district has no branch). First manager to assign takes the shipment.
export const pickupQueueApi = {
  // Backend contract: GET /api/branch/pickup-queue → { shipments: [...] }
  list: () => api(`/branch/pickup-queue${qs({ per_page: 100 })}`),
  // courier_id is the agreed contract; user_id is sent too because the
  // existing assign endpoints validate that name.
  assign: (shipmentId, courierId) =>
    api(`/shipments/${shipmentId}/assign-pickup-courier`, {
      method: 'POST',
      body: { courier_id: courierId, user_id: courierId },
    }),
};

// ---------- pickup tracking (branch manager) ----------
// Shipments assigned to this branch's couriers, in pickup/delivery
// progress and delivered — the manager follows courier progress here.
export const pickupTrackingApi = {
  // Backend contract: GET /api/branch-manager/pickup-tracking → { shipments: [...] }
  list: () => api(`/branch-manager/pickup-tracking${qs({ per_page: 100 })}`),
};

// ---------- customers (for the in-branch shipment form; admin/employee only) ----------
export const customersApi = {
  list: (page = 1, perPage = 100) => api(`/customers${qs({ page, per_page: perPage })}`),
};

// ---------- shared ----------
export const notificationsApi = {
  list: (page = 1, perPage = 20) => api(`/notifications${qs({ page, per_page: perPage })}`),
  markRead: (id) => api(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => api('/notifications/read-all', { method: 'POST' }),
};

// Reference data (public customer-reference endpoints; no auth needed).
export const referenceApi = {
  cities: () => api('/customer/reference/cities', { auth: false }),
  branches: () => api('/customer/reference/branches', { auth: false }),
  prices: () => api('/customer/reference/prices', { auth: false }),
  parcelTypes: () => api('/customer/reference/parcel-types', { auth: false }),
};
