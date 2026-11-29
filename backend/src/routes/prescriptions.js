import { Router } from 'express';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// POST /prescriptions — write a prescription [doctor]
router.post(
  '/',
  authenticate,
  requireRole(['doctor']),
  asyncHandler(async (req, res) => {
    const { patient_id, medicines, diagnosis, advice, followup_date, appointment_id } = req.body;
    if (!patient_id || !Array.isArray(medicines) || medicines.length === 0) {
      return res.status(400).json({ error: 'patient_id and a non-empty medicines array are required' });
    }

    const { data: doctor, error: doctorError } = await supabase
      .from('doctors')
      .select('id')
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (doctorError) throw doctorError;
    if (!doctor) {
      return res.status(400).json({ error: 'Doctor profile not found' });
    }

    const { data, error } = await supabase
      .from('prescriptions')
      .insert({
        patient_id,
        doctor_id: doctor.id,
        appointment_id,
        medicines,
        diagnosis,
        advice,
        followup_date,
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ prescription: data });
  })
);

async function generatePrescriptionPdf(prescription, doctor, patient) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 800;
  const draw = (text, opts = {}) => {
    page.drawText(text, { x: opts.x ?? 40, y, size: opts.size ?? 11, font: opts.bold ? bold : font, color: rgb(0, 0, 0) });
    y -= opts.gap ?? 18;
  };

  draw('MediFlow', { size: 20, bold: true, gap: 26 });
  draw('Digital Prescription', { size: 13, bold: true, gap: 24 });
  draw(`Doctor: ${doctor?.name || '-'}  (${doctor?.specialization || '-'})`);
  draw(`Patient: ${patient?.name || '-'}`);
  draw(`Date: ${new Date(prescription.created_at).toLocaleDateString('en-IN')}`, { gap: 24 });

  if (prescription.diagnosis) draw(`Diagnosis: ${prescription.diagnosis}`, { gap: 24 });

  draw('Medicines:', { bold: true, gap: 20 });
  for (const med of prescription.medicines) {
    draw(`- ${med.name}  ${med.dosage || ''}  ${med.frequency || ''}  ${med.duration || ''}`, { size: 10 });
  }

  y -= 10;
  if (prescription.advice) draw(`Advice: ${prescription.advice}`, { gap: 20 });
  if (prescription.followup_date) draw(`Follow-up: ${new Date(prescription.followup_date).toLocaleDateString('en-IN')}`);

  return pdfDoc.save();
}

// GET /prescriptions/:id  (?format=pdf for download)
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: prescription, error } = await supabase
      .from('prescriptions')
      .select('*, patients(*, users(*)), doctors:doctor_id(*, users(*))')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;

    if (req.query.format === 'pdf') {
      const doctor = { name: prescription.doctors?.users?.name, specialization: prescription.doctors?.specialization };
      const patient = { name: prescription.patients?.users?.name };
      const pdfBytes = await generatePrescriptionPdf(prescription, doctor, patient);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="prescription-${prescription.id}.pdf"`);
      return res.send(Buffer.from(pdfBytes));
    }

    res.json({ prescription });
  })
);

// GET /prescriptions/patient/:id — history
router.get(
  '/patient/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('prescriptions')
      .select('*, doctors:doctor_id(*, users(*))')
      .eq('patient_id', req.params.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ prescriptions: data });
  })
);

export default router;
