const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../database/schema');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { getEmailConfigStatus, isValidEmail, sendComplaintEmail } = require('../services/emailService');
const {
  computeRiskMetrics,
  resolveGisLocation,
  identifyAuthority,
  generateNextComplaintCode,
  buildComplaintEmailTemplate,
  buildAgentTrace,
} = require('../services/potholeAgentPipeline');

const router = express.Router();

// GET /api/complaints/email-status - Safe SMTP configuration status (no secrets)
router.get('/email-status', authenticateToken, (req, res) => {
  res.json(getEmailConfigStatus());
});

// GET /api/complaints/map - Interactive GIS map markers for pothole complaints
router.get('/map', (req, res) => {
  try {
    const { district, priority, repair_status, email_status } = req.query;
    let whereClause = 'WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL';
    const params = [];

    if (district) { whereClause += ' AND c.district = ?'; params.push(district); }
    if (priority) { whereClause += ' AND c.repair_priority = ?'; params.push(priority); }
    if (repair_status) { whereClause += ' AND c.repair_status = ?'; params.push(repair_status); }
    if (email_status) { whereClause += ' AND c.email_status = ?'; params.push(email_status); }

    const complaints = db.prepare(`
      SELECT c.id, c.complaint_code, c.detection_result, c.severity_level, c.severity_score,
             c.risk_score, c.repair_priority, c.suggested_urgency, c.state, c.district,
             c.municipality, c.area, c.road_name, c.latitude, c.longitude,
             c.recipient_name, c.recipient_designation, c.recipient_email,
             c.email_status, c.complaint_status, c.repair_status, c.image_url, c.created_at
      FROM pothole_complaints c
      ${whereClause}
      ORDER BY c.risk_score DESC, c.created_at DESC
    `).all(...params);

    res.json({ complaints });
  } catch (err) {
    console.error('Get complaint map error:', err);
    res.status(500).json({ error: 'Failed to retrieve complaint GIS map data' });
  }
});

// POST /api/complaints/prepare - Run GIS -> Authority -> Complaint Generation agents to build preview
router.post('/prepare', authenticateToken, async (req, res) => {
  try {
    const { analysis = {}, location = {}, manualAuthority } = req.body;

    const gisResult = await resolveGisLocation({
      latitude: location.latitude,
      longitude: location.longitude,
      state: location.state,
      district: location.district,
      municipality: location.municipality,
      area: location.area,
      roadName: location.road_name,
    });

    const resolvedLocation = gisResult.location;
    const risk = computeRiskMetrics(analysis, gisResult, gisResult.weatherImpact);

    const authorityMatch = identifyAuthority({
      state: resolvedLocation.state,
      district: resolvedLocation.district,
      municipality: resolvedLocation.municipality,
      area: resolvedLocation.area,
    });

    const effectiveAuthority = authorityMatch.authority || (manualAuthority ? {
      id: null,
      department: manualAuthority.department || 'Road Maintenance Authority',
      officer_designation: manualAuthority.officer_designation || 'Concerned Road Officer',
      officer_name: manualAuthority.officer_name || 'Concerned Official',
      official_email: manualAuthority.official_email || '',
      municipality: resolvedLocation.municipality,
    } : null);

    const previewCode = generateNextComplaintCode();
    const draft = buildComplaintEmailTemplate({
      complaintCode: previewCode,
      analysis,
      risk,
      location: resolvedLocation,
      authority: effectiveAuthority,
      reporter: req.user,
    });

    const emailConfig = getEmailConfigStatus();
    const agentTrace = buildAgentTrace({
      mode: analysis.mode || 'demo',
      authorityMatched: authorityMatch.matched,
      emailStatus: 'Draft',
    });

    res.json({
      preview_complaint_code: previewCode,
      location: resolvedLocation,
      gis_context: {
        nearby_complaints: gisResult.nearbyComplaintsCount,
        nearby_incidents: gisResult.nearbyIncidentsCount,
        weather_impact: gisResult.weatherImpact,
      },
      risk,
      authority_match: authorityMatch,
      draft: {
        subject: draft.subject,
        body: draft.body,
        recipient_email: effectiveAuthority?.official_email || '',
        recipient_name: effectiveAuthority?.officer_name || '',
        recipient_designation: effectiveAuthority?.officer_designation || '',
        recipient_department: effectiveAuthority?.department || '',
      },
      email_config: emailConfig,
      agent_trace: agentTrace,
    });
  } catch (err) {
    console.error('Prepare complaint error:', err);
    res.status(500).json({ error: 'Failed to prepare complaint draft' });
  }
});

// GET /api/complaints - List complaints with search and filters
router.get('/', authenticateToken, (req, res) => {
  try {
    const {
      district, priority, email_status, repair_status,
      search, my_only, page = 1, limit = 20
    } = req.query;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (my_only === 'true') {
      whereClause += ' AND c.user_id = ?';
      params.push(req.user.id);
    }
    if (district) {
      whereClause += ' AND c.district = ?';
      params.push(district);
    }
    if (priority) {
      whereClause += ' AND c.repair_priority = ?';
      params.push(priority);
    }
    if (email_status) {
      whereClause += ' AND c.email_status = ?';
      params.push(email_status);
    }
    if (repair_status) {
      whereClause += ' AND c.repair_status = ?';
      params.push(repair_status);
    }
    if (search) {
      whereClause += ' AND (c.complaint_code LIKE ? OR c.road_name LIKE ? OR c.area LIKE ? OR c.district LIKE ? OR c.recipient_email LIKE ?)';
      const q = `%${search.trim()}%`;
      params.push(q, q, q, q, q);
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    const complaints = db.prepare(`
      SELECT c.*, u.full_name as reporter_name
      FROM pothole_complaints c
      LEFT JOIN users u ON c.user_id = u.id
      ${whereClause}
      ORDER BY c.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limitNum, offset);

    const total = db.prepare(`
      SELECT COUNT(*) as count FROM pothole_complaints c ${whereClause}
    `).get(...params).count;

    const districts = db.prepare('SELECT DISTINCT district FROM pothole_complaints ORDER BY district ASC')
      .all().map(r => r.district);

    res.json({
      complaints,
      districts,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('List complaints error:', err);
    res.status(500).json({ error: 'Failed to retrieve complaint history' });
  }
});

// GET /api/complaints/:id - Get single complaint
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const complaint = db.prepare(`
      SELECT c.*, u.full_name as reporter_name, u.email as reporter_email
      FROM pothole_complaints c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE c.id = ? OR c.complaint_code = ?
    `).get(req.params.id, req.params.id);

    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    res.json({ complaint });
  } catch (err) {
    console.error('Get complaint error:', err);
    res.status(500).json({ error: 'Failed to load complaint' });
  }
});

// POST /api/complaints - Persist complaint and optionally attempt email delivery
router.post('/', authenticateToken, [
  body('state').trim().notEmpty().withMessage('State is required'),
  body('district').trim().notEmpty().withMessage('District is required'),
  body('municipality').trim().notEmpty().withMessage('City / Municipality is required'),
  body('area').trim().notEmpty().withMessage('Area / Locality is required'),
  body('road_name').trim().notEmpty().withMessage('Road name is required'),
  body('recipient_email').trim().isEmail().withMessage('Valid recipient email is required'),
  body('email_subject').trim().isLength({ min: 5 }).withMessage('Email subject is required'),
  body('email_body').trim().isLength({ min: 20 }).withMessage('Email body is required'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg, errors: errors.array() });
  }

  try {
    const {
      image_url,
      detection_result = 'Pothole / Road Surface Damage',
      confidence = 80,
      severity_level = 'high',
      severity_score = 75,
      risk_score = 78,
      traffic_info = '',
      weather_impact = '',
      estimated_repair_cost = '',
      recommended_repair_action = '',
      repair_priority = 'P2 - High',
      suggested_urgency = 'High (Within 48–72 Hours)',
      state,
      district,
      municipality,
      area,
      road_name,
      latitude,
      longitude,
      authority_id = null,
      recipient_department = '',
      recipient_designation = '',
      recipient_name = '',
      recipient_email,
      is_manual_recipient = false,
      email_subject,
      email_body,
      send_email = true,
      ai_analysis = {},
    } = req.body;

    if (!isValidEmail(recipient_email)) {
      return res.status(400).json({ error: 'Invalid recipient email address' });
    }

    const id = uuidv4();
    const complaintCode = generateNextComplaintCode();
    const lat = latitude !== undefined && latitude !== null && latitude !== '' ? parseFloat(latitude) : null;
    const lng = longitude !== undefined && longitude !== null && longitude !== '' ? parseFloat(longitude) : null;

    // Replace any preview code placeholder if user kept it, ensuring subject/body reflect final code
    const normalizedSubject = email_subject.replace(/RG-\d{4}-\d{5}/g, complaintCode);
    const normalizedBody = email_body.replace(/RG-\d{4}-\d{5}/g, complaintCode);

    let emailDelivery = {
      attempted: false,
      delivered: false,
      status: 'Draft',
      error: null,
      messageId: null,
    };

    if (send_email) {
      emailDelivery = await sendComplaintEmail({
        to: recipient_email,
        subject: normalizedSubject,
        body: normalizedBody,
        imageUrl: image_url,
        complaintCode,
      });
    }

    const emailStatus = emailDelivery.status; // 'Draft' | 'Sent' | 'Failed'
    const complaintStatus = emailStatus === 'Sent' ? 'Submitted' : 'Draft';
    const repairStatus = 'Reported';
    const sentAt = emailStatus === 'Sent' ? new Date().toISOString() : null;

    const trace = buildAgentTrace({
      mode: ai_analysis?.mode || 'demo',
      authorityMatched: Boolean(authority_id),
      emailStatus,
    });

    db.prepare(`
      INSERT INTO pothole_complaints (
        id, complaint_code, user_id, image_url, detection_result, confidence,
        severity_level, severity_score, risk_score, traffic_info, weather_impact,
        estimated_repair_cost, recommended_repair_action, repair_priority, suggested_urgency,
        state, district, municipality, area, road_name, latitude, longitude,
        authority_id, recipient_department, recipient_designation, recipient_name,
        recipient_email, is_manual_recipient, email_subject, email_body,
        email_status, email_error, email_message_id, sent_at,
        complaint_status, repair_status, ai_analysis_json, agent_trace_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, complaintCode, req.user.id, image_url || null, detection_result, Number(confidence) || 80,
      severity_level, Number(severity_score) || 75, Number(risk_score) || 78,
      traffic_info, weather_impact, estimated_repair_cost, recommended_repair_action,
      repair_priority, suggested_urgency,
      state.trim(), district.trim(), municipality.trim(), area.trim(), road_name.trim(),
      Number.isFinite(lat) ? lat : null, Number.isFinite(lng) ? lng : null,
      authority_id || null, recipient_department, recipient_designation, recipient_name,
      recipient_email.trim(), is_manual_recipient ? 1 : 0,
      normalizedSubject.trim(), normalizedBody,
      emailStatus, emailDelivery.error || null, emailDelivery.messageId || null, sentAt,
      complaintStatus, repairStatus, JSON.stringify(ai_analysis || {}), JSON.stringify(trace)
    );

    const notifTitle = emailStatus === 'Sent'
      ? `Complaint ${complaintCode} Sent to Authority`
      : emailStatus === 'Failed'
        ? `Complaint ${complaintCode} Email Delivery Failed`
        : `Complaint ${complaintCode} Saved as Draft`;
    const notifMessage = emailStatus === 'Sent'
      ? `Your pothole complaint for ${road_name}, ${area}, ${district} was emailed to ${recipient_email}.`
      : emailStatus === 'Failed'
        ? `Complaint ${complaintCode} was saved, but email delivery failed: ${emailDelivery.error}`
        : `Complaint ${complaintCode} was saved as Draft because SMTP email delivery is not configured.`;

    db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, type, action_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), req.user.id, notifTitle, notifMessage, emailStatus === 'Sent' ? 'success' : emailStatus === 'Failed' ? 'error' : 'info', '/complaints');

    const complaint = db.prepare('SELECT * FROM pothole_complaints WHERE id = ?').get(id);

    res.status(201).json({
      complaint,
      emailDelivery,
      emailConfig: getEmailConfigStatus(),
      message: notifTitle,
    });
  } catch (err) {
    console.error('Create complaint error:', err);
    res.status(500).json({ error: 'Failed to create complaint' });
  }
});

// POST /api/complaints/:id/send - Send or retry sending an existing Draft/Failed complaint
router.post('/:id/send', authenticateToken, async (req, res) => {
  try {
    const complaint = db.prepare('SELECT * FROM pothole_complaints WHERE id = ?').get(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

    if (complaint.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to send this complaint' });
    }

    const recipientEmail = (req.body.recipient_email || complaint.recipient_email || '').trim();
    const subject = (req.body.email_subject || complaint.email_subject || '').trim();
    const bodyText = (req.body.email_body || complaint.email_body || '').trim();

    if (!isValidEmail(recipientEmail)) {
      return res.status(400).json({ error: 'Valid recipient email address is required' });
    }

    const emailDelivery = await sendComplaintEmail({
      to: recipientEmail,
      subject,
      body: bodyText,
      imageUrl: complaint.image_url,
      complaintCode: complaint.complaint_code,
    });

    const newEmailStatus = emailDelivery.status;
    const newComplaintStatus = newEmailStatus === 'Sent' ? 'Submitted' : complaint.complaint_status;
    const sentAt = newEmailStatus === 'Sent' ? new Date().toISOString() : complaint.sent_at;

    db.prepare(`
      UPDATE pothole_complaints SET
        recipient_email = ?,
        email_subject = ?,
        email_body = ?,
        email_status = ?,
        email_error = ?,
        email_message_id = ?,
        sent_at = ?,
        complaint_status = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      recipientEmail, subject, bodyText,
      newEmailStatus, emailDelivery.error || null, emailDelivery.messageId || null,
      sentAt, newComplaintStatus, complaint.id
    );

    const updated = db.prepare('SELECT * FROM pothole_complaints WHERE id = ?').get(complaint.id);
    res.json({
      complaint: updated,
      emailDelivery,
      emailConfig: getEmailConfigStatus(),
    });
  } catch (err) {
    console.error('Retry send complaint error:', err);
    res.status(500).json({ error: 'Failed to process email delivery' });
  }
});

// PUT /api/complaints/:id/status - Admin / Responder: update repair & complaint status
router.put('/:id/status', authenticateToken, requireRole('admin', 'responder'), (req, res) => {
  try {
    const { repair_status, complaint_status } = req.body;
    const validRepairStatuses = ['Reported', 'Assigned', 'Repairing', 'Completed'];
    const validComplaintStatuses = ['Draft', 'Submitted', 'Acknowledged', 'In Progress', 'Resolved'];

    const existing = db.prepare('SELECT * FROM pothole_complaints WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Complaint not found' });

    if (repair_status && !validRepairStatuses.includes(repair_status)) {
      return res.status(400).json({ error: 'Invalid repair status' });
    }
    if (complaint_status && !validComplaintStatuses.includes(complaint_status)) {
      return res.status(400).json({ error: 'Invalid complaint status' });
    }

    const nextRepair = repair_status || existing.repair_status;
    const nextComplaint = complaint_status || (nextRepair === 'Completed' ? 'Resolved' : nextRepair === 'Repairing' ? 'In Progress' : existing.complaint_status);

    db.prepare(`
      UPDATE pothole_complaints SET
        repair_status = ?,
        complaint_status = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(nextRepair, nextComplaint, req.params.id);

    const updated = db.prepare('SELECT * FROM pothole_complaints WHERE id = ?').get(req.params.id);
    res.json({ complaint: updated, message: 'Complaint status updated' });
  } catch (err) {
    console.error('Update complaint status error:', err);
    res.status(500).json({ error: 'Failed to update complaint status' });
  }
});

module.exports = router;
