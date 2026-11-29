import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../lib/api.js';

const TABS = ['Overview', 'Test Records', 'Prescriptions', 'Appointments'];

const appointmentStatusStyles = {
  booked: 'bg-blue-100 text-blue-700',
  waiting: 'bg-amber-100 text-amber-800',
  in_progress: 'bg-green-100 text-green-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-100 text-red-700',
};

const recordStatusStyles = {
  ordered: 'bg-amber-100 text-amber-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-slate-100 text-slate-700',
};

function getTimestamp(value) {
  const timestamp = new Date(value || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function formatDate(value) {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Not recorded';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function calculateAge(value) {
  if (!value) return null;
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const birthdayHasPassed = today.getMonth() > dob.getMonth()
    || (today.getMonth() === dob.getMonth() && today.getDate() >= dob.getDate());
  if (!birthdayHasPassed) age -= 1;
  return age >= 0 ? age : null;
}

function formatLabel(value) {
  if (!value) return 'Unknown';
  return String(value).replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getListItems(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value ? [String(value)] : [];
}

function getPatientName(patient) {
  return patient?.users?.name || patient?.name || 'Patient';
}

function EmptyState({ children }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
      <p className="text-sm font-medium text-slate-600">{children}</p>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900">{value || 'Not recorded'}</dd>
    </div>
  );
}

export default function PatientView() {
  const { patientId: routePatientId, id } = useParams();
  const patientId = routePatientId || id;
  const [patient, setPatient] = useState(null);
  const [history, setHistory] = useState({
    appointments: [],
    test_records: [],
    prescriptions: [],
    bills: [],
  });
  const [activeTab, setActiveTab] = useState('Overview');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadPatient = async () => {
      setLoading(true);
      setErrorMessage('');
      setPatient(null);
      setHistory({ appointments: [], test_records: [], prescriptions: [], bills: [] });

      if (!patientId) {
        setErrorMessage('A patient ID is required to view this profile.');
        setLoading(false);
        return;
      }

      try {
        const [profileResponse, historyResponse] = await Promise.all([
          api.get(`/patients/${encodeURIComponent(patientId)}`, { signal: controller.signal }),
          api.get(`/patients/${encodeURIComponent(patientId)}/history`, { signal: controller.signal }),
        ]);
        const profile = profileResponse?.data?.patient || profileResponse?.data;

        if (!profile) {
          throw new Error('Patient profile not found.');
        }

        setPatient(profile);
        setHistory({
          appointments: Array.isArray(historyResponse?.data?.appointments)
            ? historyResponse.data.appointments
            : [],
          test_records: Array.isArray(historyResponse?.data?.test_records)
            ? historyResponse.data.test_records
            : [],
          prescriptions: Array.isArray(historyResponse?.data?.prescriptions)
            ? historyResponse.data.prescriptions
            : [],
          bills: Array.isArray(historyResponse?.data?.bills) ? historyResponse.data.bills : [],
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load this patient. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadPatient();
    return () => controller.abort();
  }, [patientId]);

  const appointments = useMemo(
    () => [...history.appointments].sort((a, b) => (
      getTimestamp(b?.scheduled_at || b?.created_at) - getTimestamp(a?.scheduled_at || a?.created_at)
    )),
    [history.appointments]
  );
  const prescriptions = useMemo(
    () => [...history.prescriptions].sort((a, b) => (
      getTimestamp(b?.created_at || b?.prescribed_at) - getTimestamp(a?.created_at || a?.prescribed_at)
    )),
    [history.prescriptions]
  );
  const testRecords = useMemo(
    () => [...history.test_records].sort((a, b) => (
      getTimestamp(b?.created_at) - getTimestamp(a?.created_at)
    )),
    [history.test_records]
  );

  const dob = patient?.dob;
  const age = calculateAge(dob);
  const allergies = getListItems(patient?.allergies);
  const chronicConditions = getListItems(patient?.chronic_conditions);
  const latestAppointment = appointments[0];
  const latestPrescription = prescriptions[0];
  const tabsPanelId = `patient-tabpanel-${activeTab.toLowerCase().replaceAll(' ', '-')}`;

  return (
    <div className="flex flex-col gap-6">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-6">
          <span className="sr-only">Loading patient profile...</span>
          <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-16 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : patient ? (
        <>
          <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="p-5 sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {getPatientName(patient)}
                  </h1>
                  <p className="mt-2 text-sm text-slate-600">
                    {age !== null ? `${age} years old` : 'Age not recorded'}
                    <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                    DOB {formatDate(dob)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800">
                    {formatLabel(patient.gender)}
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700">
                    Blood group: {patient.blood_group || 'Not recorded'}
                  </span>
                </div>
              </div>

              <div className="mt-6 grid gap-5 border-t border-slate-100 pt-5 md:grid-cols-2">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Allergies</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {allergies.length ? allergies.map((allergy, index) => (
                      <span
                        key={`${allergy}-${index}`}
                        className="rounded-lg bg-red-50 px-2.5 py-1 text-sm font-medium text-red-800"
                      >
                        {allergy}
                      </span>
                    )) : <p className="text-sm text-slate-600">None recorded</p>}
                  </div>
                </div>
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Chronic conditions</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {chronicConditions.length ? chronicConditions.map((condition, index) => (
                      <span
                        key={`${condition}-${index}`}
                        className="rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-900"
                      >
                        {condition}
                      </span>
                    )) : <p className="text-sm text-slate-600">None recorded</p>}
                  </div>
                </div>
              </div>
            </div>
          </header>

          <nav
            aria-label="Patient records"
            className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
            role="tablist"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  id={`patient-tab-${tab.toLowerCase().replaceAll(' ', '-')}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={tabsPanelId}
                  onClick={() => setActiveTab(tab)}
                  className={`min-h-10 shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </nav>

          <section
            id={tabsPanelId}
            role="tabpanel"
            aria-labelledby={`patient-tab-${activeTab.toLowerCase().replaceAll(' ', '-')}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
          >
            {activeTab === 'Overview' && (
              <div className="space-y-7">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Basic information</h2>
                  <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Date of birth" value={dob ? formatDate(dob) : null} />
                    <Detail label="Gender" value={formatLabel(patient.gender)} />
                    <Detail label="Blood group" value={patient.blood_group} />
                    <Detail label="Phone" value={patient.users?.phone || patient.phone} />
                    <Detail label="Email" value={patient.users?.email || patient.email} />
                    <Detail label="Patient ID" value={patient.id} />
                  </dl>
                </div>

                <div className="grid gap-6 border-t border-slate-100 pt-6 lg:grid-cols-2">
                  <section>
                    <h2 className="text-lg font-bold text-slate-900">Most recent appointment</h2>
                    {latestAppointment ? (
                      <div className="mt-4 rounded-xl bg-slate-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="font-semibold text-slate-900">
                            {formatDate(latestAppointment.scheduled_at || latestAppointment.created_at)}
                          </p>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            appointmentStatusStyles[latestAppointment.status] || 'bg-slate-200 text-slate-700'
                          }`}>
                            {formatLabel(latestAppointment.status)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-600">
                          {formatLabel(latestAppointment.type)}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-slate-500">No appointment history available.</p>
                    )}
                  </section>

                  <section>
                    <h2 className="text-lg font-bold text-slate-900">Most recent prescription</h2>
                    {latestPrescription ? (
                      <div className="mt-4 rounded-xl bg-slate-50 p-4">
                        <p className="font-semibold text-slate-900">
                          {latestPrescription.diagnosis || 'Diagnosis not recorded'}
                        </p>
                        <p className="mt-2 text-sm text-slate-600">
                          {formatDate(latestPrescription.created_at || latestPrescription.prescribed_at)}
                          <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                          {Array.isArray(latestPrescription.medicines) ? latestPrescription.medicines.length : 0} medicines
                        </p>
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-slate-500">No prescription history available.</p>
                    )}
                  </section>
                </div>
              </div>
            )}

            {activeTab === 'Test Records' && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">Test records</h2>
                <div className="mt-5">
                  {testRecords.length === 0 ? (
                    <EmptyState>No test records found for this patient.</EmptyState>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {testRecords.map((record) => (
                        <li key={record.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-semibold text-slate-900">{record.test_name || 'Unnamed test'}</h3>
                            <p className="mt-1 text-sm text-slate-500">
                              {record.test_category || record.category || 'Uncategorized'}
                              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                              {formatDate(record.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                              recordStatusStyles[record.status] || 'bg-slate-100 text-slate-700'
                            }`}>
                              {formatLabel(record.status)}
                            </span>
                            {record.report_url && (
                              <a
                                href={record.report_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm font-semibold text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                              >
                                View report
                              </a>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'Prescriptions' && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">Prescriptions</h2>
                <div className="mt-5">
                  {prescriptions.length === 0 ? (
                    <EmptyState>No prescriptions found for this patient.</EmptyState>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {prescriptions.map((prescription) => (
                        <li key={prescription.id} className="flex flex-col gap-2 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-semibold text-slate-900">
                              {prescription.diagnosis || 'Diagnosis not recorded'}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                              {formatDate(prescription.created_at || prescription.prescribed_at)}
                            </p>
                          </div>
                          <p className="text-sm font-medium text-slate-700">
                            {Array.isArray(prescription.medicines) ? prescription.medicines.length : 0} medicines
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'Appointments' && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">Appointments</h2>
                <div className="mt-5">
                  {appointments.length === 0 ? (
                    <EmptyState>No appointments found for this patient.</EmptyState>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {appointments.map((appointment) => (
                        <li key={appointment.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-semibold text-slate-900">
                              {formatDate(appointment.scheduled_at || appointment.created_at)}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">{formatLabel(appointment.type)}</p>
                          </div>
                          <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${
                            appointmentStatusStyles[appointment.status] || 'bg-slate-100 text-slate-700'
                          }`}>
                            {formatLabel(appointment.status)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
