const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOTS_DIR = path.join(__dirname, 'test-screenshots');
const TEST_IMAGE_PATH = path.join(__dirname, 'src', 'assets', 'hero.png');

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

let testCount = 0;
let passedCount = 0;
let failedCount = 0;

function assert(condition, testName, details = '') {
  testCount++;
  if (condition) {
    console.log(`  ✓ [TEST ${testCount}] ${testName}`);
    passedCount++;
  } else {
    console.error(`  ✗ [TEST ${testCount}] ${testName} ${details ? `(${details})` : ''}`);
    failedCount++;
  }
}

async function runE2ETests() {
  console.log('\n======================================================');
  console.log('🌐 FRONTEND <-> BACKEND COMPREHENSIVE E2E BROWSER SUITE');
  console.log('======================================================\n');

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,800'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    // ----------------------------------------------------
    // STEP 1: Landing Page
    // ----------------------------------------------------
    console.log('--- Step 1: Landing Page & Public Navigation ---');
    await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 15000 });
    const title = await page.title();
    assert(title.length > 0, 'Landing page loaded successfully', title);

    const bodyText = await page.evaluate(() => document.body.innerText);
    assert(bodyText.includes('Road Guardian') || bodyText.includes('Guardian'), 'Landing page contains "Road Guardian" branding');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_landing_page.png') });

    // ----------------------------------------------------
    // STEP 2: Login Flow (Frontend -> Backend /api/auth/login)
    // ----------------------------------------------------
    console.log('\n--- Step 2: Login Flow & State Synchronization ---');
    await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });

    await page.waitForSelector('#login-email', { timeout: 8000 });
    await page.type('#login-email', 'demo@roadguardian.ai');
    await page.type('input[type="password"]', 'Demo@12345');

    const submitBtn = await page.$('button[type="submit"]');
    assert(submitBtn !== null, 'Found login submit button');

    const [loginResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200, { timeout: 10000 }),
      submitBtn.click(),
    ]);

    assert(loginResponse.status() === 200, 'Frontend sent POST /api/auth/login and received HTTP 200 with JWT');

    // Wait for redirect to /dashboard
    await page.waitForFunction(() => window.location.pathname === '/dashboard', { timeout: 10000 });
    assert(page.url().includes('/dashboard'), 'Authenticated user redirected to /dashboard');

    // Verify token stored in localStorage
    const storedToken = await page.evaluate(() => localStorage.getItem('rg_token'));
    assert(Boolean(storedToken && storedToken.length > 20), 'JWT token persisted in browser localStorage');

    // Verify dashboard greeting from backend user data
    await page.waitForSelector('h1', { timeout: 8000 });
    const dashboardHeader = await page.$eval('h1', (el) => el.innerText);
    assert(dashboardHeader.includes('Alex') || dashboardHeader.includes('Good'), 'Dashboard displays personalized greeting from backend user data: ' + dashboardHeader);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_dashboard_logged_in.png') });

    // ----------------------------------------------------
    // STEP 3: Hazard Map Page (Frontend -> Backend /api/incidents/map)
    // ----------------------------------------------------
    console.log('\n--- Step 3: Interactive Hazard Map Integration ---');
    const [mapIncidentRes, mapComplaintRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/incidents/map') && res.status() === 200, { timeout: 10000 }),
      page.waitForResponse((res) => res.url().includes('/api/complaints/map') && res.status() === 200, { timeout: 10000 }),
      page.goto('http://localhost:5173/hazard-map', { waitUntil: 'domcontentloaded' }),
    ]);

    assert(mapIncidentRes.status() === 200, 'Frontend requested and received /api/incidents/map (HTTP 200)');
    assert(mapComplaintRes.status() === 200, 'Frontend requested and received /api/complaints/map (HTTP 200)');

    await page.waitForSelector('.leaflet-container', { timeout: 8000 });
    const hasLeaflet = await page.$('.leaflet-container');
    assert(hasLeaflet !== null, 'Leaflet map rendered with backend incident markers');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_hazard_map.png') });

    // ----------------------------------------------------
    // STEP 4: Safe Route Planner (Frontend -> Backend /api/routes/plan)
    // ----------------------------------------------------
    console.log('\n--- Step 4: AI Safe Route Planner Integration ---');
    await page.goto('http://localhost:5173/route-planner', { waitUntil: 'domcontentloaded' });

    await page.waitForSelector('input.input-field', { timeout: 8000 });
    const inputs = await page.$$('input.input-field');
    if (inputs.length >= 2) {
      await inputs[0].click({ clickCount: 3 });
      await inputs[0].type('Gandhipuram, Coimbatore');
      await inputs[1].click({ clickCount: 3 });
      await inputs[1].type('Peelamedu, Coimbatore');
    }

    const [routeRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/routes/plan') && res.status() === 200, { timeout: 10000 }),
      page.click('#route-search'),
    ]);

    assert(routeRes.status() === 200, 'Frontend called backend POST /api/routes/plan and received evaluated routes');
    await new Promise((r) => setTimeout(r, 1000));

    const routeText = await page.evaluate(() => document.body.innerText);
    assert(routeText.includes('Recommended') || routeText.includes('Route A'), 'Evaluated safe routes displayed with safety scores and hazard correlation');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04_route_planner.png') });

    // ----------------------------------------------------
    // STEP 5: Guardian Intelligence AI Assistant (/api/ai/chat)
    // ----------------------------------------------------
    console.log('\n--- Step 5: Guardian Intelligence AI Assistant ---');
    await page.goto('http://localhost:5173/ai-chat', { waitUntil: 'domcontentloaded' });

    await page.waitForSelector('.glass-card-hover', { timeout: 8000 });
    const suggestionBtn = await page.$('.glass-card-hover');

    const [chatRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/ai/chat') && res.status() === 200, { timeout: 20000 }),
      suggestionBtn.click(),
    ]);

    assert(chatRes.status() === 200, 'Frontend called POST /api/ai/chat via suggestion prompt and received response');
    await new Promise((r) => setTimeout(r, 1500));

    const chatContent = await page.evaluate(() => document.body.innerText);
    assert(
      chatContent.includes('Immediate Actions') ||
      chatContent.includes('Safety') ||
      chatContent.includes('Classification') ||
      chatContent.includes('Guardian Analysis'),
      'AI guidance response rendered in message thread'
    );
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05_ai_chat.png') });

    // ----------------------------------------------------
    // STEP 6: Vision Road Hazard Analyzer (/api/vision/analyze)
    // ----------------------------------------------------
    console.log('\n--- Step 6: Vision Road Hazard Analyzer & Detection ---');
    await page.goto('http://localhost:5173/road-analyzer', { waitUntil: 'domcontentloaded' });

    await page.waitForSelector('input[type="file"]', { timeout: 8000 });
    const fileInput = await page.$('input[type="file"]');
    await fileInput.uploadFile(TEST_IMAGE_PATH);

    await page.waitForSelector('#analyze-btn', { timeout: 8000 });
    const [analyzeRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/vision/analyze') && res.status() === 200, { timeout: 20000 }),
      page.click('#analyze-btn'),
    ]);

    assert(analyzeRes.status() === 200, 'Frontend sent multipart image to POST /api/vision/analyze and received detection result');
    await page.waitForSelector('#report-to-authority-btn', { timeout: 8000 });

    const analyzerText = await page.evaluate(() => document.body.innerText);
    assert(analyzerText.includes('Detected') || analyzerText.includes('Severity Score'), 'Road analyzer rendered AI hazard classification and severity assessment');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06_road_analyzer.png') });

    // ----------------------------------------------------
    // STEP 7: Autonomous Pothole Complaint Pipeline (/api/authorities, /prepare, /complaints)
    // ----------------------------------------------------
    console.log('\n--- Step 7: Autonomous Pothole Complaint Preparation ---');
    // Transition from analyzer to pothole complaint with state
    await page.click('#report-to-authority-btn');
    await page.waitForFunction(() => window.location.pathname === '/pothole-complaint', { timeout: 8000 });

    await page.waitForSelector('#generate-complaint-btn', { timeout: 8000 });
    // Fill road name
    const roadNameInput = await page.$('input[placeholder*="100 Feet Road"]');
    if (roadNameInput) {
      await roadNameInput.type('Avinashi Main Road, Peelamedu');
    }

    const [prepareRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/complaints/prepare') && res.status() === 200, { timeout: 15000 }),
      page.click('#generate-complaint-btn'),
    ]);

    assert(prepareRes.status() === 200, 'Frontend executed POST /api/complaints/prepare generating formal municipal email');
    await page.waitForSelector('#send-complaint-btn', { timeout: 8000 });

    const draftText = await page.evaluate(() => document.body.innerText);
    assert(draftText.includes('Email Preview') && draftText.includes('Ref:'), 'Formal email preview rendered with recipient authority and repair priority');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07_complaint_prepared.png') });

    // ----------------------------------------------------
    // STEP 8: Complaint Submission & Tracking
    // ----------------------------------------------------
    console.log('\n--- Step 8: Complaint Submission & Dispatch ---');
    const [submitCompRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/complaints') && res.status() === 201, { timeout: 15000 }),
      page.click('#send-complaint-btn'),
    ]);

    assert(submitCompRes.status() === 201, 'Frontend dispatched POST /api/complaints recording complaint in database');
    await new Promise((r) => setTimeout(r, 1500));

    const submittedText = await page.evaluate(() => document.body.innerText);
    assert(submittedText.includes('Complaint ID:') || submittedText.includes('RG-2026-'), 'Complaint successfully tracked with unique RG-2026- tracking ID');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08_complaint_submitted.png') });

    // ----------------------------------------------------
    // STEP 9: Complaint History Page (/api/complaints)
    // ----------------------------------------------------
    console.log('\n--- Step 9: Complaint History & Tracking ---');
    const [compHistoryRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/complaints') && res.status() === 200, { timeout: 10000 }),
      page.goto('http://localhost:5173/complaints', { waitUntil: 'domcontentloaded' }),
    ]);

    assert(compHistoryRes.status() === 200, 'Frontend requested and received /api/complaints list');
    await page.waitForSelector('.glass-card', { timeout: 8000 });

    const complaintsText = await page.evaluate(() => document.body.innerText);
    assert(complaintsText.includes('RG-2026-') || complaintsText.includes('Total Complaints'), 'Complaint tracking codes and repair statuses rendered');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09_complaint_history.png') });

    // ----------------------------------------------------
    // STEP 10: Community Safety Intelligence (/api/incidents/stats)
    // ----------------------------------------------------
    console.log('\n--- Step 10: Community Safety Intelligence ---');
    const [statsResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/incidents/stats') && res.status() === 200, { timeout: 10000 }),
      page.goto('http://localhost:5173/community', { waitUntil: 'domcontentloaded' }),
    ]);

    assert(statsResponse.status() === 200, 'Frontend fetched /api/incidents/stats (HTTP 200)');
    const communityText = await page.evaluate(() => document.body.innerText);
    assert(communityText.includes('Community Safety Intelligence'), 'Community safety charts & metrics rendered');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10_community_stats.png') });

    // ----------------------------------------------------
    // STEP 11: Admin Dashboard & RBAC (/api/admin/dashboard)
    // ----------------------------------------------------
    console.log('\n--- Step 11: Admin Dashboard & RBAC Control ---');
    // Clear user token to test admin auth
    await page.evaluate(() => localStorage.clear());

    await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#login-email');
    await page.type('#login-email', 'admin@roadguardian.ai');
    await page.type('input[type="password"]', 'Admin@123');

    const adminSubmit = await page.$('button[type="submit"]');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200, { timeout: 10000 }),
      adminSubmit.click(),
    ]);

    // Go to admin panel
    const [adminDashRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/admin/dashboard') && res.status() === 200, { timeout: 10000 }),
      page.goto('http://localhost:5173/admin', { waitUntil: 'domcontentloaded' }),
    ]);

    assert(adminDashRes.status() === 200, 'Admin credentials authenticate and load GET /api/admin/dashboard');
    const adminText = await page.evaluate(() => document.body.innerText);
    assert(adminText.includes('Admin Dashboard') && adminText.includes('Total Users'), 'Admin KPIs, charts, and moderation tables rendered with backend data');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11_admin_dashboard.png') });
  } catch (err) {
    console.error('Fatal browser test failure:', err);
    failedCount++;
  } finally {
    await browser.close();
  }

  console.log('\n======================================================');
  console.log(`E2E BROWSER RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (Total: ${testCount})`);
  console.log(`Saved screenshots to: ${SCREENSHOTS_DIR}`);
  console.log('======================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runE2ETests();
