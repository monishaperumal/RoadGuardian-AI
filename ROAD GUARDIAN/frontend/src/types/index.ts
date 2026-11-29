export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  role: 'user' | 'responder' | 'admin';
  avatar_url?: string;
  is_active: number;
  created_at: string;
}

export interface EmergencyContact {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  relationship: string;
  is_primary: number;
}

export interface Incident {
  id: string;
  user_id: string;
  reporter_name?: string;
  hazard_type: HazardType;
  severity: Severity;
  description: string;
  location_address: string;
  latitude?: number;
  longitude?: number;
  incident_time: string;
  status: IncidentStatus;
  image_url?: string;
  upvotes: number;
  admin_notes?: string;
  created_at: string;
  updated_at: string;
}

export type HazardType = 'pothole' | 'accident' | 'waterlogging' | 'poor_lighting' | 'roadblock' | 'debris' | 'construction' | 'animal' | 'other';
export type Severity = 'low' | 'moderate' | 'high' | 'critical';
export type IncidentStatus = 'submitted' | 'under_review' | 'verified' | 'resolved' | 'rejected';

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: {
    mode?: string;
    disclaimer?: string;
    category?: string;
  };
  created_at: string;
}

export interface Conversation {
  id: string;
  title?: string;
  last_message?: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  is_read: number;
  action_url?: string;
  created_at: string;
}

export interface SavedRoute {
  id: string;
  name: string;
  origin: string;
  destination: string;
  created_at: string;
}

export interface UserPreferences {
  notification_email: number;
  notification_push: number;
  notification_sms: number;
  privacy_share_location: number;
}

export interface VisionAnalysis {
  detected: string;
  confidence: number;
  severity: Severity;
  severity_level?: Severity;
  severity_score?: number;
  risk_score?: number;
  repair_priority?: string;
  suggested_urgency?: string;
  estimated_repair_cost?: string;
  recommended_repair_action?: string;
  traffic_info?: string;
  weather_impact?: string;
  gis_context?: {
    nearbyComplaintsCount?: number;
    nearbyIncidentsCount?: number;
    weatherImpact?: string | null;
  };
  description: string;
  recommendations: string[];
  hazard_type?: HazardType | null;
  image_url?: string;
  analyzed_at: string;
  mode: 'demo' | 'ai_powered';
  disclaimer: string;
  legal_notice: string;
}

export interface Authority {
  id: string;
  state: string;
  district: string;
  municipality: string;
  area: string;
  department: string;
  officer_designation: string;
  officer_name: string;
  official_email: string;
  is_demo: number;
  is_active: number;
  created_at?: string;
  updated_at?: string;
}

export interface DistrictOption {
  state: string;
  district: string;
  municipalities: string[];
  areas: string[];
}

export type EmailStatus = 'Draft' | 'Sent' | 'Failed';
export type RepairStatus = 'Reported' | 'Assigned' | 'Repairing' | 'Completed';
export type ComplaintStatus = 'Draft' | 'Submitted' | 'Acknowledged' | 'In Progress' | 'Resolved';

export interface PotholeComplaint {
  id: string;
  complaint_code: string;
  user_id: string;
  reporter_name?: string;
  reporter_email?: string;
  image_url?: string | null;
  detection_result: string;
  confidence?: number;
  severity_level: Severity;
  severity_score: number;
  risk_score: number;
  traffic_info?: string;
  weather_impact?: string;
  estimated_repair_cost?: string;
  recommended_repair_action?: string;
  repair_priority: string;
  suggested_urgency: string;
  state: string;
  district: string;
  municipality: string;
  area: string;
  road_name: string;
  latitude?: number | null;
  longitude?: number | null;
  authority_id?: string | null;
  recipient_department?: string;
  recipient_designation?: string;
  recipient_name?: string;
  recipient_email: string;
  is_manual_recipient: number;
  email_subject: string;
  email_body: string;
  email_status: EmailStatus;
  email_error?: string | null;
  email_message_id?: string | null;
  sent_at?: string | null;
  complaint_status: ComplaintStatus;
  repair_status: RepairStatus;
  created_at: string;
  updated_at: string;
}

export interface EmailConfigStatus {
  configured: boolean;
  provider: string;
  from: string | null;
}

export interface IncidentStats {
  total: number;
  recent: number;
  resolved: number;
  byStatus: { status: string; count: number }[];
  bySeverity: { severity: string; count: number }[];
  byType: { hazard_type: string; count: number }[];
}
