import { Router } from 'express';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// POST /billing — create a bill [receptionist, admin]
// { patient_id, items: [{ service_id, quantity, base_price|unit_price, gst_percent }], discount? }
router.post(
  '/',
  authenticate,
  requireRole(['receptionist', 'admin']),
  asyncHandler(async (req, res) => {
    const { patient_id, items, discount } = req.body;
    if (!patient_id || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'patient_id and items array are required' });
    }

    // Calculate subtotal and GST using each service's rate.
    let subtotal = 0;
    let gstTotal = 0;
    for (const item of items) {
      const basePrice = item.base_price ?? item.unit_price ?? 0;
      const quantity = item.quantity ?? 1;
      const gstPercent = item.gst_percent ?? 0;
      subtotal += basePrice * quantity;
      gstTotal += (basePrice * quantity * gstPercent) / 100;
    }

    const gstPercent = subtotal === 0 ? 0 : (gstTotal / subtotal) * 100;
    const total = subtotal + gstTotal - (discount || 0);

    // Generate invoice number: INVOICE-YYYYMMDD-XXXXXX
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
    const invoiceNumber = `INVOICE-${dateStr}-${randomStr}`;

    const { data: bill, error } = await supabase
      .from('bills')
      .insert({
        patient_id,
        items,
        subtotal,
        gst_percent: gstPercent,
        gst_total: gstTotal,
        discount: discount || 0,
        total,
        payment_status: 'pending',
        invoice_number: invoiceNumber,
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ bill });
  })
);

// PATCH /billing/:id/pay — record payment
// { payment_method, amount? }
router.patch(
  '/:id/pay',
  authenticate,
  asyncHandler(async (req, res) => {
    const { payment_method, amount } = req.body;
    if (!payment_method) {
      return res.status(400).json({ error: 'payment_method is required' });
    }

    const { data: bill, error: fetchErr } = await supabase
      .from('bills')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (fetchErr) throw fetchErr;

    // If amount provided, ensure it matches the bill total
    const payAmount = amount || bill.total;
    if (payAmount < bill.total) {
      return res.status(400).json({ error: 'Payment amount must equal or exceed bill total' });
    }

    const { data: updated, error: updateErr } = await supabase
      .from('bills')
      .update({
        payment_status: 'completed',
        payment_method,
        payment_date: new Date().toISOString(),
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    res.json({ bill: updated });
  })
);

async function generateInvoicePdf(bill, patient) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 800;
  const draw = (text, opts = {}) => {
    page.drawText(text, { x: opts.x ?? 40, y, size: opts.size ?? 11, font: opts.bold ? bold : font, color: rgb(0, 0, 0) });
    y -= opts.gap ?? 18;
  };

  // Header
  draw('MediFlow', { size: 20, bold: true, gap: 26 });
  draw('GST Invoice', { size: 13, bold: true, gap: 24 });

  // Invoice details
  draw(`Invoice Number: ${bill.invoice_number}`);
  draw(`Date: ${new Date(bill.created_at).toLocaleDateString('en-IN')}`, { gap: 24 });

  // Patient info
  draw('Bill To:', { bold: true, gap: 14 });
  draw(`Patient: ${patient?.name || '-'}`);
  draw(`Phone: ${patient?.phone || '-'}`, { gap: 24 });

  // Items table header
  draw('Description                              Qty    Rate       Amount', { size: 10, bold: true, gap: 14 });

  // Items
  if (Array.isArray(bill.items)) {
    for (const item of bill.items) {
      const amount = (item.unit_price || 0) * (item.quantity || 1);
      const desc = item.service_name || 'Service';
      draw(`${desc.padEnd(35)} ${String(item.quantity || 1).padEnd(6)} ${String(item.unit_price || 0).padEnd(8)} ${amount}`, { size: 9 });
    }
  }

  y -= 10;

  // Totals
  draw('─'.repeat(70), { size: 9, gap: 12 });
  draw(`Subtotal:                                                      ${bill.subtotal}`, { size: 10, gap: 14 });
  draw(`GST (18%):                                                       ${bill.gst_total}`, { size: 10 });
  if (bill.discount) {
    draw(`Discount:                                                         -${bill.discount}`, { size: 10 });
  }
  draw('─'.repeat(70), { size: 9, gap: 12 });
  draw(`Total Amount Due:                                            ₹ ${bill.total}`, { size: 11, bold: true, gap: 24 });

  // Payment status
  const statusText = bill.payment_status === 'completed' ? 'PAID' : 'PENDING';
  const statusColor = bill.payment_status === 'completed' ? rgb(0, 128, 0) : rgb(255, 0, 0);
  draw(`Status: ${statusText}`, { size: 11, bold: true, gap: 26 });

  if (bill.payment_method && bill.payment_status === 'completed') {
    draw(`Paid via: ${bill.payment_method}`, { gap: 14 });
    draw(`Payment Date: ${new Date(bill.payment_date).toLocaleDateString('en-IN')}`);
  }

  return pdfDoc.save();
}

// GET /billing/:id/invoice — download invoice as PDF
router.get(
  '/:id/invoice',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: bill, error } = await supabase
      .from('bills')
      .select('*, patients:patient_id(*, users(*))')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;

    const patient = { name: bill.patients?.users?.name, phone: bill.patients?.users?.phone };
    const pdfBytes = await generateInvoicePdf(bill, patient);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${bill.invoice_number}.pdf"`);
    return res.send(Buffer.from(pdfBytes));
  })
);

// GET /billing/patient/:id — patient billing history
router.get(
  '/patient/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('bills')
      .select('*')
      .eq('patient_id', req.params.id)
      .order('created_at', { ascending: false });
    if (error) throw error;

    res.json({ bills: data });
  })
);

// GET /billing/receptionist-summary — today's billing and registration stats
router.get(
  '/receptionist-summary',
  authenticate,
  requireRole(['receptionist', 'admin']),
  asyncHandler(async (req, res) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfDay);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    const [paidBillsResult, pendingBillsResult, registeredPatientsResult] = await Promise.all([
      supabase
        .from('bills')
        .select('total')
        .eq('payment_status', 'paid')
        .gte('created_at', startOfDay.toISOString())
        .lt('created_at', startOfTomorrow.toISOString()),
      supabase
        .from('bills')
        .select('*', { count: 'exact', head: true })
        .eq('payment_status', 'pending'),
      supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'patient')
        .gte('created_at', startOfDay.toISOString())
        .lt('created_at', startOfTomorrow.toISOString()),
    ]);

    if (paidBillsResult.error) throw paidBillsResult.error;
    if (pendingBillsResult.error) throw pendingBillsResult.error;
    if (registeredPatientsResult.error) throw registeredPatientsResult.error;

    const todayRevenue = paidBillsResult.data.reduce((sum, bill) => sum + Number(bill.total || 0), 0);

    res.json({
      todayRevenue,
      pendingBillsCount: pendingBillsResult.count || 0,
      patientsRegisteredToday: registeredPatientsResult.count || 0,
    });
  })
);

// GET /billing/admin-summary — dashboard totals [admin only]
router.get(
  '/admin-summary',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (_req, res) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - 6);

    const firstMonth = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const toDateKey = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const [
      patientsResult,
      doctorsResult,
      todayBillsResult,
      todayAppointmentsResult,
      weeklyAppointmentsResult,
      monthlyBillsResult,
    ] = await Promise.all([
      supabase.from('patients').select('*', { count: 'exact', head: true }),
      supabase.from('doctors').select('*', { count: 'exact', head: true }),
      supabase
        .from('bills')
        .select('total')
        .eq('payment_status', 'completed')
        .gte('payment_date', today.toISOString())
        .lt('payment_date', tomorrow.toISOString()),
      supabase
        .from('appointments')
        .select('*', { count: 'exact', head: true })
        .gte('scheduled_at', today.toISOString())
        .lt('scheduled_at', tomorrow.toISOString()),
      supabase
        .from('appointments')
        .select('scheduled_at')
        .gte('scheduled_at', weekStart.toISOString())
        .lt('scheduled_at', tomorrow.toISOString()),
      supabase
        .from('bills')
        .select('total, payment_date')
        .eq('payment_status', 'completed')
        .gte('payment_date', firstMonth.toISOString())
        .lt('payment_date', nextMonth.toISOString()),
    ]);

    for (const result of [
      patientsResult,
      doctorsResult,
      todayBillsResult,
      todayAppointmentsResult,
      weeklyAppointmentsResult,
      monthlyBillsResult,
    ]) {
      if (result.error) throw result.error;
    }

    const weeklyCounts = new Map();
    for (const appointment of weeklyAppointmentsResult.data) {
      const day = toDateKey(new Date(appointment.scheduled_at));
      weeklyCounts.set(day, (weeklyCounts.get(day) || 0) + 1);
    }
    const weeklyAppointments = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + index);
      const day = toDateKey(date);
      return { day, count: weeklyCounts.get(day) || 0 };
    });

    const monthlyTotals = new Map();
    for (const bill of monthlyBillsResult.data) {
      const paymentDate = new Date(bill.payment_date);
      const month = `${paymentDate.getFullYear()}-${String(paymentDate.getMonth() + 1).padStart(2, '0')}`;
      monthlyTotals.set(month, (monthlyTotals.get(month) || 0) + Number(bill.total || 0));
    }
    const monthlyRevenue = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
      const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return { month, total: monthlyTotals.get(month) || 0 };
    });

    res.json({
      total_patients: patientsResult.count || 0,
      total_doctors: doctorsResult.count || 0,
      today_revenue: todayBillsResult.data.reduce((sum, bill) => sum + Number(bill.total || 0), 0),
      today_appointments: todayAppointmentsResult.count || 0,
      weekly_appointments: weeklyAppointments,
      monthly_revenue: monthlyRevenue,
    });
  })
);

// GET /billing/analytics — revenue trend and specialty breakdown [admin only]
router.get(
  '/analytics',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (_req, res) => {
    const today = new Date();
    const firstMonth = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const toMonthKey = (date) => (
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    );

    const [appointmentsResult, trendBillsResult] = await Promise.all([
      supabase.from('appointments').select('doctors(specialization)'),
      supabase
        .from('bills')
        .select('total, payment_date')
        .eq('payment_status', 'completed')
        .gte('payment_date', firstMonth.toISOString())
        .lt('payment_date', nextMonth.toISOString()),
    ]);

    for (const result of [appointmentsResult, trendBillsResult]) {
      if (result.error) throw result.error;
    }

    const monthlyTotals = new Map();
    for (const bill of trendBillsResult.data) {
      const month = toMonthKey(new Date(bill.payment_date));
      monthlyTotals.set(month, (monthlyTotals.get(month) || 0) + Number(bill.total || 0));
    }
    const revenueTrend = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
      const month = toMonthKey(date);
      return { month, total: monthlyTotals.get(month) || 0 };
    });

    const specialties = new Map();
    for (const appointment of appointmentsResult.data) {
      const specialization = appointment.doctors?.specialization ?? null;
      const specialty = specialties.get(specialization) || {
        specialization,
        appointment_count: 0,
      };
      specialty.appointment_count += 1;
      specialties.set(specialization, specialty);
    }

    res.json({
      revenue_trend: revenueTrend,
      speciality_breakdown: Array.from(specialties.values()),
    });
  })
);

// GET /billing/summary — revenue summary with date range [admin only]
// ?start_date=2024-01-01&end_date=2024-12-31
router.get(
  '/summary',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { start_date, end_date } = req.query;

    let query = supabase
      .from('bills')
      .select('*')
      .eq('payment_status', 'completed');

    if (start_date) {
      query = query.gte('payment_date', start_date);
    }
    if (end_date) {
      query = query.lte('payment_date', end_date);
    }

    const { data, error } = await query.order('payment_date', { ascending: false });
    if (error) throw error;

    // Calculate summary stats
    const totalRevenue = data.reduce((sum, bill) => sum + bill.total, 0);
    const totalGst = data.reduce((sum, bill) => sum + bill.gst_total, 0);
    const billCount = data.length;
    const avgBillValue = billCount > 0 ? Math.round(totalRevenue / billCount) : 0;

    res.json({
      summary: {
        period: { start_date, end_date },
        bill_count: billCount,
        total_revenue: totalRevenue,
        total_gst: totalGst,
        avg_bill_value: avgBillValue,
      },
      bills: data,
    });
  })
);

export default router;
