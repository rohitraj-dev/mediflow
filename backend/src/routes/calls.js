import { Router } from 'express';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
const DAILY_API_KEY = process.env.DAILY_API_KEY;
const DAILY_DOMAIN = process.env.DAILY_DOMAIN || 'your-domain.daily.co';

/**
 * Creates a Daily.co room via API.
 * If DAILY_API_KEY is not set, returns a mock room URL and logs a warning.
 */
async function createDailyRoom(roomName) {
  if (!DAILY_API_KEY) {
    console.log(`[calls] DAILY_API_KEY not set — using mock room URL for ${roomName}`);
    return {
      url: `https://${DAILY_DOMAIN}/${roomName}`,
      room_name: roomName,
      is_mock: true,
    };
  }

  const response = await axios.post(
    'https://api.daily.co/v1/rooms',
    {
      name: roomName,
      privacy: 'private',
      properties: {
        max_participants: 2,
      },
    },
    {
      headers: { Authorization: `Bearer ${DAILY_API_KEY}` },
    }
  );

  return {
    url: response.data.url,
    room_name: response.data.name,
    is_mock: false,
  };
}

// POST /calls/create — create a Daily.co room
router.post(
  '/create',
  authenticate,
  asyncHandler(async (req, res) => {
    const { patient_id, doctor_id, call_type } = req.body;
    if (!patient_id || !doctor_id || !call_type) {
      return res.status(400).json({ error: 'patient_id, doctor_id, and call_type are required' });
    }

    const roomName = `mediflow-${uuidv4().slice(0, 8)}`;
    const roomData = await createDailyRoom(roomName);

    const { data: callRecord, error } = await supabase
      .from('live_calls')
      .insert({
        patient_id,
        doctor_id,
        call_type,
        room_url: roomData.url,
        room_name: roomData.room_name,
        status: 'active',
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ call: callRecord, is_mock: roomData.is_mock });
  })
);

// GET /calls/:id — get call details + room URL
router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data: call, error } = await supabase
      .from('live_calls')
      .select('*, patients:patient_id(*, users(*)), doctors:doctor_id(*, users(*))')
      .eq('id', req.params.id)
      .single();
    if (error) throw error;

    res.json({ call });
  })
);

// PATCH /calls/:id/end — end a call + save notes [doctor only]
router.patch(
  '/:id/end',
  authenticate,
  requireRole(['doctor']),
  asyncHandler(async (req, res) => {
    const { notes } = req.body;

    const { data: call, error } = await supabase
      .from('live_calls')
      .update({
        status: 'completed',
        notes,
        ended_at: new Date().toISOString(),
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;

    res.json({ call });
  })
);

// GET /calls/available-doctors — list doctors available for emergency (is_available_for_emergency = true)
router.get(
  '/available-doctors',
  authenticate,
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('doctors')
      .select('*, users(*)')
      .eq('is_available_for_emergency', true);
    if (error) throw error;

    res.json({ doctors: data });
  })
);

export default router;
