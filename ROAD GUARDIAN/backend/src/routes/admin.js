const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/schema');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// All admin routes require admin role
router.use(authenticateToken, requireRole('admin'));

// GET /api/admin/dashboard
router.get('/dashboard', (req, res) => {
  try {
    const stats = {
      users: db.prepare('SELECT COUNT(*) as count FROM users').get().count,
      activeUsers: db.prepare('SELECT COUNT(*) as count FROM users WHERE is_active = 1').get().count,
      totalIncidents: db.prepare('SELECT COUNT(*) as count FROM incidents').get().count,
      pendingReview: db.prepare('SELECT COUNT(*) as count FROM incidents WHERE status = ?').get('submitted').count,
      resolvedIncidents: db.prepare('SELECT COUNT(*) as count FROM incidents WHERE status = ?').get('resolved').count,
      recentIncidents: db.prepare('SELECT COUNT(*) as count FROM incidents WHERE created_at >= datetime(\'now\', \'-7 days\')').get().count,
      byType: db.prepare('SELECT hazard_type, COUNT(*) as count FROM incidents GROUP BY hazard_type').all(),
      byStatus: db.prepare('SELECT status, COUNT(*) as count FROM incidents GROUP BY status').all(),
      bySeverity: db.prepare('SELECT severity, COUNT(*) as count FROM incidents GROUP BY severity').all(),
    };

    const recentReports = db.prepare(`
      SELECT i.*, u.full_name as reporter_name, u.email as reporter_email
      FROM incidents i LEFT JOIN users u ON i.user_id = u.id
      ORDER BY i.created_at DESC LIMIT 10
    `).all();

    const recentActions = db.prepare(`
      SELECT al.*, u.full_name as admin_name
      FROM admin_audit_logs al LEFT JOIN users u ON al.admin_id = u.id
      ORDER BY al.created_at DESC LIMIT 20
    `).all();

    res.json({ stats, recentReports, recentActions });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

// GET /api/admin/incidents
router.get('/incidents', (req, res) => {
  const { status, hazard_type, severity, page = 1, limit = 20, search } = req.query;
  
  let whereClause = 'WHERE 1=1';
  const params = [];

  if (status) { whereClause += ' AND i.status = ?'; params.push(status); }
  if (hazard_type) { whereClause += ' AND i.hazard_type = ?'; params.push(hazard_type); }
  if (severity) { whereClause += ' AND i.severity = ?'; params.push(severity); }
  if (search) {
    whereClause += ' AND (i.description LIKE ? OR i.location_address LIKE ? OR u.full_name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const offset = (parseInt(page) - 1) * parseInt(limit);

  const incidents = db.prepare(`
    SELECT i.*, u.full_name as reporter_name, u.email as reporter_email
    FROM incidents i LEFT JOIN users u ON i.user_id = u.id
    ${whereClause}
    ORDER BY i.created_at DESC LIMIT ? OFFSET ?
  `).all(...params, parseInt(limit), offset);

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM incidents i LEFT JOIN users u ON i.user_id = u.id ${whereClause}
  `).get(...params).count;

  res.json({ incidents, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
});

// PUT /api/admin/incidents/:id/status
router.put('/incidents/:id/status', (req, res) => {
  const { status, notes } = req.body;
  const validStatuses = ['submitted', 'under_review', 'verified', 'resolved', 'rejected'];
  
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!incident) return res.status(404).json({ error: 'Incident not found' });

  db.prepare('UPDATE incidents SET status = ?, admin_notes = ?, updated_at = datetime(\'now\') WHERE id = ?')
    .run(status, notes || null, req.params.id);

  db.prepare('INSERT INTO incident_status_history (id, incident_id, old_status, new_status, changed_by, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uuidv4(), req.params.id, incident.status, status, req.user.id, notes || null);

  // Audit log
  db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uuidv4(), req.user.id, 'UPDATE_STATUS', 'incident', req.params.id, JSON.stringify({ old: incident.status, new: status, notes }));

  res.json({ message: `Incident status updated to ${status}` });
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  const { role, page = 1, limit = 20, search } = req.query;
  
  let whereClause = 'WHERE 1=1';
  const params = [];

  if (role) { whereClause += ' AND role = ?'; params.push(role); }
  if (search) {
    whereClause += ' AND (full_name LIKE ? OR email LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const users = db.prepare(`
    SELECT id, full_name, email, phone, role, is_active, created_at
    FROM users ${whereClause}
    ORDER BY created_at DESC LIMIT ? OFFSET ?
  `).all(...params, parseInt(limit), offset);

  const total = db.prepare(`SELECT COUNT(*) as count FROM users ${whereClause}`).get(...params).count;
  res.json({ users, pagination: { page: parseInt(page), limit: parseInt(limit), total } });
});

// PUT /api/admin/users/:id/role
router.put('/users/:id/role', (req, res) => {
  const { role } = req.body;
  const validRoles = ['user', 'responder', 'admin'];

  if (!validRoles.includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot change your own role' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  
  db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uuidv4(), req.user.id, 'UPDATE_ROLE', 'user', req.params.id, JSON.stringify({ old: user.role, new: role }));

  res.json({ message: `User role updated to ${role}` });
});

// PUT /api/admin/users/:id/status
router.put('/users/:id/status', (req, res) => {
  const { isActive } = req.body;
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'Cannot deactivate yourself' });

  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, req.params.id);
  
  db.prepare('INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)')
    .run(uuidv4(), req.user.id, isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER', 'user', req.params.id, '{}');

  res.json({ message: `User ${isActive ? 'activated' : 'deactivated'}` });
});

// GET /api/admin/analytics
router.get('/analytics', (req, res) => {
  const { days = 30 } = req.query;

  const daily = db.prepare(`
    SELECT date(created_at) as date, COUNT(*) as count, 
           SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
           SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high
    FROM incidents 
    WHERE created_at >= datetime('now', '-${parseInt(days)} days')
    GROUP BY date(created_at)
    ORDER BY date ASC
  `).all();

  const hotspots = db.prepare(`
    SELECT location_address, COUNT(*) as reports, 
           MAX(severity) as max_severity,
           GROUP_CONCAT(DISTINCT hazard_type) as types
    FROM incidents
    WHERE latitude IS NOT NULL
    GROUP BY location_address
    HAVING COUNT(*) > 1
    ORDER BY reports DESC
    LIMIT 10
  `).all();

  res.json({ daily, hotspots });
});

module.exports = router;
