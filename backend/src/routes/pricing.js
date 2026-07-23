import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// GET /pricing — list all active services (optionally filter by category)
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    let query = supabase
      .from('services_pricing')
      .select('*')
      .eq('is_active', true);

    if (req.query.category) {
      query = query.eq('category', req.query.category);
    }

    const { data, error } = await query.order('category', { ascending: true });
    if (error) throw error;

    res.json({ services: data });
  })
);

// POST /pricing — create a new service [admin only]
router.post(
  '/',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { name, category, base_price, gst_percent, insurance_covered, description } = req.body;
    if (!name || !category || base_price === undefined) {
      return res.status(400).json({ error: 'name, category, and base_price are required' });
    }

    const { data, error } = await supabase
      .from('services_pricing')
      .insert({
        name,
        category,
        base_price,
        gst_percent: gst_percent || 18,
        insurance_covered: insurance_covered || false,
        description,
        is_active: true,
      })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json({ service: data });
  })
);

// PATCH /pricing/:id — update a service [admin only]
router.patch(
  '/:id',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { name, category, base_price, gst_percent, insurance_covered, description, is_active } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (base_price !== undefined) updates.base_price = base_price;
    if (gst_percent !== undefined) updates.gst_percent = gst_percent;
    if (insurance_covered !== undefined) updates.insurance_covered = insurance_covered;
    if (description !== undefined) updates.description = description;
    if (is_active !== undefined) updates.is_active = is_active;

    const { data, error } = await supabase
      .from('services_pricing')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;

    res.json({ service: data });
  })
);

// DELETE /pricing/:id — deactivate a service [admin only]
router.delete(
  '/:id',
  authenticate,
  requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { data, error } = await supabase
      .from('services_pricing')
      .update({ is_active: false })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;

    res.json({ service: data });
  })
);

export default router;
