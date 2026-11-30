import { useEffect, useState } from 'react';
import { Plus, Save, X } from 'lucide-react';
import api from '../../lib/api.js';

const staffRoles = ['doctor', 'receptionist', 'admin'];

const EMPTY_FORM = {
  name: '',
  phone: '',
  role: '',
  specialization: '',
  qualification: '',
  reg_number: '',
  consultation_fee: '',
  is_available_for_emergency: false,
};

const inputClassName = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50';

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
}

function getApiError(error, fallback) {
  if (error?.response?.status === 409) {
    return 'A staff member with this phone number already exists. Use a different phone number.';
  }
  if (error?.response?.status === 403) {
    return 'You do not have permission to manage staff.';
  }
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || fallback;
}

async function fetchStaff(role = '', signal) {
  const response = await api.get('/staff', {
    params: role ? { role } : undefined,
    signal,
  });
  const staff = response?.data?.staff;
  if (
    !Array.isArray(staff)
    || !staff.every((member) => (
      member
      && member.id != null
      && typeof member.name === 'string'
      && typeof member.phone === 'string'
      && staffRoles.includes(member.role)
    ))
  ) {
    throw new Error('The staff response did not include a valid staff list.');
  }
  return staff;
}

function Field({ label, htmlFor, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
    </div>
  );
}

export default function Staff() {
  const [staff, setStaff] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadStaff = async () => {
      setLoading(true);
      setError('');

      try {
        const result = await fetchStaff(roleFilter, controller.signal);
        if (controller.signal.aborted) return;
        setStaff(result);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(getApiError(requestError, 'Unable to load staff.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadStaff();
    return () => controller.abort();
  }, [roleFilter, retryCount]);

  const resetForm = () => {
    setFormOpen(false);
    setForm(EMPTY_FORM);
  };

  const startAdd = () => {
    setError('');
    setNotice('');
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const updateForm = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const refreshStaff = async () => {
    const result = await fetchStaff(roleFilter);
    setStaff(result);
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      role: form.role,
    };
    if (form.role === 'doctor') {
      Object.assign(payload, {
        specialization: form.specialization.trim() || undefined,
        qualification: form.qualification.trim() || undefined,
        reg_number: form.reg_number.trim() || undefined,
        consultation_fee: form.consultation_fee === '' ? undefined : Number(form.consultation_fee),
        is_available_for_emergency: form.is_available_for_emergency,
      });
    }

    try {
      await api.post('/staff', payload);
      setNotice('Staff member added successfully.');
      resetForm();
    } catch (requestError) {
      setError(getApiError(requestError, 'Unable to add this staff member.'));
      setSaving(false);
      return;
    }

    try {
      await refreshStaff();
    } catch (requestError) {
      setError(`Staff member added, but the list could not be refreshed. ${getApiError(requestError, 'Try again.')}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff management</h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage clinic staff accounts and doctor profiles.
          </p>
        </div>
        <button
          type="button"
          onClick={startAdd}
          disabled={saving}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add Staff
        </button>
      </header>

      {error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          {!loading && (
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="shrink-0 self-start font-semibold underline underline-offset-2 hover:text-red-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 sm:self-auto"
            >
              Reload staff
            </button>
          )}
        </div>
      )}

      {notice && !error && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      {formOpen && (
        <section aria-labelledby="staff-form-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id="staff-form-heading" className="text-lg font-bold text-slate-900">Add staff member</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter the account details. Doctor information is needed only for doctor accounts.
              </p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              aria-label="Close staff form"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={submitForm} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Full name" htmlFor="staff-name" className="sm:col-span-2">
                <input
                  id="staff-name"
                  name="name"
                  value={form.name}
                  onChange={updateForm}
                  required
                  maxLength={120}
                  autoComplete="name"
                  className={inputClassName}
                />
              </Field>
              <Field label="Phone number" htmlFor="staff-phone">
                <input
                  id="staff-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  title="Enter a valid 10-digit Indian mobile number."
                  value={form.phone}
                  onChange={updateForm}
                  required
                  maxLength={10}
                  autoComplete="tel-national"
                  aria-describedby="staff-phone-help"
                  className={inputClassName}
                />
                <p id="staff-phone-help" className="mt-1.5 text-xs text-slate-500">
                  Enter 10 digits without the country code.
                </p>
              </Field>
              <Field label="Role" htmlFor="staff-role">
                <select
                  id="staff-role"
                  name="role"
                  value={form.role}
                  onChange={updateForm}
                  required
                  className={inputClassName}
                >
                  <option value="">Select a role</option>
                  <option value="doctor">Doctor</option>
                  <option value="receptionist">Receptionist</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>

              {form.role === 'doctor' && (
                <>
                  <Field label="Specialization" htmlFor="staff-specialization">
                    <input
                      id="staff-specialization"
                      name="specialization"
                      value={form.specialization}
                      onChange={updateForm}
                      maxLength={120}
                      className={inputClassName}
                    />
                  </Field>
                  <Field label="Qualification" htmlFor="staff-qualification">
                    <input
                      id="staff-qualification"
                      name="qualification"
                      value={form.qualification}
                      onChange={updateForm}
                      maxLength={120}
                      className={inputClassName}
                    />
                  </Field>
                  <Field label="Registration number" htmlFor="staff-reg-number">
                    <input
                      id="staff-reg-number"
                      name="reg_number"
                      value={form.reg_number}
                      onChange={updateForm}
                      maxLength={80}
                      className={inputClassName}
                    />
                  </Field>
                  <Field label="Consultation fee (₹)" htmlFor="staff-consultation-fee">
                    <input
                      id="staff-consultation-fee"
                      name="consultation_fee"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.consultation_fee}
                      onChange={updateForm}
                      className={inputClassName}
                    />
                  </Field>
                  <div className="flex items-center pt-2 sm:pt-6">
                    <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-700">
                      <input
                        type="checkbox"
                        name="is_available_for_emergency"
                        checked={form.is_available_for_emergency}
                        onChange={updateForm}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-2 focus:ring-blue-200"
                      />
                      Available for emergencies
                    </label>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="min-h-10 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save aria-hidden="true" className="h-4 w-4" />
                {saving ? 'Adding...' : 'Add staff'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="staff-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 id="staff-heading" className="text-lg font-bold text-slate-900">Staff members</h2>
            <p className="mt-1 text-sm text-slate-500">
              {loading ? 'Loading staff list...' : `${staff.length} ${staff.length === 1 ? 'staff member' : 'staff members'}`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="staff-role-filter" className="text-sm font-medium text-slate-600">
              Role
            </label>
            <select
              id="staff-role-filter"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value);
                setNotice('');
              }}
              disabled={saving}
              className="min-h-10 min-w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              <option value="">All roles</option>
              <option value="doctor">Doctor</option>
              <option value="receptionist">Receptionist</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3.5 sm:px-6">Name</th>
                <th scope="col" className="px-4 py-3.5">Phone</th>
                <th scope="col" className="px-4 py-3.5">Role</th>
                <th scope="col" className="px-4 py-3.5">Specialization</th>
                <th scope="col" className="px-5 py-3.5 text-right sm:px-6">Consultation fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row} role="status" aria-label="Loading staff member">
                    <td colSpan="5" className="px-6 py-5">
                      <div className="h-5 animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : error && staff.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center text-sm text-slate-500">
                    Staff data is unavailable. Reload the list to try again.
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-12 text-center">
                    <p className="font-semibold text-slate-800">No staff members found</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {roleFilter
                        ? `There are no ${roleFilter} accounts.`
                        : 'Add a staff member to start managing the clinic team.'}
                    </p>
                  </td>
                </tr>
              ) : (
                staff.map((member) => (
                  <tr key={member.id} className="transition-colors hover:bg-slate-50">
                    <th scope="row" className="px-5 py-4 font-semibold text-slate-900 sm:px-6">
                      {member.name}
                    </th>
                    <td className="px-4 py-4 tabular-nums text-slate-700">{member.phone}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                        member.role === 'doctor'
                          ? 'bg-blue-50 text-blue-800'
                          : member.role === 'receptionist'
                            ? 'bg-violet-50 text-violet-800'
                            : 'bg-emerald-50 text-emerald-800'
                      }`}>
                        {member.role.charAt(0).toUpperCase() + member.role.slice(1)}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {member.role === 'doctor' ? member.doctor?.specialization || '—' : '—'}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-slate-700 sm:px-6">
                      {member.role === 'doctor'
                        && member.doctor?.consultation_fee != null
                        && member.doctor.consultation_fee !== ''
                        && Number.isFinite(Number(member.doctor.consultation_fee))
                        ? formatCurrency(Number(member.doctor.consultation_fee))
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
