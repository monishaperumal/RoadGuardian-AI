const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/schema');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { identifyAuthority } = require('../services/potholeAgentPipeline');

const router = express.Router();

// GET /api/authorities - List active authorities + district/area lookup maps
router.get('/', authenticateToken, (req, res) => {
  try {
    const includeInactive = req.user.role === 'admin' && req.query.include_inactive === 'true';
    const authorities = db.prepare(`
      SELECT * FROM authorities
      ${includeInactive ? '' : 'WHERE is_active = 1'}
      ORDER BY state ASC, district ASC, area ASC
    `).all();

    const districtsMap = {};
    for (const auth of authorities) {
      if (!auth.is_active) continue;
      if (!districtsMap[auth.district]) {
        districtsMap[auth.district] = {
          state: auth.state,
          district: auth.district,
          municipalities: new Set(),
          areas: new Set(),
        };
      }
      districtsMap[auth.district].municipalities.add(auth.municipality);
      districtsMap[auth.district].areas.add(auth.area);
    }

    const districts = Object.values(districtsMap).map((d) => ({
      state: d.state,
      district: d.district,
      municipalities: Array.from(d.municipalities),
      areas: Array.from(d.areas),
    }));

    res.json({ authorities, districts });
  } catch (err) {
    console.error('List authorities error:', err);
    res.status(500).json({ error: 'Failed to load authority directory' });
  }
});

// GET /api/authorities/match - Authority Identification Agent lookup
router.get('/match', authenticateToken, (req, res) => {
  try {
    const { district, area, municipality, state } = req.query;
    const result = identifyAuthority({ district, area, municipality, state });
    res.json(result);
  } catch (err) {
    console.error('Match authority error:', err);
    res.status(500).json({ error: 'Authority matching failed' });
  }
});

// POST /api/authorities - Admin: add authority entry
router.post('/', authenticateToken, requireRole('admin'), [
  body('state').trim().notEmpty().withMessage('State is required'),
  body('district').trim().notEmpty().withMessage('District is required'),
  body('municipality').trim().notEmpty().withMessage('Municipality / Corporation is required'),
  body('area').trim().notEmpty().withMessage('Area is required'),
  body('department').trim().notEmpty().withMessage('Department is required'),
  body('officer_designation').trim().notEmpty().withMessage('Officer designation is required'),
  body('officer_name').trim().notEmpty().withMessage('Officer name is required'),
  body('official_email').trim().isEmail().withMessage('Valid official email is required'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg, errors: errors.array() });
  }

  try {
    const {
      state, district, municipality, area, department,
      officer_designation, officer_name, official_email, is_demo = 0
    } = req.body;

    const id = uuidv4();
    db.prepare(`
      INSERT INTO authorities (
        id, state, district, municipality, area, department,
        officer_designation, officer_name, official_email, is_demo, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      id, state.trim(), district.trim(), municipality.trim(), area.trim(),
      department.trim(), officer_designation.trim(), officer_name.trim(),
      official_email.trim(), is_demo ? 1 : 0
    );

    db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uuidv4(), req.user.id, 'CREATE_AUTHORITY', 'authority', id, JSON.stringify({ district, area, official_email }));

    const authority = db.prepare('SELECT * FROM authorities WHERE id = ?').get(id);
    res.status(201).json({ authority, message: 'Authority entry created' });
  } catch (err) {
    console.error('Create authority error:', err);
    res.status(500).json({ error: 'Failed to create authority entry' });
  }
});

// PUT /api/authorities/:id - Admin: update authority entry
router.put('/:id', authenticateToken, requireRole('admin'), [
  body('official_email').optional().trim().isEmail().withMessage('Valid official email is required'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg, errors: errors.array() });
  }

  try {
    const existing = db.prepare('SELECT * FROM authorities WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Authority not found' });

    const fields = ['state', 'district', 'municipality', 'area', 'department', 'officer_designation', 'officer_name', 'official_email'];
    const updates = {};
    for (const f of fields) {
      updates[f] = req.body[f] !== undefined ? String(req.body[f]).trim() : existing[f];
    }
    const isDemo = req.body.is_demo !== undefined ? (req.body.is_demo ? 1 : 0) : existing.is_demo;
    const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

    db.prepare(`
      UPDATE authorities SET
        state = ?, district = ?, municipality = ?, area = ?,
        department = ?, officer_designation = ?, officer_name = ?,
        official_email = ?, is_demo = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      updates.state, updates.district, updates.municipality, updates.area,
      updates.department, updates.officer_designation, updates.officer_name,
      updates.official_email, isDemo, isActive, req.params.id
    );

    db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uuidv4(), req.user.id, 'UPDATE_AUTHORITY', 'authority', req.params.id, JSON.stringify({ district: updates.district, area: updates.area }));

    const authority = db.prepare('SELECT * FROM authorities WHERE id = ?').get(req.params.id);
    res.json({ authority, message: 'Authority updated successfully' });
  } catch (err) {
    console.error('Update authority error:', err);
    res.status(500).json({ error: 'Failed to update authority entry' });
  }
});

// DELETE /api/authorities/:id - Admin: remove authority entry
router.delete('/:id', authenticateToken, requireRole('admin'), (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM authorities WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Authority not found' });

    db.prepare('DELETE FROM authorities WHERE id = ?').run(req.params.id);
    db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uuidv4(), req.user.id, 'DELETE_AUTHORITY', 'authority', req.params.id, JSON.stringify({ district: existing.district, area: existing.area }));

    res.json({ message: 'Authority entry deleted' });
  } catch (err) {
    console.error('Delete authority error:', err);
    res.status(500).json({ error: 'Failed to delete authority entry' });
  }
});

module.exports = router;
