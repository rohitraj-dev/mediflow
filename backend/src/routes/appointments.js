import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// GET /appointments/doctors?specialization= — list available doctors
router.get(
  '/doctors',
  authenticate,
  asyncHandler(async (req, res) => {
    let query = supabase.from('doctors').select('*, users(*)');
    if (req.query.specialization) {
      query = query.eq('specialization', req.query.specialization);
    }
    const { data, error } = await query;
    if (error) throw error;
    res.json({ doctors: data });
  })
);

// GET /appointments/queue/:docId — live OPD queue for a doctor
router.get(
  '/queue/:docId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('appointments')
      .select('*, patients(*, users(*))')
      .eq('doctor_id', req.params.docId)
      .in('status', ['booked', 'waiting', 'in_progress'])
      .order('token_number', { ascending: true });
    if (error) throw error;
    res.json({ queue: data });
  })
);

// GET /appointments/token/:id — patient token status, tokens ahead, ETA
router.get(
  '/token/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: appt, error } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;

    const { count } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('doctor_id', appt.doctor_id)
      .in('status', ['booked', 'waiting'])
      .lt('token_number', appt.token_number);

    const tokensAhead = count || 0;
    const etaMinutes = tokensAhead * 10; // ~10 min per consult, rough estimate

    res.json({ appointment: appt, tokens_ahead: tokensAhead, eta_minutes: etaMinutes });
  })
);

// POST /appointments — book appointment
router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { patient_id, doctor_id, scheduled_at, appointment_type, chief_complaint } = req.body;
    if (!patient_id || !doctor_id) {
      return res.status(400).json({ error: 'patient_id and doctor_id are required' });
    }

    // Next token number for this doctor today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { count } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('doctor_id', doctor_id)
      .gte('created_at', startOfDay.toISOString());

    const tokenNumber = (count || 0) + 1;

    const { data, error } = await supabase
      .from('appointments')
      .insert({
        patient_id,
        doctor_id,
        scheduled_at: scheduled_at || new Date().toISOString(),
        appointment_type: appointment_type || 'walk_in',
        chief_complaint,
        status: 'booked',
        token_number: tokenNumber,
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ appointment: data });
  })
);

// PATCH /appointments/:id/status — update queue status
router.patch(
  '/:id/status',
  authenticate,
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const valid = ['booked', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show'];
    if (!valid.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${valid.join(', ')}` });
    }

    const { data, error } = await supabase
      .from('appointments')
      .update({ status })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ appointment: data });
  })
);

// DELETE /appointments/:id — cancel
router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('appointments')
      .update({ status: 'cancelled' })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ appointment: data });
  })
);

export default router;
