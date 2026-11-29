const { db } = require('../database/schema');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

async function seedAuthoritiesAndComplaints() {
  const existingAuthority = db.prepare('SELECT id FROM authorities LIMIT 1').get();
  if (!existingAuthority) {
    console.log('Seeding demo authority directory...');
    const demoAuthorities = [
      {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'Gandhipuram',
        department: 'Road Maintenance & Engineering Department (Demo)',
        officer_designation: 'Assistant Executive Engineer – Central Zone (Demo)',
        officer_name: '[Demo] Central Zone Road Engineer',
        official_email: 'demo.coimbatore.gandhipuram@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'RS Puram',
        department: 'Road Maintenance & Engineering Department (Demo)',
        officer_designation: 'Assistant Engineer – West Zone (Demo)',
        officer_name: '[Demo] West Zone Road Engineer',
        official_email: 'demo.coimbatore.rspuram@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'Peelamedu',
        department: 'Urban Roads & Highways Wing (Demo)',
        officer_designation: 'Divisional Road Maintenance Officer – East Zone (Demo)',
        officer_name: '[Demo] East Zone Maintenance Officer',
        official_email: 'demo.coimbatore.peelamedu@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'Singanallur',
        department: 'Municipal Infrastructure Division (Demo)',
        officer_designation: 'Ward Road Inspector – South-East Zone (Demo)',
        officer_name: '[Demo] Singanallur Road Inspector',
        official_email: 'demo.coimbatore.singanallur@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore District Highways Office',
        area: 'Ukkadam',
        department: 'District Highways & Bridges Maintenance (Demo)',
        officer_designation: 'Junior Engineer – Highways Maintenance (Demo)',
        officer_name: '[Demo] Ukkadam Highways Officer',
        official_email: 'demo.coimbatore.ukkadam@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Chennai',
        municipality: 'Greater Chennai Corporation',
        area: 'T. Nagar',
        department: 'Bus Route Roads & Storm Water Department (Demo)',
        officer_designation: 'Zonal Executive Engineer – Zone 10 (Demo)',
        officer_name: '[Demo] Chennai Zone-10 Engineer',
        official_email: 'demo.chennai.tnagar@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Chennai',
        municipality: 'Greater Chennai Corporation',
        area: 'Anna Nagar',
        department: 'Roads & Traffic Infrastructure Cell (Demo)',
        officer_designation: 'Assistant Executive Engineer – Zone 8 (Demo)',
        officer_name: '[Demo] Anna Nagar Road Officer',
        official_email: 'demo.chennai.annanagar@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Chennai',
        municipality: 'Greater Chennai Corporation',
        area: 'Adyar',
        department: 'South Zone Road Maintenance Division (Demo)',
        officer_designation: 'Divisional Engineer – Zone 13 (Demo)',
        officer_name: '[Demo] Adyar Road Engineer',
        official_email: 'demo.chennai.adyar@roadguardian.demo',
      },
      {
        state: 'Tamil Nadu',
        district: 'Madurai',
        municipality: 'Madurai City Municipal Corporation',
        area: 'KK Nagar',
        department: 'Public Works & Road Repair Wing (Demo)',
        officer_designation: 'Municipal Engineer – North Division (Demo)',
        officer_name: '[Demo] Madurai Road Officer',
        official_email: 'demo.madurai.kknagar@roadguardian.demo',
      },
      {
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        municipality: 'Bruhat Bengaluru Mahanagara Palike (Demo)',
        area: 'Indiranagar',
        department: 'Major Roads & Pothole Redressal Cell (Demo)',
        officer_designation: 'Executive Engineer – East Zone Roads (Demo)',
        officer_name: '[Demo] Bengaluru East Road Officer',
        official_email: 'demo.bengaluru.indiranagar@roadguardian.demo',
      },
      {
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        municipality: 'Bruhat Bengaluru Mahanagara Palike (Demo)',
        area: 'Koramangala',
        department: 'South Zone Road Infrastructure Wing (Demo)',
        officer_designation: 'Assistant Executive Engineer – South Zone (Demo)',
        officer_name: '[Demo] Koramangala Road Officer',
        official_email: 'demo.bengaluru.koramangala@roadguardian.demo',
      },
      {
        state: 'Maharashtra',
        district: 'Mumbai Suburban',
        municipality: 'Municipal Corporation Road Maintenance Cell (Demo)',
        area: 'Andheri West',
        department: 'Roads & Traffic Operations Department (Demo)',
        officer_designation: 'Ward Sub-Engineer – K-West Ward (Demo)',
        officer_name: '[Demo] Andheri Road Sub-Engineer',
        official_email: 'demo.mumbai.andheri@roadguardian.demo',
      },
    ];

    const insertAuth = db.prepare(`
      INSERT INTO authorities (id, state, district, municipality, area, department, officer_designation, officer_name, official_email, is_demo, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `);
    for (const auth of demoAuthorities) {
      insertAuth.run(
        uuidv4(), auth.state, auth.district, auth.municipality, auth.area,
        auth.department, auth.officer_designation, auth.officer_name, auth.official_email
      );
    }
  }

  const existingComplaint = db.prepare('SELECT id FROM pothole_complaints LIMIT 1').get();
  if (!existingComplaint) {
    const demoUser = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@roadguardian.ai')
      || db.prepare('SELECT id FROM users LIMIT 1').get();
    if (!demoUser) return;

    const coimbatoreAuth = db.prepare('SELECT * FROM authorities WHERE district = ? AND area = ?').get('Coimbatore', 'Gandhipuram');
    const chennaiAuth = db.prepare('SELECT * FROM authorities WHERE district = ? AND area = ?').get('Chennai', 'T. Nagar');
    const bengaluruAuth = db.prepare('SELECT * FROM authorities WHERE district = ? AND area = ?').get('Bengaluru Urban', 'Indiranagar');

    const sampleComplaints = [
      {
        complaint_code: 'RG-2026-00001',
        user_id: demoUser.id,
        detection_result: 'Severe Asphalt Pothole & Edge Cratering',
        confidence: 92,
        severity_level: 'critical',
        severity_score: 89,
        risk_score: 91,
        traffic_info: 'High arterial traffic corridor (~1,800 vehicles/hr peak); two-wheeler swerve risk.',
        weather_impact: 'Recent intermittent rain increases water pooling and sub-base erosion risk.',
        estimated_repair_cost: '₹32,000 – ₹48,000',
        recommended_repair_action: 'Immediate emergency barricading, water drainage, full-depth hot-mix asphalt patching, and edge sealing.',
        repair_priority: 'P1 - Critical',
        suggested_urgency: 'Immediate (Within 24 Hours)',
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        municipality: 'Coimbatore City Municipal Corporation',
        area: 'Gandhipuram',
        road_name: '100 Feet Road near Cross Cut Junction',
        latitude: 11.0183,
        longitude: 76.9685,
        auth: coimbatoreAuth,
        email_subject: 'URGENT: Critical-Risk Pothole Report – Gandhipuram, Coimbatore [RG-2026-00001]',
        email_body: 'Demo sample complaint record for Gandhipuram, Coimbatore.',
        email_status: 'Draft',
        complaint_status: 'Draft',
        repair_status: 'Reported',
        daysAgo: 2,
      },
      {
        complaint_code: 'RG-2026-00002',
        user_id: demoUser.id,
        detection_result: 'Deep Carriageway Pothole Cluster',
        confidence: 86,
        severity_level: 'high',
        severity_score: 76,
        risk_score: 79,
        traffic_info: 'Busy commercial avenue with frequent bus and pedestrian crossings.',
        weather_impact: 'Moderate surface moisture; cracking likely to widen under heavy axle loads.',
        estimated_repair_cost: '₹18,000 – ₹28,000',
        recommended_repair_action: 'Mill damaged 2m x 1.5m patch, tack coat, and compact dense bituminous macadam.',
        repair_priority: 'P2 - High',
        suggested_urgency: 'High (Within 48–72 Hours)',
        state: 'Tamil Nadu',
        district: 'Chennai',
        municipality: 'Greater Chennai Corporation',
        area: 'T. Nagar',
        road_name: 'Usman Road near Panagal Park',
        latitude: 13.0418,
        longitude: 80.2341,
        auth: chennaiAuth,
        email_subject: 'HIGH PRIORITY: High-Risk Pothole Report – T. Nagar, Chennai [RG-2026-00002]',
        email_body: 'Demo sample complaint record for T. Nagar, Chennai.',
        email_status: 'Draft',
        complaint_status: 'Submitted',
        repair_status: 'Assigned',
        daysAgo: 5,
      },
      {
        complaint_code: 'RG-2026-00003',
        user_id: demoUser.id,
        detection_result: 'Moderate Surface Depression / Pothole',
        confidence: 81,
        severity_level: 'moderate',
        severity_score: 54,
        risk_score: 58,
        traffic_info: 'Moderate urban commuter traffic; bike lane adjacent.',
        weather_impact: 'Dry conditions currently; low immediate washout risk.',
        estimated_repair_cost: '₹8,000 – ₹14,000',
        recommended_repair_action: 'Clean loose aggregate and apply cold/hot asphalt patch with level compaction.',
        repair_priority: 'P3 - Medium',
        suggested_urgency: 'Standard (Within 7 Days)',
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        municipality: 'Bruhat Bengaluru Mahanagara Palike (Demo)',
        area: 'Indiranagar',
        road_name: '100 Feet Road, Indiranagar 12th Main',
        latitude: 12.9719,
        longitude: 77.6412,
        auth: bengaluruAuth,
        email_subject: 'Road Repair Request: Moderate-Risk Pothole Report – Indiranagar, Bengaluru Urban [RG-2026-00003]',
        email_body: 'Demo sample complaint record for Indiranagar, Bengaluru Urban.',
        email_status: 'Draft',
        complaint_status: 'In Progress',
        repair_status: 'Repairing',
        daysAgo: 8,
      },
    ];

    const insertComplaint = db.prepare(`
      INSERT INTO pothole_complaints (
        id, complaint_code, user_id, detection_result, confidence,
        severity_level, severity_score, risk_score, traffic_info, weather_impact,
        estimated_repair_cost, recommended_repair_action, repair_priority, suggested_urgency,
        state, district, municipality, area, road_name, latitude, longitude,
        authority_id, recipient_department, recipient_designation, recipient_name, recipient_email,
        email_subject, email_body, email_status, complaint_status, repair_status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of sampleComplaints) {
      const dt = new Date();
      dt.setDate(dt.getDate() - c.daysAgo);
      const iso = dt.toISOString();
      insertComplaint.run(
        uuidv4(), c.complaint_code, c.user_id, c.detection_result, c.confidence,
        c.severity_level, c.severity_score, c.risk_score, c.traffic_info, c.weather_impact,
        c.estimated_repair_cost, c.recommended_repair_action, c.repair_priority, c.suggested_urgency,
        c.state, c.district, c.municipality, c.area, c.road_name, c.latitude, c.longitude,
        c.auth?.id || null,
        c.auth?.department || 'Municipal Road Maintenance (Demo)',
        c.auth?.officer_designation || 'Road Engineer (Demo)',
        c.auth?.officer_name || '[Demo] Municipal Official',
        c.auth?.official_email || 'demo.authority@roadguardian.demo',
        c.email_subject, c.email_body, c.email_status, c.complaint_status, c.repair_status,
        iso, iso
      );
    }
  }
}

async function seedDatabase() {
  const existingAdmin = db.prepare('SELECT id FROM users WHERE role = ?').get('admin');
  if (existingAdmin) {
    await seedAuthoritiesAndComplaints();
    console.log('Database already seeded, skipping...');
    return;
  }

  console.log('Seeding database with sample data...');

  // Create admin user
  const adminId = uuidv4();
  const adminHash = await bcrypt.hash('Admin@123', 12);
  db.prepare(`
    INSERT INTO users (id, full_name, email, phone, password_hash, role, email_verified)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(adminId, 'Road Guardian Admin', 'admin@roadguardian.ai', '+1-800-GUARDIAN', adminHash, 'admin');

  // Create demo user
  const userId = uuidv4();
  const userHash = await bcrypt.hash('Demo@12345', 12);
  db.prepare(`
    INSERT INTO users (id, full_name, email, phone, password_hash, role, email_verified)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(userId, 'Alex Johnson', 'demo@roadguardian.ai', '+1-555-0101', userHash, 'user');

  // Create responder user
  const responderId = uuidv4();
  const responderHash = await bcrypt.hash('Resp@12345', 12);
  db.prepare(`
    INSERT INTO users (id, full_name, email, phone, password_hash, role, email_verified)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(responderId, 'Sarah Mitchell', 'responder@roadguardian.ai', '+1-555-0202', responderHash, 'responder');

  // Emergency contacts for demo user
  const ec1Id = uuidv4();
  const ec2Id = uuidv4();
  db.prepare(`
    INSERT INTO emergency_contacts (id, user_id, name, phone, relationship, is_primary)
    VALUES (?, ?, ?, ?, ?, 1)
  `).run(ec1Id, userId, 'Jane Johnson', '+1-555-0303', 'Spouse');
  db.prepare(`
    INSERT INTO emergency_contacts (id, user_id, name, phone, relationship, is_primary)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(ec2Id, userId, 'Robert Johnson', '+1-555-0404', 'Parent');

  // User preferences
  db.prepare(`
    INSERT INTO user_preferences (id, user_id) VALUES (?, ?)
  `).run(uuidv4(), userId);

  // Sample incidents
  const hazardTypes = ['pothole', 'accident', 'waterlogging', 'poor_lighting', 'roadblock', 'debris', 'construction', 'animal'];
  const severities = ['low', 'moderate', 'high', 'critical'];
  const statuses = ['submitted', 'under_review', 'verified', 'resolved'];
  const locations = [
    { address: 'Main Street & 5th Avenue, Downtown', lat: 40.7128, lng: -74.0060 },
    { address: 'Highway 101, Exit 23, Northbound', lat: 40.7282, lng: -73.9942 },
    { address: 'Oak Boulevard near City Park', lat: 40.7061, lng: -74.0087 },
    { address: 'Riverside Drive, Bridge Approach', lat: 40.7200, lng: -74.0100 },
    { address: 'Industrial Zone, Sector 4', lat: 40.7350, lng: -74.0200 },
    { address: 'University Avenue, Campus Road', lat: 40.7000, lng: -73.9800 },
    { address: 'Market Square, Commercial Area', lat: 40.7150, lng: -74.0050 },
    { address: 'Airport Road, Terminal Approach', lat: 40.6950, lng: -73.9700 },
  ];

  const descriptions = [
    'Large pothole approximately 2 feet wide and 6 inches deep causing vehicles to swerve.',
    'Two-vehicle collision blocking the right lane. Emergency services notified.',
    'Severe water accumulation after heavy rain, depth unknown.',
    'Street lights malfunctioning for the past 3 days creating dangerous driving conditions.',
    'Road completely blocked due to fallen tree after storm.',
    'Debris scattered across two lanes from a construction vehicle.',
    'Active construction work narrowing road to single lane.',
    'Large animal spotted on roadway near residential area.',
  ];

  for (let i = 0; i < 20; i++) {
    const loc = locations[i % locations.length];
    const incidentId = uuidv4();
    const daysAgo = Math.floor(Math.random() * 30);
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);

    db.prepare(`
      INSERT INTO incidents (id, user_id, hazard_type, severity, description, location_address, latitude, longitude, incident_time, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incidentId,
      Math.random() > 0.5 ? userId : adminId,
      hazardTypes[i % hazardTypes.length],
      severities[Math.floor(Math.random() * severities.length)],
      descriptions[i % descriptions.length],
      loc.address,
      loc.lat + (Math.random() - 0.5) * 0.05,
      loc.lng + (Math.random() - 0.5) * 0.05,
      date.toISOString(),
      statuses[Math.floor(Math.random() * statuses.length)],
      date.toISOString(),
      date.toISOString()
    );
  }

  // Notifications for demo user
  const notifData = [
    { title: 'Welcome to Road Guardian AI!', message: 'Your account is set up. Explore the Guardian Intelligence to get started.', type: 'success' },
    { title: 'Hazard Alert Near Your Area', message: 'A new pothole has been reported on Main Street. Exercise caution.', type: 'warning' },
    { title: 'Your Report Updated', message: 'Your incident report #001 status changed to "Under Review".', type: 'info' },
  ];

  for (const notif of notifData) {
    db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, type)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), userId, notif.title, notif.message, notif.type);
  }

  await seedAuthoritiesAndComplaints();

  console.log('✅ Database seeded successfully!');
  console.log('Demo accounts:');
  console.log('  Admin: admin@roadguardian.ai / Admin@123');
  console.log('  User:  demo@roadguardian.ai / Demo@12345');
  console.log('  Responder: responder@roadguardian.ai / Resp@12345');
}

module.exports = { seedDatabase };
