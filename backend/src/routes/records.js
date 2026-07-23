import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { claudeService } from '../services/claudeService.js';

const router = Router();
const BUCKET = process.env.STORAGE_BUCKET || 'mediflow-reports';

// POST /records — order a test [doctor, admin]
router.post(
  '/',
  authenticate,
  requireRole(['doctor', 'admin']),
  asyncHandler(async (req, res) => {
    const { patient_id, test_name, test_category, notes } = req.body;
    if (!patient_id || !test_name) {
      return res.status(400).json({ error: 'patient_id and test_name are required' });
    }

    const { data, error } = await supabase
      .from('test_records')
      .insert({
        patient_id,
        doctor_id: req.user.id,
        test_name,
        test_category,
        notes,
        status: 'ordered',
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ test_record: data });
  })
);

// PATCH /records/:id/upload — upload report file [receptionist, admin]
// Expects the frontend to have already uploaded the file to Supabase Storage
// and to pass the resulting path/signed URL + any extracted result values here.
router.patch(
  '/:id/upload',
  authenticate,
  requireRole(['receptionist', 'admin']),
  asyncHandler(async (req, res) => {
    const { report_path, result_values } = req.body;
    if (!report_path) {
      return res.status(400).json({ error: 'report_path is required (Supabase Storage path)' });
    }

    const { data: signedUrlData, error: signErr } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(report_path, 60 * 60 * 24 * 7); // 7-day signed URL
    if (signErr) throw signErr;

    const { data, error } = await supabase
      .from('test_records')
      .update({
        report_url: signedUrlData.signedUrl,
        result_values: result_values || null,
        status: 'completed',
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;

    res.json({ test_record: data });
  })
);

// GET /records/patient/:id — all records for a patient
router.get(
  '/patient/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('test_records')
      .select('*')
      .eq('patient_id', req.params.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ test_records: data });
  })
);

// POST /records/:id/summarize — AI plain-language summary of a report
router.post(
  '/:id/summarize',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: record, error } = await supabase
      .from('test_records')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;

    if (!record.result_values) {
      return res.status(400).json({ error: 'No result_values on this record to summarize yet' });
    }

    const summary = await claudeService.reportSummary({
      testName: record.test_name,
      resultValues: record.result_values,
      patientId: record.patient_id,
    });

    const { data: updated, error: updateErr } = await supabase
      .from('test_records')
      .update({ report_summary: summary })
      .eq('id', req.params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    res.json({ test_record: updated, summary });
  })
);

export default router;
