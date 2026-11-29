const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const multer = require('multer');
const { db } = require('../database/schema');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Configure multer for incident images
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../../data/uploads');
    require('fs').mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `incident_${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error('Only JPG, PNG, and WebP images are allowed'));
    }
    cb(null, true);
  }
});

// GET /api/incidents - Get all incidents (with filtering)
router.get('/', authenticateToken, (req, res) => {
  try {
    const { 
      hazard_type, severity, status, page = 1, limit = 20, 
      lat, lng, radius, my_reports 
    } = req.query;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (my_reports === 'true') {
      whereClause += ' AND i.user_id = ?';
      params.push(req.user.id);
    }
    if (hazard_type) { whereClause += ' AND i.hazard_type = ?'; params.push(hazard_type); }
    if (severity) { whereClause += ' AND i.severity = ?'; params.push(severity); }
    if (status) { whereClause += ' AND i.status = ?'; params.push(status); }

    const offset = (parseInt(page) - 1) * parseInt(limit);

    const incidents = db.prepare(`
      SELECT i.*, u.full_name as reporter_name
      FROM incidents i
      JOIN users u ON i.user_id = u.id
      ${whereClause}
      ORDER BY i.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    const totalCount = db.prepare(`
      SELECT COUNT(*) as count FROM incidents i ${whereClause}
    `).get(...params).count;

    res.json({
      incidents,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalCount,
        pages: Math.ceil(totalCount / parseInt(limit))
      }
    });
  } catch (err) {
    console.error('Get incidents error:', err);
    res.status(500).json({ error: 'Failed to retrieve incidents' });
  }
});

// GET /api/incidents/map - Get incidents for map (all with coords)
router.get('/map', (req, res) => {
  try {
    const { hazard_type, severity, days = 30 } = req.query;

    let whereClause = `WHERE i.latitude IS NOT NULL AND i.longitude IS NOT NULL 
                       AND i.created_at >= datetime('now', '-${parseInt(days)} days')`;
    const params = [];

    if (hazard_type) { whereClause += ' AND i.hazard_type = ?'; params.push(hazard_type); }
    if (severity) { whereClause += ' AND i.severity = ?'; params.push(severity); }

    const incidents = db.prepare(`
      SELECT i.id, i.hazard_type, i.severity, i.description, i.location_address,
             i.latitude, i.longitude, i.status, i.incident_time, i.created_at, i.upvotes
      FROM incidents i
      ${whereClause}
      ORDER BY i.created_at DESC
    `).all(...params);

    res.json({ incidents });
  } catch (err) {
    console.error('Get map incidents error:', err);
    res.status(500).json({ error: 'Failed to retrieve map data' });
  }
});

// GET /api/incidents/stats - Community stats
router.get('/stats', (req, res) => {
  try {
    const total = db.prepare('SELECT COUNT(*) as count FROM incidents').get().count;
    const byStatus = db.prepare('SELECT status, COUNT(*) as count FROM incidents GROUP BY status').all();
    const bySeverity = db.prepare('SELECT severity, COUNT(*) as count FROM incidents GROUP BY severity').all();
    const byType = db.prepare('SELECT hazard_type, COUNT(*) as count FROM incidents GROUP BY hazard_type ORDER BY count DESC').all();
    const recent = db.prepare(`
      SELECT COUNT(*) as count FROM incidents WHERE created_at >= datetime('now', '-7 days')
    `).get().count;
    const resolved = db.prepare('SELECT COUNT(*) as count FROM incidents WHERE status = ?').get('resolved').count;

    res.json({ total, byStatus, bySeverity, byType, recent, resolved });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// POST /api/incidents - Create incident
router.post('/', authenticateToken, upload.single('image'), [
  body('hazardType').isIn(['pothole', 'accident', 'waterlogging', 'poor_lighting', 'roadblock', 'debris', 'construction', 'animal', 'other'])
    .withMessage('Invalid hazard type'),
  body('severity').isIn(['low', 'moderate', 'high', 'critical']).withMessage('Invalid severity'),
  body('description').trim().isLength({ min: 10, max: 1000 }).withMessage('Description must be 10–1000 characters'),
  body('locationAddress').trim().isLength({ min: 5 }).withMessage('Location address required'),
  body('incidentTime').isISO8601().withMessage('Valid incident time required'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { hazardType, severity, description, locationAddress, latitude, longitude, incidentTime } = req.body;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const incidentId = uuidv4();

    // Basic duplicate detection - same type, same location within 100m and 24h
    if (latitude && longitude) {
      const recent = db.prepare(`
        SELECT id FROM incidents 
        WHERE hazard_type = ? 
        AND ABS(latitude - ?) < 0.001 
        AND ABS(longitude - ?) < 0.001
        AND created_at >= datetime('now', '-24 hours')
        AND id != ?
      `).get(hazardType, parseFloat(latitude), parseFloat(longitude), incidentId);

      if (recent) {
        return res.status(409).json({ 
          error: 'A similar incident was reported in this area recently.',
          duplicate_of: recent.id,
          suggestion: 'Please upvote the existing report instead.'
        });
      }
    }

    db.prepare(`
      INSERT INTO incidents (id, user_id, hazard_type, severity, description, location_address, latitude, longitude, incident_time, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incidentId, req.user.id, hazardType, severity, description,
      locationAddress, latitude ? parseFloat(latitude) : null,
      longitude ? parseFloat(longitude) : null, incidentTime, imageUrl
    );

    // Add to status history
    db.prepare(`
      INSERT INTO incident_status_history (id, incident_id, new_status, changed_by, notes)
      VALUES (?, ?, 'submitted', ?, 'Incident submitted by user')
    `).run(uuidv4(), incidentId, req.user.id);

    const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
    res.status(201).json({ incident, message: 'Incident reported successfully' });
  } catch (err) {
    console.error('Create incident error:', err);
    res.status(500).json({ error: 'Failed to submit incident report' });
  }
});

// GET /api/incidents/:id
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const incident = db.prepare(`
      SELECT i.*, u.full_name as reporter_name
      FROM incidents i LEFT JOIN users u ON i.user_id = u.id
      WHERE i.id = ?
    `).get(req.params.id);

    if (!incident) return res.status(404).json({ error: 'Incident not found' });

    const history = db.prepare(`
      SELECT h.*, u.full_name as changed_by_name
      FROM incident_status_history h LEFT JOIN users u ON h.changed_by = u.id
      WHERE h.incident_id = ? ORDER BY h.created_at ASC
    `).all(req.params.id);

    res.json({ incident, history });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve incident' });
  }
});

// POST /api/incidents/:id/upvote
router.post('/:id/upvote', authenticateToken, (req, res) => {
  try {
    db.prepare('UPDATE incidents SET upvotes = upvotes + 1 WHERE id = ?').run(req.params.id);
    const incident = db.prepare('SELECT upvotes FROM incidents WHERE id = ?').get(req.params.id);
    res.json({ upvotes: incident?.upvotes || 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to upvote' });
  }
});

module.exports = router;
