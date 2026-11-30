import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  UserPlus,
} from 'lucide-react';
import api from '../../lib/api.js';

const emptyForm = {
  name: '',
  phone: '',
  dob: '',
  gender: '',
  blood_group: '',
  allergies: '',
  chronic_conditions: '',
  abha_id: '',
  insuranceProvider: '',
  insurancePolicyNumber: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
};

const inputClassName = 'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function Field({ id, label, description, required = false, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
      </label>
      {children}
      {description && <p id={`${id}-description`} className="mt-1.5 text-xs text-slate-500">{description}</p>}
    </div>
  );
}

function toList(value) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export default function ReceptionistRegister() {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [registeredPatient, setRegisteredPatient] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (errorMessage) setErrorMessage('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');

    const name = form.name.trim();
    const phone = form.phone.trim();
    const emergencyPhone = form.emergency_contact_phone.trim();
    const indianPhonePattern = /^[6-9]\d{9}$/;

    if (!name || !phone) {
      setErrorMessage('Full name and phone number are required.');
      return;
    }
    if (!indianPhonePattern.test(phone)) {
      setErrorMessage('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }
    if (emergencyPhone && !indianPhonePattern.test(emergencyPhone)) {
      setErrorMessage('Enter a valid 10-digit Indian emergency contact number.');
      return;
    }

    const insuranceDetails = [
      form.insuranceProvider.trim() && `Provider: ${form.insuranceProvider.trim()}`,
      form.insurancePolicyNumber.trim() && `Policy number: ${form.insurancePolicyNumber.trim()}`,
    ].filter(Boolean).join(' | ');

    setSubmitting(true);
    try {
      const response = await api.post('/patients/register', {
        name,
        phone,
        dob: form.dob || null,
        gender: form.gender || null,
        blood_group: form.blood_group || null,
        allergies: toList(form.allergies),
        chronic_conditions: toList(form.chronic_conditions),
        abha_id: form.abha_id.trim() || null,
        insurance: insuranceDetails || null,
        emergency_contact_name: form.emergency_contact_name.trim() || null,
        emergency_contact_phone: emergencyPhone || null,
      });

      setRegisteredPatient({
        id: response?.data?.patient?.id ?? response?.data?.user?.id ?? null,
      });
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.error
          || error?.response?.data?.message
          || error.message
          || 'Unable to register the patient. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterAnother = () => {
    setRegisteredPatient(null);
    setForm(emptyForm);
    setErrorMessage('');
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <UserPlus aria-hidden="true" className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Register a patient</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Create a patient profile for today’s visit. Name and a valid mobile number are required.
            </p>
          </div>
        </div>
      </header>

      {registeredPatient ? (
        <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8" aria-live="polite">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-slate-900">Patient registered successfully</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                The patient profile is ready. Continue to Tokens to add the patient to a doctor’s queue.
              </p>
              <p className="mt-4 text-sm text-slate-700">
                Patient ID:{' '}
                <span className="font-semibold text-slate-900">
                  {registeredPatient.id || 'Not included in the registration response'}
                </span>
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/receptionist/tokens"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Go to Tokens
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleRegisterAnother}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  Register another patient
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {errorMessage && (
            <div
              role="alert"
              className="mb-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {errorMessage}
            </div>
          )}

          <fieldset>
            <legend className="text-base font-semibold text-slate-900">Personal details</legend>
            <p className="mt-1 text-sm text-slate-500">Basic information used to create the patient profile.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="name" label="Full name" required>
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  value={form.name}
                  onChange={handleChange}
                  required
                  className={inputClassName}
                  placeholder="Patient’s full name"
                />
              </Field>
              <Field
                id="phone"
                label="Mobile number"
                description="10 digits, starting with 6–9."
                required
              >
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  value={form.phone}
                  onChange={handleChange}
                  required
                  className={inputClassName}
                  placeholder="9876543210"
                  aria-describedby="phone-description"
                />
              </Field>
              <Field id="dob" label="Date of birth">
                <input
                  id="dob"
                  name="dob"
                  type="date"
                  value={form.dob}
                  onChange={handleChange}
                  className={inputClassName}
                />
              </Field>
              <Field id="gender" label="Gender">
                <select
                  id="gender"
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  className={inputClassName}
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </Field>
              <Field id="blood_group" label="Blood group">
                <select
                  id="blood_group"
                  name="blood_group"
                  value={form.blood_group}
                  onChange={handleChange}
                  className={inputClassName}
                >
                  <option value="">Select blood group</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => (
                    <option key={group} value={group}>{group}</option>
                  ))}
                  <option value="Unknown">Unknown</option>
                </select>
              </Field>
              <Field id="abha_id" label="ABHA ID" description="Optional health account identifier.">
                <input
                  id="abha_id"
                  name="abha_id"
                  type="text"
                  value={form.abha_id}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="Enter ABHA ID"
                />
              </Field>
            </div>
          </fieldset>

          <fieldset className="mt-8 border-t border-slate-200 pt-7">
            <legend className="text-base font-semibold text-slate-900">Health information</legend>
            <p className="mt-1 text-sm text-slate-500">Separate multiple entries with commas.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="allergies" label="Allergies">
                <input
                  id="allergies"
                  name="allergies"
                  type="text"
                  value={form.allergies}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="e.g. Peanuts, penicillin"
                />
              </Field>
              <Field id="chronic_conditions" label="Chronic conditions">
                <input
                  id="chronic_conditions"
                  name="chronic_conditions"
                  type="text"
                  value={form.chronic_conditions}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="e.g. Asthma, diabetes"
                />
              </Field>
            </div>
          </fieldset>

          <fieldset className="mt-8 border-t border-slate-200 pt-7">
            <legend className="text-base font-semibold text-slate-900">Insurance</legend>
            <p className="mt-1 text-sm text-slate-500">Both fields are optional.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="insuranceProvider" label="Insurance provider">
                <input
                  id="insuranceProvider"
                  name="insuranceProvider"
                  type="text"
                  value={form.insuranceProvider}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="Provider name"
                />
              </Field>
              <Field id="insurancePolicyNumber" label="Policy number">
                <input
                  id="insurancePolicyNumber"
                  name="insurancePolicyNumber"
                  type="text"
                  value={form.insurancePolicyNumber}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="Policy number"
                />
              </Field>
            </div>
          </fieldset>

          <fieldset className="mt-8 border-t border-slate-200 pt-7">
            <legend className="text-base font-semibold text-slate-900">Emergency contact</legend>
            <p className="mt-1 text-sm text-slate-500">Optional contact details for urgent situations.</p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field id="emergency_contact_name" label="Contact name">
                <input
                  id="emergency_contact_name"
                  name="emergency_contact_name"
                  type="text"
                  autoComplete="name"
                  value={form.emergency_contact_name}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="Emergency contact’s name"
                />
              </Field>
              <Field
                id="emergency_contact_phone"
                label="Contact mobile number"
                description="If entered, use a 10-digit Indian mobile number."
              >
                <input
                  id="emergency_contact_phone"
                  name="emergency_contact_phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  value={form.emergency_contact_phone}
                  onChange={handleChange}
                  className={inputClassName}
                  placeholder="9876543210"
                  aria-describedby="emergency_contact_phone-description"
                />
              </Field>
            </div>
          </fieldset>

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500"><span className="text-red-600">*</span> Required fields</p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  Registering patient…
                </>
              ) : (
                <>
                  <UserPlus aria-hidden="true" className="h-4 w-4" />
                  Register patient
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
