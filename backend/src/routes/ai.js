import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { claudeService } from '../services/claudeService.js';

const router = Router();

// POST /ai/symptom-check — patient symptom triage
// { symptoms, age?, gender? }
router.post(
  '/symptom-check',
  authenticate,
  asyncHandler(async (req, res) => {
    const { symptoms, age, gender } = req.body;
    if (!symptoms) {
      return res.status(400).json({ error: 'symptoms are required' });
    }

    const result = await claudeService.symptomCheck({
      symptoms,
      age: age || 'not provided',
      gender: gender || 'not provided',
      patientId: req.user.id,
    });

    res.json({ symptom_check: result });
  })
);

// POST /ai/diagnosis-assist — doctor differential diagnosis helper [doctor only]
// { clinical_notes }
router.post(
  '/diagnosis-assist',
  authenticate,
  requireRole(['doctor']),
  asyncHandler(async (req, res) => {
    const { clinical_notes, patient_id } = req.body;
    if (!clinical_notes) {
      return res.status(400).json({ error: 'clinical_notes are required' });
    }

    const result = await claudeService.diagnosisAssist({
      clinicalNotes: clinical_notes,
      doctorId: req.user.id,
      patientId: patient_id,
    });

    res.json({ diagnosis_assist: result });
  })
);

// POST /ai/drug-check — prescription interaction + contraindication check [doctor only]
// { medicines, allergies?, chronic_conditions? }
router.post(
  '/drug-check',
  authenticate,
  requireRole(['doctor']),
  asyncHandler(async (req, res) => {
    const { medicines, allergies, chronic_conditions, patient_id } = req.body;
    if (!Array.isArray(medicines) || medicines.length === 0) {
      return res.status(400).json({ error: 'medicines array is required' });
    }

    const result = await claudeService.drugCheck({
      medicines,
      allergies: allergies || [],
      chronicConditions: chronic_conditions || [],
      doctorId: req.user.id,
      patientId: patient_id,
    });

    res.json({ drug_check: result });
  })
);

// POST /ai/report-summary — lab report plain-language summary
// { test_name, result_values }
router.post(
  '/report-summary',
  authenticate,
  asyncHandler(async (req, res) => {
    const { test_name, result_values } = req.body;
    if (!test_name || !result_values) {
      return res.status(400).json({ error: 'test_name and result_values are required' });
    }

    const result = await claudeService.reportSummary({
      testName: test_name,
      resultValues: result_values,
      patientId: req.user.id,
    });

    res.json({ report_summary: result });
  })
);

export default router;
