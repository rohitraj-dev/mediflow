import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';
import api from '../../lib/api.js';

const paymentMethods = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'upi', label: 'UPI' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'net_banking', label: 'Net banking' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'other', label: 'Other' },
];

const inputClassName = 'block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function getApiError(error, fallback) {
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || fallback;
}

function getPatientRecord(user) {
  const patient = Array.isArray(user?.patients) ? user.patients[0] : user?.patients;
  if (!patient?.id) return null;
  return {
    id: patient.id,
    name: user.name || 'Patient',
    phone: user.phone || '',
  };
}

export default function Billing() {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [patientSearchError, setPatientSearchError] = useState('');
  const [services, setServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState('');
  const [serviceRequestId, setServiceRequestId] = useState(0);
  const [lineItems, setLineItems] = useState([]);
  const [discountInput, setDiscountInput] = useState('');
  const [bill, setBill] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [creatingBill, setCreatingBill] = useState(false);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [openingInvoice, setOpeningInvoice] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const nextLineId = useRef(1);

  useEffect(() => {
    const controller = new AbortController();
    const query = searchTerm.trim();

    if (!query || query.length < 2 || selectedPatient) {
      return () => controller.abort();
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await api.get('/patients/search', {
          params: { q: query },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const results = Array.isArray(response?.data?.results) ? response.data.results : [];
        setSearchResults(results.map((user) => ({
          user,
          patient: getPatientRecord(user),
        })));
      } catch (error) {
        if (!controller.signal.aborted) {
          setPatientSearchError(getApiError(error, 'Unable to search patients.'));
        }
      } finally {
        if (!controller.signal.aborted) setSearchingPatients(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchTerm, selectedPatient]);

  useEffect(() => {
    const controller = new AbortController();

    api.get('/pricing', { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setServices(Array.isArray(response?.data?.services) ? response.data.services : []);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setServicesError(getApiError(error, 'Unable to load services.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingServices(false);
      });

    return () => controller.abort();
  }, [serviceRequestId]);

  const calculatedItems = useMemo(() => lineItems.map((line) => {
    const service = services.find((item) => String(item.id) === String(line.serviceId));
    const parsedQuantity = Number(line.quantity);
    const quantity = Number.isInteger(parsedQuantity) && parsedQuantity >= 1 ? parsedQuantity : 0;
    const basePrice = Number(service?.base_price) || 0;
    const gstPercent = Number(service?.gst_percent) || 0;
    const baseTotal = basePrice * quantity;
    const gstAmount = Math.round((baseTotal * gstPercent / 100) * 100) / 100;
    return {
      ...line,
      service,
      quantity,
      basePrice,
      gstPercent,
      baseTotal,
      gstAmount,
      lineTotal: baseTotal + gstAmount,
    };
  }), [lineItems, services]);

  const subtotal = calculatedItems.reduce((sum, item) => sum + item.baseTotal, 0);
  const gstTotal = calculatedItems.reduce((sum, item) => sum + item.gstAmount, 0);
  const beforeDiscount = subtotal + gstTotal;
  const discount = Math.max(0, Number.parseFloat(discountInput) || 0);
  const total = Math.max(0, beforeDiscount - discount);
  const savedTotal = Number(bill?.total);
  const hasSavedTotal = Number.isFinite(savedTotal);
  const isPaid = bill?.payment_status === 'completed';
  const totalsDiffer = hasSavedTotal && Math.abs(savedTotal - total) > 0.01;

  const handleAddLine = () => {
    setLineItems((current) => [
      ...current,
      { id: nextLineId.current++, serviceId: '', quantity: '1' },
    ]);
  };

  const handlePatientSearchChange = (event) => {
    const value = event.target.value;
    setSearchTerm(value);
    setSearchResults([]);
    setPatientSearchError('');
    setSearchingPatients(value.trim().length >= 2);
  };

  const updateLine = (id, field, value) => {
    setLineItems((current) => current.map((line) => (
      line.id === id ? { ...line, [field]: value } : line
    )));
  };

  const removeLine = (id) => {
    setLineItems((current) => current.filter((line) => line.id !== id));
  };

  const handleCreateBill = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!selectedPatient?.id) {
      setErrorMessage('Search for and select a patient before creating a bill.');
      return;
    }
    if (calculatedItems.length === 0 || calculatedItems.some((item) => !item.service || item.quantity < 1)) {
      setErrorMessage('Add at least one service, select it for each line, and enter a whole-number quantity greater than zero.');
      return;
    }
    if (discount > beforeDiscount) {
      setErrorMessage('Discount cannot exceed the subtotal plus GST.');
      return;
    }

    setCreatingBill(true);
    try {
      const response = await api.post('/billing', {
        patient_id: selectedPatient.id,
        items: calculatedItems.map((item) => ({
          service_id: item.service.id,
          service_name: item.service.name,
          quantity: item.quantity,
          unit_price: item.basePrice,
          gst_percent: item.gstPercent,
          gst_amount: item.gstAmount,
          line_total: item.lineTotal,
        })),
        subtotal,
        gst_total: gstTotal,
        discount,
        total,
      });

      const createdBill = response?.data?.bill;
      if (!createdBill?.id) {
        throw new Error('The server did not return the created bill.');
      }
      setBill(createdBill);
      setSuccessMessage('Bill created. Select a payment method to record payment.');
    } catch (error) {
      setErrorMessage(getApiError(error, 'Unable to create the bill.'));
    } finally {
      setCreatingBill(false);
    }
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (!paymentMethod) {
      setErrorMessage('Select a payment method.');
      return;
    }

    setRecordingPayment(true);
    try {
      const response = await api.patch(`/billing/${bill.id}/pay`, {
        payment_method: paymentMethod,
        amount: bill.total,
      });
      setBill(response?.data?.bill || { ...bill, payment_status: 'completed', payment_method: paymentMethod });
      setSuccessMessage('Payment recorded successfully.');
    } catch (error) {
      setErrorMessage(getApiError(error, 'Unable to record payment.'));
    } finally {
      setRecordingPayment(false);
    }
  };

  const handleOpenInvoice = async () => {
    const invoiceWindow = window.open('about:blank', '_blank');
    if (!invoiceWindow) {
      setErrorMessage('Allow pop-ups for this site to open the invoice in a new tab.');
      return;
    }

    invoiceWindow.opener = null;
    setOpeningInvoice(true);
    setErrorMessage('');
    try {
      const response = await api.get(`/billing/${bill.id}/invoice`, {
        responseType: 'blob',
      });
      const invoiceUrl = URL.createObjectURL(response.data);
      invoiceWindow.location.href = invoiceUrl;
      window.setTimeout(() => URL.revokeObjectURL(invoiceUrl), 60_000);
    } catch (error) {
      invoiceWindow.close();
      setErrorMessage(getApiError(error, 'Unable to open the invoice.'));
    } finally {
      setOpeningInvoice(false);
    }
  };

  const resetBilling = () => {
    setBill(null);
    setSelectedPatient(null);
    setSearchTerm('');
    setSearchResults([]);
    setLineItems([]);
    setDiscountInput('');
    setPaymentMethod('');
    setErrorMessage('');
    setSuccessMessage('');
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        <h1 className="text-2xl font-bold text-slate-900">Create a bill</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Select a patient, add services, and record payment for the visit.
        </p>
      </header>

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      {!bill ? (
        <form onSubmit={handleCreateBill} className="flex flex-col gap-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Patient</h2>
            <p className="mt-1 text-sm text-slate-500">Search by the patient’s name or mobile number.</p>

            {selectedPatient ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-blue-700">
                    <UserRound aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{selectedPatient.name}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{selectedPatient.phone}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPatient(null)}
                  className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-800 transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Change patient
                </button>
              </div>
            ) : (
              <div className="relative mt-5">
                <label htmlFor="patient-search" className="sr-only">Search patients by name or phone</label>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="patient-search"
                    type="search"
                    value={searchTerm}
                    onChange={handlePatientSearchChange}
                    className={`${inputClassName} pl-10`}
                    placeholder="Type at least 2 characters…"
                    autoComplete="off"
                  />
                </div>
                {searchingPatients && (
                  <p role="status" className="mt-2 text-sm text-slate-500">Searching patients…</p>
                )}
                {patientSearchError && (
                  <p role="alert" className="mt-2 text-sm text-red-700">{patientSearchError}</p>
                )}
                {searchTerm.trim().length >= 2 && !searchingPatients && !patientSearchError && (
                  <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {searchResults.length === 0 ? (
                      <p className="px-4 py-3 text-sm text-slate-500">No matching patients found.</p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {searchResults.map(({ user, patient }) => (
                          <li key={user.id}>
                            <button
                              type="button"
                              disabled={!patient}
                              onClick={() => {
                                setSelectedPatient(patient);
                                setSearchTerm('');
                                setSearchResults([]);
                                setSearchingPatients(false);
                              }}
                              className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <span>
                                <span className="block text-sm font-semibold text-slate-900">{user.name}</span>
                                <span className="mt-0.5 block text-sm text-slate-500">{user.phone}</span>
                              </span>
                              <span className="text-right text-xs text-slate-500">
                                {patient ? 'Select patient' : 'Patient profile unavailable'}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Services</h2>
                <p className="mt-1 text-sm text-slate-500">Set a quantity for each service. GST is calculated from its listed rate.</p>
              </div>
              <button
                type="button"
                onClick={handleAddLine}
                disabled={loadingServices || services.length === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-800 transition hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Add service
              </button>
            </div>

            {loadingServices ? (
              <div role="status" className="mt-5 space-y-3">
                <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ) : servicesError ? (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-800">{servicesError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoadingServices(true);
                    setServicesError('');
                    setServiceRequestId((current) => current + 1);
                  }}
                  className="mt-2 text-sm font-semibold text-red-800 underline underline-offset-2"
                >
                  Try again
                </button>
              </div>
            ) : services.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                No active services are available to add to a bill.
              </p>
            ) : lineItems.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                No services added yet. Choose “Add service” to start this bill.
              </p>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200">
                      {['Service', 'Qty', 'Base price', 'GST', 'Line total', ''].map((heading, index) => (
                        <th key={`${heading}-${index}`} scope="col" className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 first:pl-0">
                          {heading || <span className="sr-only">Remove line</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {calculatedItems.map((item) => (
                      <tr key={item.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-3 pr-3">
                          <label className="sr-only" htmlFor={`service-${item.id}`}>Service</label>
                          <select
                            id={`service-${item.id}`}
                            value={item.serviceId}
                            onChange={(event) => updateLine(item.id, 'serviceId', event.target.value)}
                            className={`${inputClassName} min-w-56`}
                          >
                            <option value="">Select a service</option>
                            {services.map((service) => (
                              <option key={service.id} value={service.id}>{service.name}</option>
                            ))}
                          </select>
                          {item.service?.category && (
                            <p className="mt-1.5 text-xs capitalize text-slate-500">{item.service.category}</p>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <label className="sr-only" htmlFor={`quantity-${item.id}`}>Quantity</label>
                          <input
                            id={`quantity-${item.id}`}
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(event) => updateLine(item.id, 'quantity', event.target.value)}
                            className={`${inputClassName} w-20`}
                          />
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-sm text-slate-700">
                          {formatCurrency(item.baseTotal)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-sm text-slate-700">
                          {formatCurrency(item.gstAmount)}
                          <span className="ml-1 text-xs text-slate-500">({item.gstPercent}%)</span>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-sm font-semibold text-slate-900">
                          {formatCurrency(item.lineTotal)}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(item.id)}
                            aria-label="Remove service"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-700 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                          >
                            <Trash2 aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="ml-auto mt-6 w-full max-w-sm border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between py-1.5 text-sm text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 text-sm text-slate-600">
                <span>GST total</span>
                <span>{formatCurrency(gstTotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-1.5 text-sm text-slate-600">
                <label htmlFor="discount">Discount</label>
                <div className="relative w-36">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">₹</span>
                  <input
                    id="discount"
                    type="number"
                    min="0"
                    max={beforeDiscount}
                    step="0.01"
                    value={discountInput}
                    onChange={(event) => setDiscountInput(event.target.value)}
                    className={`${inputClassName} py-2 pl-7 text-right`}
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                <span>Grand total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingBill || loadingServices || services.length === 0 || lineItems.length === 0}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creatingBill ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  Creating bill…
                </>
              ) : (
                <>
                  <FileText aria-hidden="true" className="h-4 w-4" />
                  Create bill
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <section className="flex flex-col gap-6">
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold text-slate-900">Bill created</h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  {selectedPatient?.name} · Invoice {bill.invoice_number || bill.id}
                </p>
                <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(hasSavedTotal ? savedTotal : total)}
                </p>
                <p className="mt-1 text-sm text-slate-500">Amount due</p>
                {totalsDiffer && (
                  <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    The server saved a total of {formatCurrency(savedTotal)}. Its billing endpoint recalculated GST and total when saving.
                  </p>
                )}
              </div>
            </div>
          </div>

          {!isPaid ? (
            <form onSubmit={handleRecordPayment} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-base font-semibold text-slate-900">Record payment</h2>
              <p className="mt-1 text-sm text-slate-500">Choose how the patient paid the bill.</p>
              <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <div>
                  <label htmlFor="payment-method" className="block text-sm font-medium text-slate-700">Payment method</label>
                  <select
                    id="payment-method"
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    required
                    className={`${inputClassName} mt-1.5`}
                  >
                    <option value="">Select payment method</option>
                    {paymentMethods.map((method) => (
                      <option key={method.value} value={method.value}>{method.label}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={recordingPayment}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {recordingPayment ? (
                    <>
                      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                      Recording…
                    </>
                  ) : 'Record payment'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-semibold text-emerald-950">Payment recorded</h2>
                  <p className="mt-1 text-sm text-emerald-800">
                    Method: {paymentMethods.find((method) => method.value === bill.payment_method)?.label || bill.payment_method}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenInvoice}
                  disabled={openingInvoice}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {openingInvoice ? (
                    <>
                      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                      Opening invoice…
                    </>
                  ) : (
                    <>
                      <FileText aria-hidden="true" className="h-4 w-4" />
                      Open invoice
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetBilling}
              className="min-h-10 rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Create another bill
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
