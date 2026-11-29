const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/schema');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/profile
router.get('/profile', authenticateToken, (req, res) => {
  const { password_hash, ...safeUser } = req.user;
  const preferences = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(req.user.id);
  const emergencyContacts = db.prepare('SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY is_primary DESC').all(req.user.id);
  const savedRoutes = db.prepare('SELECT * FROM saved_routes WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);

  res.json({ user: safeUser, preferences, emergencyContacts, savedRoutes });
});

// PUT /api/users/profile
router.put('/profile', authenticateToken, [
  body('fullName').optional().trim().isLength({ min: 2, max: 100 }),
  body('phone').optional({ values: 'falsy' }).isMobilePhone('any'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { fullName, phone } = req.body;
  const updates = [];
  const values = [];

  if (fullName) { updates.push('full_name = ?'); values.push(fullName); }
  if (phone !== undefined) { updates.push('phone = ?'); values.push(phone || null); }

  if (updates.length === 0) return res.status(400).json({ error: 'No valid fields to update' });

  updates.push('updated_at = datetime(\'now\')');
  values.push(req.user.id);

  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  const updated = db.prepare('SELECT id, full_name, email, phone, role, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: updated, message: 'Profile updated' });
});

// PUT /api/users/change-password
router.put('/change-password', authenticateToken, [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('New password must contain uppercase, lowercase, and number'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg, errors: errors.array() });

  const { currentPassword, newPassword } = req.body;

  try {
    const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?')
      .run(newHash, req.user.id);

    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// POST /api/users/emergency-contacts
router.post('/emergency-contacts', authenticateToken, [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name is required'),
  body('phone').isMobilePhone('any').withMessage('Valid phone required'),
  body('relationship').trim().isLength({ min: 2, max: 50 }).withMessage('Relationship is required'),
  body('isPrimary').optional().isBoolean(),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, phone, relationship, isPrimary } = req.body;

  // Check limit
  const count = db.prepare('SELECT COUNT(*) as count FROM emergency_contacts WHERE user_id = ?').get(req.user.id);
  if (count.count >= 5) return res.status(400).json({ error: 'Maximum 5 emergency contacts allowed' });

  if (isPrimary) {
    db.prepare('UPDATE emergency_contacts SET is_primary = 0 WHERE user_id = ?').run(req.user.id);
  }

  const id = uuidv4();
  db.prepare('INSERT INTO emergency_contacts (id, user_id, name, phone, relationship, is_primary) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, req.user.id, name, phone, relationship, isPrimary ? 1 : 0);

  const contact = db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(id);
  res.status(201).json({ contact, message: 'Emergency contact added' });
});

// DELETE /api/users/emergency-contacts/:id
router.delete('/emergency-contacts/:id', authenticateToken, (req, res) => {
  const result = db.prepare('DELETE FROM emergency_contacts WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Contact not found' });
  res.json({ message: 'Contact removed' });
});

// PUT /api/users/preferences
router.put('/preferences', authenticateToken, (req, res) => {
  const { notification_email, notification_push, notification_sms, privacy_share_location } = req.body;

  db.prepare(`
    INSERT INTO user_preferences (id, user_id, notification_email, notification_push, notification_sms, privacy_share_location)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      notification_email = excluded.notification_email,
      notification_push = excluded.notification_push,
      notification_sms = excluded.notification_sms,
      privacy_share_location = excluded.privacy_share_location,
      updated_at = datetime('now')
  `).run(uuidv4(), req.user.id,
    notification_email ? 1 : 0,
    notification_push ? 1 : 0,
    notification_sms ? 1 : 0,
    privacy_share_location ? 1 : 0
  );

  res.json({ message: 'Preferences updated' });
});

// POST /api/users/saved-routes
router.post('/saved-routes', authenticateToken, [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('origin').trim().isLength({ min: 3 }),
  body('destination').trim().isLength({ min: 3 }),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, origin, destination, originCoords, destinationCoords } = req.body;
  const id = uuidv4();

  db.prepare('INSERT INTO saved_routes (id, user_id, name, origin, destination, origin_coords, destination_coords) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, req.user.id, name, origin, destination, 
      originCoords ? JSON.stringify(originCoords) : null,
      destinationCoords ? JSON.stringify(destinationCoords) : null);

  const route = db.prepare('SELECT * FROM saved_routes WHERE id = ?').get(id);
  res.status(201).json({ route });
});

// DELETE /api/users/saved-routes/:id
router.delete('/saved-routes/:id', authenticateToken, (req, res) => {
  const result = db.prepare('DELETE FROM saved_routes WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Route not found' });
  res.json({ message: 'Route removed' });
});

// GET /api/users/notifications
router.get('/notifications', authenticateToken, (req, res) => {
  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.user.id);
  const unreadCount = db.prepare('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).count;
  res.json({ notifications, unreadCount });
});

// PUT /api/users/notifications/:id/read
router.put('/notifications/:id/read', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ message: 'Notification marked as read' });
});

// PUT /api/users/notifications/read-all
router.put('/notifications/read-all', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ message: 'All notifications marked as read' });
});

module.exports = router;
