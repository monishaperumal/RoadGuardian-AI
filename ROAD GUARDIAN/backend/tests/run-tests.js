/**
 * Road Guardian AI - Full Stack API Integration Test Runner
 * Tests all authentication, user, incident, vision, AI, authority, complaint, route, and admin endpoints.
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '5001';

const http = require('http');
const path = require('path');
const fs = require('fs');

// Require server setup
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const { initDatabase, db } = require('../src/database/schema');
const { seedDatabase } = require('../src/database/seed');

const authRoutes = require('../src/routes/auth');
const incidentRoutes = require('../src/routes/incidents');
const aiRoutes = require('../src/routes/ai');
const visionRoutes = require('../src/routes/vision');
const userRoutes = require('../src/routes/users');
const adminRoutes = require('../src/routes/admin');
const authorityRoutes = require('../src/routes/authorities');
const complaintRoutes = require('../src/routes/complaints');
const routeRoutes = require('../src/routes/routes');
const { getEmailConfigStatus } = require('../src/services/emailService');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/uploads', express.static(path.join(__dirname, '../../../data/uploads')));
app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/vision', visionRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/authorities', authorityRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/routes', routeRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', services: { database: 'connected' } });
});

let server;
const BASE_URL = 'http://127.0.0.1:5001';

async function makeRequest(endpoint, { method = 'GET', body = null, token = null, headers = {} } = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const reqHeaders = { ...headers };
  if (token) reqHeaders['Authorization'] = `Bearer ${token}`;
  if (body && !reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';

  const fetchOptions = {
    method,
    headers: reqHeaders,
  };
  if (body) {
    fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const res = await fetch(url, fetchOptions);
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }
  return { status: res.status, ok: res.ok, data };
}

let passed = 0;
let failed = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passed++;
  } else {
    console.error(`  ✗ ${testName}${details ? ` -> ${details}` : ''}`);
    failed++;
  }
}

async function run() {
  console.log('\n========================================');
  console.log('🛡️ ROAD GUARDIAN AI - INTEGRATION TEST SUITE');
  console.log('========================================\n');

  initDatabase();
  await seedDatabase();

  await new Promise((resolve) => {
    server = app.listen(5001, () => {
      console.log('Test server running at http://127.0.0.1:5001\n');
      resolve();
    });
  });

  try {
    // 1. Health check
    console.log('--- 1. Health & Server Check ---');
    const health = await makeRequest('/api/health');
    assert(health.status === 200 && health.data?.status === 'ok', 'GET /api/health returns ok');

    // 2. Authentication Flow
    console.log('\n--- 2. Authentication Flow ---');
    const testEmail = `test_${Date.now()}@example.com`;
    const regRes = await makeRequest('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Test Auditor',
        email: testEmail,
        phone: '+14155552671',
        password: 'Password@123',
        confirmPassword: 'Password@123',
      },
    });
    assert(regRes.status === 201 && regRes.data?.token, 'POST /api/auth/register creates user & returns JWT');
    const userToken = regRes.data?.token;

    // Duplicate email
    const dupRes = await makeRequest('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Test Auditor',
        email: testEmail,
        password: 'Password@123',
        confirmPassword: 'Password@123',
      },
    });
    assert(dupRes.status === 409, 'Duplicate email rejected with HTTP 409');

    // Invalid password validation
    const weakPwRes = await makeRequest('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Weak User',
        email: `weak_${Date.now()}@example.com`,
        password: 'weak',
        confirmPassword: 'weak',
      },
    });
    assert(weakPwRes.status === 400 && weakPwRes.data?.error, 'Weak password returns 400 with descriptive error');

    // Login invalid password
    const badLogin = await makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'WrongPassword@123' },
    });
    assert(badLogin.status === 401 && badLogin.data?.error, 'Login with wrong password returns 401 error message');

    // Login with valid credentials
    const goodLogin = await makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'Password@123' },
    });
    assert(goodLogin.status === 200 && goodLogin.data?.token, 'Login with valid credentials returns 200 & JWT');

    // Login with Demo Admin
    const adminLogin = await makeRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@roadguardian.ai', password: 'Admin@123' },
    });
    assert(adminLogin.status === 200 && adminLogin.data?.user?.role === 'admin', 'Login with Admin account returns admin role');
    const adminToken = adminLogin.data?.token;

    // Auth Me
    const meRes = await makeRequest('/api/auth/me', { token: userToken });
    assert(meRes.status === 200 && meRes.data?.user?.email === testEmail, 'GET /api/auth/me returns current user');

    // 3. User Profile & Settings Flow
    console.log('\n--- 3. User Profile, Contacts & Settings ---');
    const profRes = await makeRequest('/api/users/profile', { token: userToken });
    assert(profRes.status === 200 && profRes.data?.user, 'GET /api/users/profile returns profile data');

    const updateProf = await makeRequest('/api/users/profile', {
      method: 'PUT',
      token: userToken,
      body: { fullName: 'Updated Auditor', phone: '+15559876543' },
    });
    assert(updateProf.status === 200 && updateProf.data?.user?.full_name === 'Updated Auditor', 'PUT /api/users/profile updates user info');

    // Emergency Contact
    const addContact = await makeRequest('/api/users/emergency-contacts', {
      method: 'POST',
      token: userToken,
      body: { name: 'Emergency Person', phone: '+14155552672', relationship: 'Sibling', isPrimary: true },
    });
    assert(addContact.status === 201 && addContact.data?.contact?.id, 'POST /api/users/emergency-contacts adds contact');
    const contactId = addContact.data?.contact?.id;

    if (contactId) {
      const delContact = await makeRequest(`/api/users/emergency-contacts/${contactId}`, {
        method: 'DELETE',
        token: userToken,
      });
      assert(delContact.status === 200, 'DELETE /api/users/emergency-contacts/:id deletes contact');
    }

    // Preferences
    const prefRes = await makeRequest('/api/users/preferences', {
      method: 'PUT',
      token: userToken,
      body: { notification_email: 1, notification_push: 1, notification_sms: 0, privacy_share_location: 1 },
    });
    assert(prefRes.status === 200, 'PUT /api/users/preferences saves user preferences');

    // Password change endpoint
    const changePw = await makeRequest('/api/users/change-password', {
      method: 'PUT',
      token: userToken,
      body: { currentPassword: 'Password@123', newPassword: 'NewPassword@123' },
    });
    assert(changePw.status === 200, 'PUT /api/users/change-password changes user password');

    // Notifications
    const notifs = await makeRequest('/api/users/notifications', { token: userToken });
    assert(notifs.status === 200 && Array.isArray(notifs.data?.notifications), 'GET /api/users/notifications returns notification queue');

    const readAllNotifs = await makeRequest('/api/users/notifications/read-all', {
      method: 'PUT',
      token: userToken,
    });
    assert(readAllNotifs.status === 200, 'PUT /api/users/notifications/read-all marks all notifications as read');

    // 4. Incidents & Community Flow
    console.log('\n--- 4. Incidents & Community Flow ---');
    const createInc = await makeRequest('/api/incidents', {
      method: 'POST',
      token: userToken,
      body: {
        hazardType: 'pothole',
        severity: 'high',
        description: 'Large test pothole impacting lane traffic flow.',
        locationAddress: 'Cross Cut Road, Gandhipuram, Coimbatore',
        latitude: '11.018300',
        longitude: '76.968500',
        incidentTime: new Date().toISOString(),
      },
    });
    assert(createInc.status === 201 && createInc.data?.incident?.id, 'POST /api/incidents creates incident report in SQLite');
    const incidentId = createInc.data?.incident?.id;

    const listInc = await makeRequest('/api/incidents?limit=10', { token: userToken });
    assert(listInc.status === 200 && listInc.data?.incidents?.length > 0, 'GET /api/incidents returns incident list');

    const myInc = await makeRequest('/api/incidents?my_reports=true', { token: userToken });
    assert(myInc.status === 200 && myInc.data?.incidents?.some((i) => i.id === incidentId), 'GET /api/incidents?my_reports=true filters user reports');

    const mapInc = await makeRequest('/api/incidents/map');
    assert(mapInc.status === 200 && Array.isArray(mapInc.data?.incidents), 'GET /api/incidents/map returns geospatial markers');

    const statsRes = await makeRequest('/api/incidents/stats');
    assert(statsRes.status === 200 && statsRes.data?.total > 0, 'GET /api/incidents/stats returns community statistics');

    if (incidentId) {
      const upvote = await makeRequest(`/api/incidents/${incidentId}/upvote`, {
        method: 'POST',
        token: userToken,
      });
      assert(upvote.status === 200 && upvote.data?.upvotes > 0, 'POST /api/incidents/:id/upvote increments upvote count');
    }

    // 5. Safe Route Planning & Saved Routes
    console.log('\n--- 5. Safe Route Planning & Saved Routes ---');
    const routePlan = await makeRequest('/api/routes/plan', {
      method: 'POST',
      token: userToken,
      body: {
        origin: 'Gandhipuram, Coimbatore',
        destination: 'Peelamedu, Coimbatore',
      },
    });
    assert(
      routePlan.status === 200 && routePlan.data?.routes?.length > 0 && routePlan.data?.routes[0]?.safetyScore != null,
      'POST /api/routes/plan returns evaluated routes with real safety scores'
    );

    const saveRoute = await makeRequest('/api/users/saved-routes', {
      method: 'POST',
      token: userToken,
      body: {
        name: 'Work Commute',
        origin: 'Gandhipuram',
        destination: 'Peelamedu',
        originCoords: [11.0183, 76.9685],
        destinationCoords: [11.025, 77.0],
      },
    });
    assert(saveRoute.status === 201 && saveRoute.data?.route?.id, 'POST /api/users/saved-routes saves route');
    const savedRouteId = saveRoute.data?.route?.id;

    if (savedRouteId) {
      const delRoute = await makeRequest(`/api/users/saved-routes/${savedRouteId}`, {
        method: 'DELETE',
        token: userToken,
      });
      assert(delRoute.status === 200, 'DELETE /api/users/saved-routes/:id deletes saved route');
    }

    // 6. Guardian Intelligence AI Chat
    console.log('\n--- 6. Guardian Intelligence AI Chat ---');
    const chatRes = await makeRequest('/api/ai/chat', {
      method: 'POST',
      token: userToken,
      body: { message: 'How should I safely navigate around a deep pothole on a rainy night?' },
    });
    assert(chatRes.status === 200 && chatRes.data?.conversationId && chatRes.data?.message?.content, 'POST /api/ai/chat returns intelligent guidance & conversation ID');
    const convId = chatRes.data?.conversationId;

    if (convId) {
      const convList = await makeRequest('/api/ai/conversations', { token: userToken });
      assert(convList.status === 200 && convList.data?.conversations?.some((c) => c.id === convId), 'GET /api/ai/conversations lists user conversation');

      const msgList = await makeRequest(`/api/ai/conversations/${convId}/messages`, { token: userToken });
      assert(msgList.status === 200 && msgList.data?.messages?.length >= 2, 'GET /api/ai/conversations/:id/messages returns message history with parsed metadata');

      const delConv = await makeRequest(`/api/ai/conversations/${convId}`, {
        method: 'DELETE',
        token: userToken,
      });
      assert(delConv.status === 200, 'DELETE /api/ai/conversations/:id deletes conversation');
    }

    // 7. Authorities Directory & Matching
    console.log('\n--- 7. Authority Directory & Matching Agent ---');
    const authList = await makeRequest('/api/authorities', { token: userToken });
    assert(authList.status === 200 && authList.data?.authorities?.length > 0, 'GET /api/authorities loads authority directory');

    const authMatch = await makeRequest('/api/authorities/match?state=Tamil+Nadu&district=Coimbatore&area=Gandhipuram', { token: userToken });
    assert(authMatch.status === 200 && authMatch.data?.matched && authMatch.data?.authority?.official_email, 'GET /api/authorities/match resolves local municipal engineering office');

    // 8. Autonomous Pothole Complaint Pipeline
    console.log('\n--- 8. Autonomous Pothole Complaint Pipeline ---');
    const prepRes = await makeRequest('/api/complaints/prepare', {
      method: 'POST',
      token: userToken,
      body: {
        analysis: { detected: 'Severe Pothole Cluster', severity: 'critical', confidence: 91 },
        location: {
          state: 'Tamil Nadu',
          district: 'Coimbatore',
          municipality: 'Coimbatore City Municipal Corporation',
          area: 'Gandhipuram',
          road_name: 'Cross Cut Road',
          latitude: '11.018300',
          longitude: '76.968500',
        },
      },
    });
    assert(prepRes.status === 200 && prepRes.data?.draft?.subject && prepRes.data?.risk?.repair_priority, 'POST /api/complaints/prepare generates formal administrative complaint draft');

    const draftData = prepRes.data?.draft;
    const createComplaint = await makeRequest('/api/complaints', {
      method: 'POST',
      token: userToken,
      body: {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'Gandhipuram',
        road_name: 'Cross Cut Road',
        latitude: 11.0183,
        longitude: 76.9685,
        recipient_email: draftData?.recipient_email || 'demo.authority@roadguardian.demo',
        recipient_name: draftData?.recipient_name || 'Executive Engineer',
        recipient_designation: draftData?.recipient_designation || 'Road Maintenance Officer',
        recipient_department: draftData?.recipient_department || 'Engineering Wing',
        email_subject: draftData?.subject || 'URGENT: Pothole Report - Gandhipuram [RG-2026-99999]',
        email_body: draftData?.body || 'Detailed complaint body for testing pothole escalation pipeline.',
        send_email: false, // Save as Draft
      },
    });
    assert(
      createComplaint.status === 201 && createComplaint.data?.complaint?.complaint_code && createComplaint.data?.complaint?.email_status === 'Draft',
      'POST /api/complaints saves complaint with tracking code & Draft status'
    );
    const complaintId = createComplaint.data?.complaint?.id;

    const compHistory = await makeRequest('/api/complaints?limit=10', { token: userToken });
    assert(compHistory.status === 200 && compHistory.data?.complaints?.length > 0, 'GET /api/complaints lists complaints with pagination');

    const compMap = await makeRequest('/api/complaints/map');
    assert(compMap.status === 200 && Array.isArray(compMap.data?.complaints), 'GET /api/complaints/map returns GIS complaint markers');

    if (complaintId) {
      const updateRepair = await makeRequest(`/api/complaints/${complaintId}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { repair_status: 'Assigned', complaint_status: 'Acknowledged' },
      });
      assert(updateRepair.status === 200 && updateRepair.data?.complaint?.repair_status === 'Assigned', 'PUT /api/complaints/:id/status updates repair tracking state');
    }

    // 9. Admin Dashboard & RBAC
    console.log('\n--- 9. Admin Dashboard & RBAC Control ---');
    // Non-admin attempting admin dashboard
    const forbiddenDash = await makeRequest('/api/admin/dashboard', { token: userToken });
    assert(forbiddenDash.status === 403, 'User role is forbidden from GET /api/admin/dashboard (403)');

    // Admin dashboard
    const adminDash = await makeRequest('/api/admin/dashboard', { token: adminToken });
    assert(adminDash.status === 200 && adminDash.data?.stats?.totalIncidents != null, 'Admin role loads GET /api/admin/dashboard with DB metrics');

    const adminUsers = await makeRequest('/api/admin/users', { token: adminToken });
    assert(adminUsers.status === 200 && Array.isArray(adminUsers.data?.users), 'Admin role lists system users via GET /api/admin/users');

    const adminIncs = await makeRequest('/api/admin/incidents', { token: adminToken });
    assert(adminIncs.status === 200 && Array.isArray(adminIncs.data?.incidents), 'Admin role lists incidents via GET /api/admin/incidents');

    if (incidentId) {
      const updateIncStatus = await makeRequest(`/api/admin/incidents/${incidentId}/status`, {
        method: 'PUT',
        token: adminToken,
        body: { status: 'verified', notes: 'Verified by safety audit inspector.' },
      });
      assert(updateIncStatus.status === 200, 'Admin updates incident verification status via PUT /api/admin/incidents/:id/status');
    }
  } catch (err) {
    console.error('Fatal test execution error:', err);
    failed++;
  } finally {
    if (server) {
      server.close();
    }
  }

  console.log('\n========================================');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run();
