const { db } = require('../database/schema');

const SEVERITY_METRICS = {
  low: {
    severity_score: 30,
    risk_score: 28,
    repair_priority: 'P4 - Low',
    suggested_urgency: 'Scheduled Maintenance (Within 14–30 Days)',
    estimated_repair_cost: '₹4,000 – ₹8,000',
    recommended_repair_action: 'Surface cleaning, tack coat application, and minor cold-mix asphalt patching.',
    traffic_default: 'Low traffic disruption; localized minor ride discomfort.',
  },
  moderate: {
    severity_score: 56,
    risk_score: 60,
    repair_priority: 'P3 - Medium',
    suggested_urgency: 'Standard (Within 7 Days)',
    estimated_repair_cost: '₹9,000 – ₹18,000',
    recommended_repair_action: 'Square-cut damaged asphalt perimeter, apply bitumen emulsion, and compact hot-mix patch.',
    traffic_default: 'Moderate lane deflection risk; two-wheelers and compact vehicles must slow down.',
  },
  high: {
    severity_score: 78,
    risk_score: 82,
    repair_priority: 'P2 - High',
    suggested_urgency: 'High (Within 48–72 Hours)',
    estimated_repair_cost: '₹18,000 – ₹34,000',
    recommended_repair_action: 'Deploy warning cones, mill distressed area, restore aggregate base, and lay compacted hot-mix asphalt.',
    traffic_default: 'High lane hazard; sudden braking and swerving risk during peak traffic hours.',
  },
  critical: {
    severity_score: 92,
    risk_score: 94,
    repair_priority: 'P1 - Critical',
    suggested_urgency: 'Immediate (Within 24 Hours)',
    estimated_repair_cost: '₹35,000 – ₹60,000',
    recommended_repair_action: 'Immediate safety barricading, water/debris clearance, full-depth base reconstruction, and sealed resurfacing.',
    traffic_default: 'Severe corridor bottleneck and immediate tyre/suspension/accident hazard across travel lane.',
  },
};

function computeRiskMetrics(analysis, gisContext = {}, weatherInfo = null) {
  const severityLevel = ['low', 'moderate', 'high', 'critical'].includes(analysis?.severity)
    ? analysis.severity
    : 'high';
  const base = SEVERITY_METRICS[severityLevel];
  const confidence = Number(analysis?.confidence) || 82;

  const nearbyCount = Number(gisContext?.nearbyComplaintsCount || 0) + Number(gisContext?.nearbyIncidentsCount || 0);
  const clusterBoost = Math.min(8, nearbyCount * 2);
  const severityScore = Math.min(99, Math.max(15, Number(analysis?.severity_score) || Math.round(base.severity_score + (confidence - 80) * 0.15)));
  const riskScore = Math.min(99, Math.max(15, Number(analysis?.risk_score) || Math.round(base.risk_score + clusterBoost)));

  const weatherImpact = weatherInfo
    ? weatherInfo
    : severityLevel === 'critical' || severityLevel === 'high'
      ? 'Estimated: High moisture/rain runoff vulnerability — standing water can accelerate sub-base erosion.'
      : 'Estimated: Standard seasonal wear — monitor after rainfall to prevent pothole expansion.';

  const trafficInfo = nearbyCount > 0
    ? `${base.traffic_default} (${nearbyCount} nearby hazard/complaint record${nearbyCount > 1 ? 's' : ''} within 500m.)`
    : base.traffic_default;

  return {
    severity_level: severityLevel,
    severity_score: severityScore,
    risk_score: riskScore,
    repair_priority: analysis?.repair_priority || base.repair_priority,
    suggested_urgency: analysis?.suggested_urgency || base.suggested_urgency,
    estimated_repair_cost: analysis?.estimated_repair_cost || base.estimated_repair_cost,
    recommended_repair_action: analysis?.recommended_repair_action || base.recommended_repair_action,
    traffic_info: analysis?.traffic_info || trafficInfo,
    weather_impact: analysis?.weather_impact || weatherImpact,
  };
}

async function fetchWeatherImpactIfConfigured(lat, lng) {
  const apiKey = (process.env.OPENWEATHER_API_KEY || '').trim();
  if (!apiKey || lat == null || lng == null) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&appid=${encodeURIComponent(apiKey)}&units=metric`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const data = await resp.json();
    const cond = data.weather?.[0]?.description || 'clear sky';
    const temp = data.main?.temp != null ? `${Math.round(data.main.temp)}°C` : '';
    const rain = data.rain?.['1h'] || data.rain?.['3h'] || 0;
    return rain > 0
      ? `Live Weather: ${cond} (${temp}, ${rain}mm rain) — active water ingress risk accelerates pothole deterioration.`
      : `Live Weather: ${cond}${temp ? ` (${temp})` : ''} — monitor drainage and surface condition.`;
  } catch {
    return null;
  }
}

async function resolveGisLocation({ latitude, longitude, state, district, municipality, area, roadName }) {
  const lat = latitude !== undefined && latitude !== null && latitude !== '' ? parseFloat(latitude) : null;
  const lng = longitude !== undefined && longitude !== null && longitude !== '' ? parseFloat(longitude) : null;

  let nearbyComplaintsCount = 0;
  let nearbyIncidentsCount = 0;

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    nearbyComplaintsCount = db.prepare(`
      SELECT COUNT(*) as count FROM pothole_complaints
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      AND ABS(latitude - ?) < 0.005 AND ABS(longitude - ?) < 0.005
    `).get(lat, lng).count;

    nearbyIncidentsCount = db.prepare(`
      SELECT COUNT(*) as count FROM incidents
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      AND ABS(latitude - ?) < 0.005 AND ABS(longitude - ?) < 0.005
    `).get(lat, lng).count;
  }

  let resolved = {
    state: state || '',
    district: district || '',
    municipality: municipality || '',
    area: area || '',
    road_name: roadName || '',
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lng) ? lng : null,
    source: 'user_input',
  };

  // Optional reverse geocode via Nominatim if coordinates exist and fields are incomplete
  if (Number.isFinite(lat) && Number.isFinite(lng) && (!resolved.district || !resolved.area || !resolved.road_name)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'RoadGuardianAI/1.0' },
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json();
        const addr = data.address || {};
        resolved.state = resolved.state || addr.state || '';
        resolved.district = resolved.district || addr.state_district || addr.county || addr.city || '';
        resolved.municipality = resolved.municipality || addr.city || addr.town || addr.municipality || '';
        resolved.area = resolved.area || addr.suburb || addr.neighbourhood || addr.quarter || addr.village || '';
        resolved.road_name = resolved.road_name || addr.road || addr.pedestrian || data.display_name?.split(',')[0] || '';
        resolved.source = 'gps_reverse_geocode';
      }
    } catch {
      // Offline or rate-limited fallback: keep user-supplied values
    }
  }

  const weatherImpact = await fetchWeatherImpactIfConfigured(resolved.latitude, resolved.longitude);

  return {
    location: resolved,
    nearbyComplaintsCount,
    nearbyIncidentsCount,
    weatherImpact,
  };
}

function identifyAuthority({ district, area, municipality, state }) {
  const clean = (s) => (s || '').trim().toLowerCase();
  const d = clean(district);
  const a = clean(area);
  const m = clean(municipality);
  const st = clean(state);

  if (!d && !a && !m) {
    return { matched: false, matchType: 'none', authority: null };
  }

  const rows = db.prepare('SELECT * FROM authorities WHERE is_active = 1').all();

  // 1. Exact district + area match
  let match = rows.find(r => clean(r.district) === d && clean(r.area) === a && a !== '');
  if (match) return { matched: true, matchType: 'exact_district_area', authority: match };

  // 2. Partial district + area match
  match = rows.find(r =>
    d && a &&
    (clean(r.district).includes(d) || d.includes(clean(r.district))) &&
    (clean(r.area).includes(a) || a.includes(clean(r.area)))
  );
  if (match) return { matched: true, matchType: 'partial_district_area', authority: match };

  // 3. District + municipality match
  if (m) {
    match = rows.find(r =>
      clean(r.district) === d &&
      (clean(r.municipality).includes(m) || m.includes(clean(r.municipality)))
    );
    if (match) return { matched: true, matchType: 'district_municipality', authority: match };
  }

  // 4. District fallback
  if (d) {
    match = rows.find(r => clean(r.district) === d || clean(r.district).includes(d) || d.includes(clean(r.district)));
    if (match) return { matched: true, matchType: 'district_fallback', authority: match };
  }

  // 5. State fallback is intentionally NOT auto-picked for email routing so users can manually enter accurate local authority email
  return {
    matched: false,
    matchType: st ? 'unmatched_area' : 'none',
    authority: null,
  };
}

function generateNextComplaintCode() {
  const year = new Date().getFullYear();
  const prefix = `RG-${year}-`;
  const row = db.prepare(`
    SELECT complaint_code FROM pothole_complaints
    WHERE complaint_code LIKE ?
    ORDER BY complaint_code DESC LIMIT 1
  `).get(`${prefix}%`);

  let nextNum = 1;
  if (row?.complaint_code) {
    const parts = row.complaint_code.split('-');
    const parsed = parseInt(parts[2], 10);
    if (Number.isFinite(parsed)) nextNum = parsed + 1;
  }
  return `${prefix}${String(nextNum).padStart(5, '0')}`;
}

function buildComplaintEmailTemplate({ complaintCode, analysis, risk, location, authority, reporter }) {
  const severityUpper = (risk.severity_level || 'high').toUpperCase();
  const urgencyPrefix = risk.severity_level === 'critical' || risk.severity_level === 'high'
    ? 'URGENT'
    : risk.severity_level === 'moderate'
      ? 'ACTION REQUESTED'
      : 'MAINTENANCE NOTICE';

  const riskLabel = `${risk.severity_level.charAt(0).toUpperCase() + risk.severity_level.slice(1)}-Risk`;
  const areaDistrict = [location.area, location.district].filter(Boolean).join(', ') || 'Reported Area';

  const subject = `${urgencyPrefix}: ${riskLabel} Pothole Report – ${areaDistrict} [${complaintCode}]`;

  const gpsText = location.latitude != null && location.longitude != null
    ? `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)} (Map: https://www.openstreetmap.org/?mlat=${Number(location.latitude).toFixed(6)}&mlon=${Number(location.longitude).toFixed(6)}#map=18/${Number(location.latitude).toFixed(6)}/${Number(location.longitude).toFixed(6)})`
    : 'Not captured (Manual address provided)';

  const recipientTitle = authority?.officer_designation || 'Road Maintenance Authority';
  const recipientName = authority?.officer_name || 'Concerned Official';
  const department = authority?.department || 'Public Works / Road Maintenance Department';
  const municipality = location.municipality || authority?.municipality || 'Local Municipal Corporation';

  const body = `To:
${recipientName}
${recipientTitle}
${department}
${municipality}

Subject: ${subject}

Respected Official,

I am writing to formally report a road surface hazard (pothole) detected and assessed through the RoadGuardian AI safety monitoring system. Immediate inspection and remediation are requested to prevent vehicle damage and commuter accidents.

1. COMPLAINT & LOCATION DETAILS
- Complaint ID: ${complaintCode}
- Road Name / Stretch: ${location.road_name || 'Not specified'}
- Area / Locality: ${location.area || 'Not specified'}
- City / Municipality: ${municipality}
- District: ${location.district || 'Not specified'}
- State: ${location.state || 'Not specified'}
- GPS Coordinates: ${gpsText}
- Evidence Image: ${analysis?.image_url ? `Attached (${analysis.image_url})` : 'Not attached'}

2. AI HAZARD & RISK ASSESSMENT SUMMARY
- Detection Result: ${analysis?.detected || 'Pothole / Road Surface Damage'}${analysis?.confidence ? ` (${analysis.confidence}% confidence)` : ''}
- Severity Level: ${severityUpper} (Severity Score: ${risk.severity_score}/100)
- Overall Risk Score: ${risk.risk_score}/100
- Repair Priority: ${risk.repair_priority}
- Suggested Urgency: ${risk.suggested_urgency}
- Traffic Information: ${risk.traffic_info}
- Weather Impact: ${risk.weather_impact}

3. RECOMMENDED REMEDIATION
- Recommended Repair Action: ${risk.recommended_repair_action}
- Estimated Repair Cost: ${risk.estimated_repair_cost}

Please acknowledge this complaint (${complaintCode}) and schedule repair works according to the indicated priority level.

Submitted via RoadGuardian AI by:
${reporter?.full_name || 'RoadGuardian Citizen Reporter'}${reporter?.email ? ` (${reporter.email})` : ''}${reporter?.phone ? ` · ${reporter.phone}` : ''}
Timestamp: ${new Date().toISOString()}`;

  return { subject, body };
}

function buildAgentTrace({ mode = 'rule_based', authorityMatched = false, emailStatus = 'Draft' }) {
  return [
    { step: 1, agent: 'Image Upload', status: 'completed' },
    { step: 2, agent: 'Pothole Detection Agent', status: 'completed', mode },
    { step: 3, agent: 'Severity Analysis Agent', status: 'completed' },
    { step: 4, agent: 'Risk Assessment Agent', status: 'completed' },
    { step: 5, agent: 'GIS Location Agent', status: 'completed' },
    { step: 6, agent: 'Authority Identification Agent', status: authorityMatched ? 'completed' : 'manual_fallback' },
    { step: 7, agent: 'Complaint Generation Agent', status: 'completed' },
    { step: 8, agent: 'Email Preview & Confirmation', status: emailStatus === 'Draft' ? 'pending_send' : 'completed' },
    { step: 9, agent: 'Email Notification Agent', status: emailStatus.toLowerCase() },
    { step: 10, agent: 'Complaint Tracking', status: 'completed' },
  ];
}

module.exports = {
  computeRiskMetrics,
  resolveGisLocation,
  identifyAuthority,
  generateNextComplaintCode,
  buildComplaintEmailTemplate,
  buildAgentTrace,
};
