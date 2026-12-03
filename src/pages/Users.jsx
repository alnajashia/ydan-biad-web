import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { usersApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Pagination, Select, Spinner, optionsFrom } from '../components/ui';
import { GENDERS, IDENTITY_TYPES, ROLES, USER_STATUSES, fmtDate, label, statusBadgeClass } from '../utils/labels';

export default function Users() {
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => usersApi.list(page, 50), [page]);
  const { items, meta } = pageOf(list.data);

  // The backend users index has no server-side filters, so role/status/text
  // filters are applied to the loaded page client-side.
  const visible = useMemo(() => items.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    if (search && !`${u.full_name} ${u.phone}`.includes(search)) return false;
    return true;
  }), [items, roleFilter, statusFilter, search]);

  const act = async (fn, okMsg) => {
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      list.reload();
    } catch (err) {
      setActionError(err);
    }
  };

  return (
    <div>
      <h1 className="page-title">المستخدمون</h1>
      <div className="page-sub">إدارة حسابات كل الأدوار: عملاء، موظفون، موصّلون، سائقون، ومدراء</div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div className="toolbar">
        <Field label="بحث بالاسم أو الهاتف">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث…" />
        </Field>
        <Field label="الدور">
          <Select name="role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} placeholder="كل الأدوار" options={optionsFrom(ROLES)} />
        </Field>
        <Field label="الحالة">
          <Select name="status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="كل الحالات" options={optionsFrom(USER_STATUSES)} />
        </Field>
        <button className="btn primary" onClick={() => setShowCreate(true)}>+ مستخدم جديد</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && visible.length === 0 && <Empty text="لا يوجد مستخدمون مطابقون" />}
        {visible.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr><th>الاسم</th><th>الهاتف</th><th>الدور</th><th>الحالة</th><th>الهوية</th><th>أُنشئ</th><th>إجراءات</th></tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{u.phone}</td>
                    <td>{label(ROLES, u.role)}</td>
                    <td><span className={`badge ${statusBadgeClass(u.status)}`}>{label(USER_STATUSES, u.status)}</span></td>
                    <td>{label(IDENTITY_TYPES, u.identity_type)} — {u.identity_number}</td>
                    <td>{fmtDate(u.created_at)}</td>
                    <td>
                      <div className="btn-row">
                        <button className="btn small" onClick={() => setEditUser(u)}>تعديل</button>
                        {u.status !== 'active'
                          ? <button className="btn small teal" onClick={() => act(() => usersApi.activate(u.id), `تم تفعيل حساب ${u.full_name}`)}>تفعيل</button>
                          : <button className="btn small danger" onClick={() => act(() => usersApi.suspend(u.id), `تم إيقاف حساب ${u.full_name}`)}>إيقاف</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>

      {showCreate && (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onDone={() => { setShowCreate(false); setNotice('تم إنشاء المستخدم بنجاح'); list.reload(); }}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          onClose={() => setEditUser(null)}
          onDone={() => { setEditUser(null); setNotice('تم تحديث المستخدم بنجاح'); list.reload(); }}
        />
      )}
    </div>
  );
}

function CreateUserModal({ onClose, onDone }) {
  const [form, setForm] = useState({
    full_name: '', phone: '', password: '', password_confirmation: '',
    gender: 'male', status: 'active', role: 'customer',
    identity_type: 'national_id', identity_number: '', identity_expiry_date: '',
  });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
      return;
    }
    setBusy(true);
    setError(null);
    setErrors(null);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (k !== 'password_confirmation' && v !== '') fd.append(k, v); });
    if (front) fd.append('identity_front_image', front);
    if (back) fd.append('identity_back_image', back);
    try {
      await usersApi.create(fd);
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="مستخدم جديد" onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="الاسم الكامل" name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} required /></Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} required /></Field>
          <Field label="كلمة المرور" name="password" errors={errors}><input name="password" type="password" value={form.password} onChange={set('password')} required /></Field>
          <Field label="تأكيد كلمة المرور" name="password_confirmation" errors={errors}><input name="password_confirmation" type="password" value={form.password_confirmation} onChange={set('password_confirmation')} required /></Field>
          <Field label="الدور" name="role" errors={errors}>
            <Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES)} />
          </Field>
          <Field label="الحالة" name="status" errors={errors}>
            <Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES)} />
          </Field>
          <Field label="الجنس" name="gender" errors={errors}>
            <Select name="gender" value={form.gender} onChange={set('gender')} options={optionsFrom(GENDERS)} />
          </Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}>
            <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES)} />
          </Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required /></Field>
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}><input name="identity_expiry_date" type="date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required /></Field>
          <Field label="صورة الهوية (الوجه الأمامي)" name="identity_front_image" errors={errors}>
            <input name="identity_front_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFront(e.target.files[0] || null)} required />
          </Field>
          <Field label="صورة الهوية (الوجه الخلفي)" name="identity_back_image" errors={errors}>
            <input name="identity_back_image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setBack(e.target.files[0] || null)} required />
          </Field>
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الإنشاء…' : 'إنشاء المستخدم'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

function EditUserModal({ user, onClose, onDone }) {
  const [form, setForm] = useState({
    full_name: user.full_name || '', phone: user.phone || '', password: '',
    gender: user.gender || 'male', status: user.status || 'active', role: user.role || 'customer',
    identity_type: user.identity_type || 'national_id', identity_number: user.identity_number || '',
    identity_expiry_date: user.identity_expiry_date || '',
  });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors(null);
    const body = { ...form };
    if (!body.password) delete body.password;
    try {
      await usersApi.update(user.id, body);
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`تعديل: ${user.full_name}`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="الاسم الكامل" name="full_name" errors={errors}><input name="full_name" value={form.full_name} onChange={set('full_name')} /></Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}><input name="phone" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="كلمة مرور جديدة (اختياري)" name="password" errors={errors}><input name="password" type="password" value={form.password} onChange={set('password')} placeholder="اتركها فارغة للإبقاء على الحالية" /></Field>
          <Field label="الدور" name="role" errors={errors}><Select name="role" value={form.role} onChange={set('role')} options={optionsFrom(ROLES)} /></Field>
          <Field label="الحالة" name="status" errors={errors}><Select name="status" value={form.status} onChange={set('status')} options={optionsFrom(USER_STATUSES)} /></Field>
          <Field label="الجنس" name="gender" errors={errors}><Select name="gender" value={form.gender} onChange={set('gender')} options={optionsFrom(GENDERS)} /></Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}><Select name="identity_type" value={form.identity_type} onChange={set('identity_type')} options={optionsFrom(IDENTITY_TYPES)} /></Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}><input name="identity_number" value={form.identity_number} onChange={set('identity_number')} /></Field>
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}><input name="identity_expiry_date" type="date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} /></Field>
        </div>
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}</button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
