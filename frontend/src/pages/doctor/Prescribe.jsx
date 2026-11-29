import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../lib/api.js';

function createEmptyMedicine() {
  return { name: '', dosage: '', frequency: '', duration: '' };
}

function formatPatientValue(value) {
  if (Array.isArray(value)) {
    const items = value.filter(Boolean).map(String);
    return items.length ? items.join(', ') : 'None recorded';
  }
  return value ? String(value) : 'None recorded';
}

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || fallback;
}

function prepareMedicines(medicines) {
  return medicines
    .filter((medicine) => medicine.name.trim())
    .map((medicine) => ({
      name: medicine.name.trim(),
      dosage: medicine.dosage.trim(),
      frequency: medicine.frequency.trim(),
      duration: medicine.duration.trim(),
    }));
}

export default function Prescribe() {
  const { patientId: routePatientId, id } = useParams();
  const patientId = routePatientId || id;
  const [patient, setPatient] = useState(null);
  const [medicines, setMedicines] = useState([createEmptyMedicine()]);
  const [diagnosis, setDiagnosis] = useState('');
  const [advice, setAdvice] = useState('');
  const [followupDate, setFollowupDate] = useState('');
  const [loadingPatient, setLoadingPatient] = useState(true);
  const [checkingInteractions, setCheckingInteractions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preparingPdf, setPreparingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [interactionError, setInteractionError] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [interactionResult, setInteractionResult] = useState(null);
  const [savedPrescriptionId, setSavedPrescriptionId] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadPatient = async () => {
      setLoadingPatient(true);
      setErrorMessage('');
      setPatient(null);
      setMedicines([createEmptyMedicine()]);
      setDiagnosis('');
      setAdvice('');
      setFollowupDate('');
      setInteractionResult(null);
      setInteractionError('');
      setSuccessMessage('');
      setSavedPrescriptionId(null);
      setPdfUrl('');

      if (!patientId) {
        setErrorMessage('A patient ID is required to create a prescription.');
        setLoadingPatient(false);
        return;
      }

      try {
        const response = await api.get(`/patients/${encodeURIComponent(patientId)}`, {
          signal: controller.signal,
        });
        const profile = response?.data?.patient || response?.data;
        if (!profile) {
          throw new Error('Patient profile not found.');
        }
        setPatient(profile);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(getErrorMessage(error, 'Unable to load this patient. Please try again.'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPatient(false);
        }
      }
    };

    loadPatient();
    return () => controller.abort();
  }, [patientId]);

  useEffect(() => {
    if (!pdfUrl) return undefined;
    return () => URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  const updateMedicine = (index, field, value) => {
    setMedicines((current) => current.map((medicine, medicineIndex) => (
      medicineIndex === index ? { ...medicine, [field]: value } : medicine
    )));
    setInteractionResult(null);
    setInteractionError('');
  };

  const handleAddMedicine = () => {
    setMedicines((current) => [...current, createEmptyMedicine()]);
    setInteractionResult(null);
    setInteractionError('');
  };

  const handleRemoveMedicine = (index) => {
    setMedicines((current) => current.filter((_, medicineIndex) => medicineIndex !== index));
    setInteractionResult(null);
    setInteractionError('');
  };

  const handleCheckInteractions = async () => {
    const medicinesToCheck = prepareMedicines(medicines);
    setInteractionError('');
    setInteractionResult(null);

    if (medicinesToCheck.length === 0) {
      setInteractionError('Add at least one medicine name before checking interactions.');
      return;
    }

    setCheckingInteractions(true);
    try {
      const response = await api.post('/ai/drug-check', {
        medicines: medicinesToCheck,
        allergies: patient?.allergies || [],
        chronic_conditions: patient?.chronic_conditions || [],
        patient_id: patientId,
      });
      setInteractionResult(response?.data?.drug_check || response?.data);
    } catch (error) {
      setInteractionError(getErrorMessage(error, 'Unable to check drug interactions. You can still save the prescription.'));
    } finally {
      setCheckingInteractions(false);
    }
  };

  const loadPrescriptionPdf = async (prescriptionId) => {
    setPreparingPdf(true);
    setPdfError('');
    setPdfUrl('');
    try {
      const response = await api.get(`/prescriptions/${encodeURIComponent(prescriptionId)}?format=pdf`, {
        responseType: 'blob',
      });
      setPdfUrl(URL.createObjectURL(response.data));
    } catch (error) {
      setPdfError(getErrorMessage(error, 'Prescription saved, but its PDF could not be prepared.'));
    } finally {
      setPreparingPdf(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setPdfError('');

    const medicinesToSave = prepareMedicines(medicines);
    if (medicinesToSave.length === 0) {
      setErrorMessage('Add at least one medicine with a name before saving.');
      return;
    }

    setSaving(true);
    setSavedPrescriptionId(null);
    setPdfUrl('');
    try {
      const response = await api.post('/prescriptions', {
        patient_id: patientId,
        medicines: medicinesToSave,
        diagnosis: diagnosis.trim(),
        advice: advice.trim(),
        followup_date: followupDate || null,
      });
      const prescription = response?.data?.prescription || response?.data;

      setSuccessMessage('Prescription saved successfully.');
      if (prescription?.id) {
        setSavedPrescriptionId(prescription.id);
        await loadPrescriptionPdf(prescription.id);
      } else {
        setPdfError('Prescription saved, but no prescription ID was returned for the PDF.');
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Unable to save the prescription. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const interactions = Array.isArray(interactionResult?.interactions)
    ? interactionResult.interactions
    : [];
  const contraindications = Array.isArray(interactionResult?.contraindications)
    ? interactionResult.contraindications
    : [];
  const hasWarnings = interactionResult?.interactions_found === true
    || interactions.length > 0
    || contraindications.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Create prescription</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {patient ? `Prepare a prescription for ${patient.users?.name || patient.name || 'this patient'}.` : 'Prepare a patient prescription.'}
        </p>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {loadingPatient ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <span className="sr-only">Loading patient profile...</span>
          <div className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-[34rem] animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : patient ? (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {patient.users?.name || patient.name || 'Patient'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">Patient ID: {patient.id || patientId}</p>
              </div>
              <div className="grid gap-4 sm:min-w-64 sm:grid-cols-2 sm:gap-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Allergies</h3>
                  <p className="mt-1.5 text-sm font-medium text-slate-800">
                    {formatPatientValue(patient.allergies)}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Chronic conditions</h3>
                  <p className="mt-1.5 text-sm font-medium text-slate-800">
                    {formatPatientValue(patient.chronic_conditions)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <section aria-labelledby="medicines-heading">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 id="medicines-heading" className="text-lg font-bold text-slate-900">Medicines</h2>
                  <p className="mt-1 text-sm text-slate-500">Add the medicines and directions for this prescription.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddMedicine}
                  className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  Add medicine
                </button>
              </div>

              <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
                {medicines.map((medicine, index) => (
                  <fieldset key={`medicine-${index}`} className="grid gap-4 py-5 first:pt-0 last:pb-0 sm:grid-cols-2 xl:grid-cols-4">
                    <legend className="sr-only">Medicine {index + 1}</legend>
                    {[
                      { field: 'name', label: 'Medicine name', placeholder: 'e.g. Medicine name' },
                      { field: 'dosage', label: 'Dosage', placeholder: 'e.g. 500 mg' },
                      { field: 'frequency', label: 'Frequency', placeholder: 'e.g. Twice daily' },
                      { field: 'duration', label: 'Duration', placeholder: 'e.g. 5 days' },
                    ].map(({ field, label, placeholder }) => (
                      <div key={field}>
                        <label
                          htmlFor={`medicine-${index}-${field}`}
                          className="mb-1.5 block text-sm font-semibold text-slate-700"
                        >
                          {label}{field === 'name' && <span className="text-red-600"> *</span>}
                        </label>
                        <input
                          id={`medicine-${index}-${field}`}
                          type="text"
                          value={medicine[field]}
                          onChange={(event) => updateMedicine(index, field, event.target.value)}
                          placeholder={placeholder}
                          autoComplete="off"
                          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                        />
                      </div>
                    ))}
                    <div className="sm:col-span-2 xl:col-span-4">
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(index)}
                        className="rounded-md py-1 text-sm font-semibold text-red-700 hover:text-red-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      >
                        Remove medicine
                      </button>
                    </div>
                  </fieldset>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCheckInteractions}
                disabled={checkingInteractions}
                className="mt-5 min-h-11 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
              >
                {checkingInteractions ? 'Checking interactions...' : 'Check Drug Interactions'}
              </button>

              {interactionError && (
                <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {interactionError}
                </div>
              )}

              {interactionResult && (
                <section
                  aria-live="polite"
                  className={`mt-4 rounded-xl border p-4 ${
                    hasWarnings
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : 'border-green-200 bg-green-50 text-green-950'
                  }`}
                >
                  <h3 className="font-bold">
                    {hasWarnings ? 'Potential interactions or warnings' : 'No interaction warnings returned'}
                  </h3>
                  <p className="mt-1 text-sm">
                    {interactionResult.overall_recommendation
                      || (hasWarnings
                        ? 'Review the warnings below before finalizing this prescription.'
                        : 'The interaction check did not identify any warnings.')}
                  </p>
                  {interactions.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {interactions.map((interaction, index) => (
                        <li key={`interaction-${index}`} className="rounded-lg bg-white/70 px-3 py-2 text-sm">
                          <p className="font-semibold">
                            {Array.isArray(interaction.drugs) ? interaction.drugs.join(' + ') : 'Medicine interaction'}
                            {interaction.severity ? ` · ${interaction.severity}` : ''}
                          </p>
                          {interaction.description && <p className="mt-1">{interaction.description}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {contraindications.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {contraindications.map((warning, index) => (
                        <li key={`contraindication-${index}`} className="rounded-lg bg-white/70 px-3 py-2 text-sm">
                          <p className="font-semibold">{warning.drug || 'Contraindication'}</p>
                          {warning.reason && <p className="mt-1">{warning.reason}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-xs font-medium opacity-80">
                    This AI check is advisory and does not replace clinical judgement.
                  </p>
                </section>
              )}
            </section>

            <section aria-labelledby="prescription-details-heading" className="mt-8 border-t border-slate-100 pt-7">
              <h2 id="prescription-details-heading" className="text-lg font-bold text-slate-900">
                Prescription details
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="diagnosis" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Diagnosis
                  </label>
                  <input
                    id="diagnosis"
                    type="text"
                    value={diagnosis}
                    onChange={(event) => setDiagnosis(event.target.value)}
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label htmlFor="followup-date" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Follow-up date
                  </label>
                  <input
                    id="followup-date"
                    type="date"
                    value={followupDate}
                    onChange={(event) => setFollowupDate(event.target.value)}
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="advice" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Advice
                  </label>
                  <textarea
                    id="advice"
                    rows="4"
                    value={advice}
                    onChange={(event) => setAdvice(event.target.value)}
                    className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>
            </section>

            {successMessage && (
              <div
                role="status"
                className="mt-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
              >
                <p>{successMessage}</p>
                {preparingPdf && <p className="mt-1 font-normal">Preparing prescription PDF...</p>}
                {pdfUrl && savedPrescriptionId && (
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex font-bold text-green-900 underline decoration-green-400 underline-offset-2 hover:text-green-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
                  >
                    Open prescription PDF
                  </a>
                )}
                {pdfError && (
                  <p className="mt-2 text-red-700" role="alert">
                    {pdfError}
                    {savedPrescriptionId && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => loadPrescriptionPdf(savedPrescriptionId)}
                          disabled={preparingPdf}
                          className="font-bold underline underline-offset-2 disabled:opacity-60"
                        >
                          Try again
                        </button>
                      </>
                    )}
                  </p>
                )}
              </div>
            )}

            <div className="mt-7 flex justify-end border-t border-slate-100 pt-6">
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-xl border border-blue-700 bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {saving ? 'Saving prescription...' : 'Save Prescription'}
              </button>
            </div>
          </form>
        </>
      ) : null}
    </div>
  );
}
