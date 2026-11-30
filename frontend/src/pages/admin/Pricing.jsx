import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import api from '../../lib/api.js';

const EMPTY_FORM = {
  name: '',
  category: '',
  base_price: '',
  gst_percent: '18',
  insurance_covered: false,
  description: '',
};

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
}

function getApiError(error, fallback) {
  if (error?.response?.status === 403) {
    return 'You do not have permission to manage service pricing.';
  }
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || fallback;
}

function normalizeService(service) {
  const basePrice = Number(service?.base_price);
  const gstPercent = Number(service?.gst_percent);

  if (
    !service
    || service.id == null
    || typeof service.name !== 'string'
    || typeof service.category !== 'string'
    || !Number.isFinite(basePrice)
    || !Number.isFinite(gstPercent)
  ) {
    throw new Error('The pricing response did not include valid service data.');
  }

  return {
    ...service,
    base_price: basePrice,
    gst_percent: gstPercent,
    insurance_covered: Boolean(service.insurance_covered),
  };
}

async function fetchServices(category = '', signal) {
  const response = await api.get('/pricing', {
    params: category ? { category } : undefined,
    signal,
  });
  const services = response?.data?.services;
  if (!Array.isArray(services)) {
    throw new Error('The pricing response did not include a service list.');
  }
  return services.map(normalizeService);
}

function getCategories(services) {
  return [...new Set(services.map((service) => service.category))].sort((a, b) => a.localeCompare(b));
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

const inputClassName = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50';

export default function Pricing() {
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formMode, setFormMode] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadServices = async () => {
      setLoading(true);
      setError('');

      try {
        const result = await fetchServices(categoryFilter, controller.signal);
        if (controller.signal.aborted) return;
        setServices(result);
        if (!categoryFilter) setCategories(getCategories(result));
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(getApiError(requestError, 'Unable to load services.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadServices();
    return () => controller.abort();
  }, [categoryFilter, retryCount]);

  const resetForm = () => {
    setFormMode('');
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const startAdd = () => {
    setError('');
    setNotice('');
    setEditingId(null);
    setForm({ ...EMPTY_FORM, category: categoryFilter });
    setFormMode('add');
  };

  const startEdit = (service) => {
    setError('');
    setNotice('');
    setEditingId(service.id);
    setForm({
      name: service.name,
      category: service.category,
      base_price: String(service.base_price),
      gst_percent: String(service.gst_percent),
      insurance_covered: service.insurance_covered,
      description: service.description || '',
    });
    setFormMode('edit');
  };

  const updateForm = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const refreshServices = async () => {
    const allServices = await fetchServices();
    const nextCategories = getCategories(allServices);
    setCategories(nextCategories);
    if (categoryFilter && !nextCategories.includes(categoryFilter)) {
      setCategoryFilter('');
      setServices(allServices);
      return;
    }
    setServices(
      categoryFilter
        ? allServices.filter((service) => service.category === categoryFilter)
        : allServices,
    );
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      base_price: Number(form.base_price),
      gst_percent: Number(form.gst_percent),
      insurance_covered: form.insurance_covered,
      description: form.description.trim(),
    };

    try {
      if (formMode === 'edit') {
        await api.patch(`/pricing/${editingId}`, payload);
        setNotice('Service updated.');
      } else {
        await api.post('/pricing', payload);
        setNotice('Service added.');
      }
      resetForm();
    } catch (requestError) {
      setError(getApiError(requestError, 'Unable to save this service.'));
      setSaving(false);
      return;
    }

    try {
      await refreshServices();
    } catch (requestError) {
      setError(`Service saved, but the list could not be refreshed. ${getApiError(requestError, 'Try again.')}`);
    } finally {
      setSaving(false);
    }
  };

  const deleteService = async (service) => {
    const confirmed = window.confirm(
      `Deactivate "${service.name}"? It will no longer appear in the active pricing list.`,
    );
    if (!confirmed) return;

    setDeletingId(service.id);
    setError('');
    setNotice('');
    try {
      await api.delete(`/pricing/${service.id}`);
      setNotice('Service deactivated.');
      try {
        await refreshServices();
      } catch (requestError) {
        setError(`Service deactivated, but the list could not be refreshed. ${getApiError(requestError, 'Try again.')}`);
      }
    } catch (requestError) {
      setError(getApiError(requestError, 'Unable to deactivate this service.'));
    } finally {
      setDeletingId(null);
    }
  };

  const priceWithGst = Number(form.base_price || 0) * (1 + Number(form.gst_percent || 0) / 100);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Service pricing</h1>
          <p className="mt-2 text-sm text-slate-500">
            Set service rates, GST, and insurance coverage.
          </p>
        </div>
        <button
          type="button"
          onClick={startAdd}
          disabled={saving || deletingId !== null}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add service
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
              Reload services
            </button>
          )}
        </div>
      )}

      {notice && !error && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      {formMode && (
        <section aria-labelledby="service-form-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id="service-form-heading" className="text-lg font-bold text-slate-900">
                {formMode === 'edit' ? 'Edit service' : 'Add a service'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {formMode === 'edit'
                  ? 'Update the service details and pricing.'
                  : 'Add a service to the clinic pricing list.'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              aria-label="Close service form"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={submitForm} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Service name" htmlFor="service-name" className="sm:col-span-2">
                <input
                  id="service-name"
                  name="name"
                  value={form.name}
                  onChange={updateForm}
                  required
                  maxLength={120}
                  autoComplete="off"
                  className={inputClassName}
                />
              </Field>
              <Field label="Category" htmlFor="service-category">
                <input
                  id="service-category"
                  name="category"
                  value={form.category}
                  onChange={updateForm}
                  required
                  maxLength={80}
                  list="service-category-options"
                  autoComplete="off"
                  className={inputClassName}
                />
                <datalist id="service-category-options">
                  {categories.map((category) => <option key={category} value={category} />)}
                </datalist>
              </Field>
              <Field label="Base price (₹)" htmlFor="service-base-price">
                <input
                  id="service-base-price"
                  name="base_price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.base_price}
                  onChange={updateForm}
                  required
                  className={inputClassName}
                />
              </Field>
              <Field label="GST (%)" htmlFor="service-gst">
                <input
                  id="service-gst"
                  name="gst_percent"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.gst_percent}
                  onChange={updateForm}
                  required
                  className={inputClassName}
                />
              </Field>
              <div className="flex items-center pt-2 sm:pt-6">
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    name="insurance_covered"
                    checked={form.insurance_covered}
                    onChange={updateForm}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-2 focus:ring-blue-200"
                  />
                  Insurance covered
                </label>
              </div>
              <Field label="Description" htmlFor="service-description" className="sm:col-span-2 xl:col-span-3">
                <textarea
                  id="service-description"
                  name="description"
                  value={form.description}
                  onChange={updateForm}
                  rows={2}
                  maxLength={500}
                  className={`${inputClassName} resize-y`}
                />
              </Field>
            </div>

            <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600">
                Price with GST: <span className="font-semibold text-slate-900">{formatCurrency(priceWithGst)}</span>
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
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
                  {saving ? 'Saving...' : formMode === 'edit' ? 'Save changes' : 'Add service'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="services-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 id="services-heading" className="text-lg font-bold text-slate-900">Services</h2>
            <p className="mt-1 text-sm text-slate-500">
              {loading ? 'Loading service list...' : `${services.length} ${services.length === 1 ? 'service' : 'services'}`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label htmlFor="category-filter" className="text-sm font-medium text-slate-600">
              Category
            </label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setNotice('');
              }}
              disabled={saving || deletingId !== null}
              className="min-h-10 min-w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3.5 sm:px-6">Service</th>
                <th scope="col" className="px-4 py-3.5">Category</th>
                <th scope="col" className="px-4 py-3.5 text-right">Base price</th>
                <th scope="col" className="px-4 py-3.5 text-right">GST</th>
                <th scope="col" className="px-4 py-3.5 text-right">Price with GST</th>
                <th scope="col" className="px-4 py-3.5">Insurance</th>
                <th scope="col" className="px-5 py-3.5 text-right sm:px-6">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row} role="status" aria-label="Loading service">
                    <td colSpan="7" className="px-6 py-5">
                      <div className="h-5 animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : error && services.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center text-sm text-slate-500">
                    Service data is unavailable. Reload the list to try again.
                  </td>
                </tr>
              ) : services.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-12 text-center">
                    <p className="font-semibold text-slate-800">No services found</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {categoryFilter
                        ? `There are no active services in ${categoryFilter}.`
                        : 'Add a service to start managing clinic pricing.'}
                    </p>
                  </td>
                </tr>
              ) : (
                services.map((service) => (
                  <tr key={service.id} className="transition-colors hover:bg-slate-50">
                    <th scope="row" className="px-5 py-4 font-semibold text-slate-900 sm:px-6">
                      <div>{service.name}</div>
                      {service.description && (
                        <p className="mt-1 max-w-xs truncate text-xs font-normal text-slate-500" title={service.description}>
                          {service.description}
                        </p>
                      )}
                    </th>
                    <td className="px-4 py-4 text-slate-600">{service.category}</td>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-700">{formatCurrency(service.base_price)}</td>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-700">{service.gst_percent}%</td>
                    <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(service.base_price * (1 + service.gst_percent / 100))}
                    </td>
                    <td className="px-4 py-4">
                      {service.insurance_covered ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          Yes
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                          No
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 sm:px-6">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(service)}
                          disabled={saving || deletingId !== null}
                          aria-label={`Edit ${service.name}`}
                          title="Edit service"
                          className="rounded-lg p-2 text-blue-700 transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteService(service)}
                          disabled={saving || deletingId !== null}
                          aria-label={`Deactivate ${service.name}`}
                          title="Deactivate service"
                          className="rounded-lg p-2 text-red-700 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </div>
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
