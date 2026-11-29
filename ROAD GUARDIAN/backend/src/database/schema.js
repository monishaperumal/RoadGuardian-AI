const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '../../data/road_guardian.db');

// Ensure data directory exists
const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(DB_PATH);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS emergency_contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      relationship TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL,
      preferred_travel_times TEXT DEFAULT '[]',
      accessibility_requirements TEXT DEFAULT '[]',
      notification_email INTEGER NOT NULL DEFAULT 1,
      notification_push INTEGER NOT NULL DEFAULT 1,
      notification_sms INTEGER NOT NULL DEFAULT 0,
      privacy_share_location INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_routes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      origin_coords TEXT,
      destination_coords TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      hazard_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      description TEXT NOT NULL,
      location_address TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      incident_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      image_url TEXT,
      upvotes INTEGER NOT NULL DEFAULT 0,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      duplicate_of TEXT,
      admin_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS incident_status_history (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      action_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS authorities (
      id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      municipality TEXT NOT NULL,
      area TEXT NOT NULL,
      department TEXT NOT NULL,
      officer_designation TEXT NOT NULL,
      officer_name TEXT NOT NULL,
      official_email TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pothole_complaints (
      id TEXT PRIMARY KEY,
      complaint_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      incident_id TEXT,
      image_url TEXT,
      detection_result TEXT NOT NULL,
      confidence REAL,
      severity_level TEXT NOT NULL,
      severity_score INTEGER NOT NULL,
      risk_score INTEGER NOT NULL,
      traffic_info TEXT,
      weather_impact TEXT,
      estimated_repair_cost TEXT,
      recommended_repair_action TEXT,
      repair_priority TEXT NOT NULL,
      suggested_urgency TEXT NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      municipality TEXT NOT NULL,
      area TEXT NOT NULL,
      road_name TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      authority_id TEXT,
      recipient_department TEXT,
      recipient_designation TEXT,
      recipient_name TEXT,
      recipient_email TEXT NOT NULL,
      is_manual_recipient INTEGER NOT NULL DEFAULT 0,
      email_subject TEXT NOT NULL,
      email_body TEXT NOT NULL,
      email_status TEXT NOT NULL DEFAULT 'Draft',
      email_error TEXT,
      email_message_id TEXT,
      sent_at TEXT,
      complaint_status TEXT NOT NULL DEFAULT 'Draft',
      repair_status TEXT NOT NULL DEFAULT 'Reported',
      ai_analysis_json TEXT DEFAULT '{}',
      agent_trace_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (authority_id) REFERENCES authorities(id) ON DELETE SET NULL
    );
  `);

  // Create indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_incidents_user ON incidents(user_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
    CREATE INDEX IF NOT EXISTS idx_incidents_hazard_type ON incidents(hazard_type);
    CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents(severity);
    CREATE INDEX IF NOT EXISTS idx_incidents_location ON incidents(latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_authorities_district_area ON authorities(district, area);
    CREATE INDEX IF NOT EXISTS idx_complaints_user ON pothole_complaints(user_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_district ON pothole_complaints(district);
    CREATE INDEX IF NOT EXISTS idx_complaints_email_status ON pothole_complaints(email_status);
    CREATE INDEX IF NOT EXISTS idx_complaints_repair_status ON pothole_complaints(repair_status);
    CREATE INDEX IF NOT EXISTS idx_complaints_location ON pothole_complaints(latitude, longitude);
  `);

  console.log('Database initialized successfully');
}

module.exports = { db, initDatabase };
