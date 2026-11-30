import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const staffRoles = ['doctor', 'receptionist', 'admin'];

// POST /staff — create a staff account [admin only]
router.post(
  '/',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const {
      name,
      phone,
      role,
      specialization,
      qualification,
      reg_number,
      consultation_fee,
      available_days,
      is_available_for_emergency,
    } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    if (typeof phone !== 'string' || !/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number required' });
    }
    if (!staffRoles.includes(role)) {
      return res.status(400).json({ error: 'role must be doctor, receptionist, or admin' });
    }

    const { data: existingUser, error: existingUserError } = await supabase
      .from('users')
      .select('id')
      .eq('phone', phone)
      .maybeSingle();
    if (existingUserError) throw existingUserError;
    if (existingUser) {
      return res.status(409).json({ error: 'A user with this phone number already exists' });
    }

    const { data: user, error: userError } = await supabase
      .from('users')
      .insert({ name: name.trim(), phone, role })
      .select()
      .single();
    if (userError) {
      if (userError.code === '23505') {
        return res.status(409).json({ error: 'A user with this phone number already exists' });
      }
      throw userError;
    }

    let doctor;
    if (role === 'doctor') {
      const { data, error } = await supabase
        .from('doctors')
        .insert({
          user_id: user.id,
          specialization,
          qualification,
          reg_number,
          consultation_fee,
          available_days,
          is_available_for_emergency,
        })
        .select()
        .single();
      if (error) {
        const { error: cleanupError } = await supabase
          .from('users')
          .delete()
          .eq('id', user.id);
        if (cleanupError) {
          throw new Error(
            `Doctor profile creation failed: ${error.message}; staff user cleanup failed: ${cleanupError.message}`,
            { cause: error },
          );
        }
        throw error;
      }
      doctor = data;
    }

    res.status(201).json(doctor ? { user, doctor } : { user });
  })
);

// GET /staff — list staff accounts [admin only]
router.get(
  '/',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const role = req.query.role;
    if (role && !staffRoles.includes(role)) {
      return res.status(400).json({ error: 'role must be doctor, receptionist, or admin' });
    }

    let query = supabase
      .from('users')
      .select('*')
      .neq('role', 'patient')
      .order('created_at', { ascending: false });
    if (role) query = query.eq('role', role);

    const { data: users, error: usersError } = await query;
    if (usersError) throw usersError;

    const doctorUsers = users.filter((user) => user.role === 'doctor');
    let doctorsByUserId = new Map();
    if (doctorUsers.length > 0) {
      const { data: doctors, error: doctorsError } = await supabase
        .from('doctors')
        .select('id, user_id, specialization, qualification, reg_number, consultation_fee, is_available_for_emergency')
        .in('user_id', doctorUsers.map((user) => user.id));
      if (doctorsError) throw doctorsError;
      doctorsByUserId = new Map(doctors.map((doctor) => [doctor.user_id, doctor]));
    }

    const staff = users.map((user) => (
      user.role === 'doctor'
        ? { ...user, doctor: doctorsByUserId.get(user.id) || null }
        : user
    ));
    res.json({ staff });
  })
);

export default router;
