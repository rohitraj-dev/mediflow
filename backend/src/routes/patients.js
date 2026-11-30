import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// POST /patients/register  — receptionist/admin registers a new patient
router.post(
  '/register',
  authenticate,
  requireRole(['receptionist', 'admin']),
  asyncHandler(async (req, res) => {
    const {
      name, phone, dob, gender, blood_group,
      allergies, chronic_conditions, insurance,
      abha_id, emergency_contact_name, emergency_contact_phone,
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ error: 'name and phone are required' });
    }

    const { data: user, error: userErr } = await supabase
      .from('users')
      .upsert({ phone, name, role: 'patient', abha_id }, { onConflict: 'phone' })
      .select()
      .single();
    if (userErr) throw userErr;

    const { data: patient, error: patientErr } = await supabase
      .from('patients')
      .upsert({
        user_id: user.id,
        dob,
        gender,
        blood_group,
        allergies: allergies || [],
        chronic_conditions: chronic_conditions || [],
        insurance: insurance || null,
        emergency_contact_name,
        emergency_contact_phone,
      }, { onConflict: 'user_id' })
      .select()
      .single();
    if (patientErr) throw patientErr;

    res.status(201).json({ user, patient });
  })
);

// GET /patients/search?q= — staff only
// NOTE: must be registered before the /:id route or Express will treat
// "search" as an :id param.
router.get(
  '/search',
  authenticate,
  requireRole(['receptionist', 'admin', 'doctor']),
  asyncHandler(async (req, res) => {
    const q = req.query.q || '';
    const { data, error } = await supabase
      .from('users')
      .select('*, patients(*)')
      .eq('role', 'patient')
      .or(`name.ilike.%${q}%,phone.ilike.%${q}%,abha_id.ilike.%${q}%`)
      .limit(20);
    if (error) throw error;
    res.json({ results: data });
  })
);

// GET /patients/:id — profile
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('patients')
      .select('*, users(*)')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;
    res.json({ patient: data });
  })
);

// PATCH /patients/:id — update profile
router.patch(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const isSelf = req.user.id === req.params.id;
    const isStaff = ['receptionist', 'admin', 'doctor'].includes(req.user.role);
    if (!isSelf && !isStaff) {
      return res.status(403).json({ error: 'Not authorized to update this patient' });
    }

    const { data, error } = await supabase
      .from('patients')
      .update(req.body)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ patient: data });
  })
);

// GET /patients/:id/history — full history across all record types
router.get(
  '/:id/history',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: patient, error } = await supabase
      .from('patients')
      .select('id')
      .eq('user_id', req.params.id)
      .maybeSingle();
    if (error) throw error;
    if (!patient) {
      return res.status(404).json({ error: 'Patient profile not found' });
    }

    const patientId = patient.id;

    const [appointments, records, prescriptions, bills] = await Promise.all([
      supabase.from('appointments').select('*').eq('patient_id', patientId).order('scheduled_at', { ascending: false }),
      supabase.from('test_records').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }),
      supabase.from('prescriptions').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }),
      supabase.from('bills').select('*').eq('patient_id', patientId).order('created_at', { ascending: false }),
    ]);

    res.json({
      patient_id: patientId,
      appointments: appointments.data || [],
      test_records: records.data || [],
      prescriptions: prescriptions.data || [],
      bills: bills.data || [],
    });
  })
);

export default router;
