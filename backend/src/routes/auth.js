import { Router } from 'express';
import axios from 'axios';
import { supabase } from '../lib/supabase.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// In-memory OTP store for dev/demo purposes.
// Production note: move this to Redis or a DB table with TTL — an in-memory
// Map will not survive server restarts or work across multiple instances.
const otpStore = new Map(); // phone -> { code, expiresAt }

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendViaMsg91(phone, otp) {
  const apiKey = process.env.MSG91_API_KEY;
  if (!apiKey) return { dev: true }; // dev mode — caller logs/returns otp directly

  await axios.post(
    'https://control.msg91.com/api/v5/otp',
    {
      template_id: process.env.MSG91_TEMPLATE_OTP,
      mobile: phone,
      otp,
    },
    { headers: { authkey: apiKey } }
  );
  return { dev: false };
}

// POST /auth/send-otp  { phone }
router.post(
  '/send-otp',
  asyncHandler(async (req, res) => {
    const { phone } = req.body;
    if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number required' });
    }

    const otp = generateOtp();
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
    otpStore.set(phone, { code: otp, expiresAt });

    const result = await sendViaMsg91(phone, otp);

    console.log(`[auth] OTP for ${phone}: ${otp}`);

    const responseBody = { message: 'OTP sent' };
    if (result.dev) {
      responseBody.dev_otp = otp; // only present when MSG91_API_KEY is unset
    }
    res.json(responseBody);
  })
);

// POST /auth/verify-otp  { phone, otp, name?, role? }
router.post(
  '/verify-otp',
  asyncHandler(async (req, res) => {
    const { phone, otp, name, role } = req.body;
    const entry = otpStore.get(phone);

    if (!entry || entry.code !== otp || Date.now() > entry.expiresAt) {
      return res.status(401).json({ error: 'Invalid or expired OTP' });
    }
    otpStore.delete(phone);

    // Find or create user
    let { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('phone', phone)
      .maybeSingle();

    if (error) throw error;

    if (!user) {
      const { data: created, error: createErr } = await supabase
        .from('users')
        .insert({ phone, name: name || 'New User', role: role || 'patient' })
        .select()
        .single();
      if (createErr) throw createErr;
      user = created;
    }

    const token = signToken(user);
    res.json({ token, user });
  })
);

// GET /auth/me
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', req.user.id)
      .single();
    if (error) throw error;

    let doctorId = null;
    if (user.role === 'doctor') {
      const { data: doctor, error: doctorError } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (doctorError) throw doctorError;
      doctorId = doctor?.id || null;
    }

    res.json({ user, doctor_id: doctorId });
  })
);

export default router;
