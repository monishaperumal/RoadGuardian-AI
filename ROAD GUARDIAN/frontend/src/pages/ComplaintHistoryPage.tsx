import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import {
  FileText, Map as MapIcon, Search, Filter, RefreshCw, Mail, Send,
  AlertTriangle, CheckCircle, Clock, MapPin, ChevronDown, Plus, X, Loader
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import api, { getImageUrl } from '../lib/api';
import type { PotholeComplaint, Severity, EmailStatus, RepairStatus, EmailConfigStatus } from '../types';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import 'leaflet/dist/leaflet.css';

const SEVERITY_COLORS: Record<Severity, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

const EMAIL_STATUS_BADGES: Record<EmailStatus, string> = {
  Sent: 'bg-green-500/20 text-green-300 border-green-500/30',
  Draft: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Failed: 'bg-red-500/20 text-red-300 border-red-500/30',
};

const REPAIR_STATUS_BADGES: Record<RepairStatus, string> = {
  Reported: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  Assigned: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  Repairing: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
  Completed: 'bg-green-500/20 text-green-300 border-green-500/30',
};

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 13);
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [40, 40], maxZoom: 13 });
    }
  }, [points.length, map]);
  return null;
}

export default function ComplaintHistoryPage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [complaints, setComplaints] = useState<PotholeComplaint[]>([]);
  const [mapComplaints, setMapComplaints] = useState<PotholeComplaint[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [emailConfig, setEmailConfig] = useState<EmailConfigStatus>({ configured: false, provider: '', from: null });
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: '',
    district: '',
    priority: '',
    email_status: '',
    repair_status: '',
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Retry / Send modal state
  const [sendModalComplaint, setSendModalComplaint] = useState<PotholeComplaint | null>(null);
  const [sendForm, setSendForm] = useState({ recipient_email: '', email_subject: '', email_body: '' });
  const [sendingEmail, setSendingEmail] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (filters.search.trim()) params.append('search', filters.search.trim());
      if (filters.district) params.append('district', filters.district);
      if (filters.priority) params.append('priority', filters.priority);
      if (filters.email_status) params.append('email_status', filters.email_status);
      if (filters.repair_status) params.append('repair_status', filters.repair_status);

      const mapParams = new URLSearchParams();
      if (filters.district) mapParams.append('district', filters.district);
      if (filters.priority) mapParams.append('priority', filters.priority);
      if (filters.email_status) mapParams.append('email_status', filters.email_status);
      if (filters.repair_status) mapParams.append('repair_status', filters.repair_status);

      const [listRes, mapRes, emailRes] = await Promise.all([
        api.get(`/complaints?${params}`),
        api.get(`/complaints/map?${mapParams}`),
        api.get('/complaints/email-status'),
      ]);
      setComplaints(listRes.data.complaints || []);
      setDistricts(listRes.data.districts || []);
      setMapComplaints(mapRes.data.complaints || []);
      setEmailConfig(emailRes.data);
    } catch {
      toast.error('Failed to load complaint history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filters.district, filters.priority, filters.email_status, filters.repair_status]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const openSendModal = (c: PotholeComplaint) => {
    setSendModalComplaint(c);
    setSendForm({
      recipient_email: c.recipient_email,
      email_subject: c.email_subject,
      email_body: c.email_body,
    });
  };

  const handleRetrySend = async () => {
    if (!sendModalComplaint) return;
    setSendingEmail(true);
    try {
      const res = await api.post(`/complaints/${sendModalComplaint.id}/send`, sendForm);
      const updated: PotholeComplaint = res.data.complaint;
      setComplaints(prev => prev.map(item => item.id === updated.id ? updated : item));
      setMapComplaints(prev => prev.map(item => item.id === updated.id ? { ...item, ...updated } : item));
      setSendModalComplaint(null);

      if (res.data.emailDelivery.delivered) {
        toast.success(`Email sent for ${updated.complaint_code}!`);
      } else if (updated.email_status === 'Failed') {
        toast.error(`Email failed: ${res.data.emailDelivery.error}`);
      } else {
        toast(`Saved as Draft — SMTP email delivery is not configured on the server.`, { icon: '📝' });
      }
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to send email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRepairStatusChange = async (complaintId: string, repair_status: RepairStatus) => {
    try {
      const res = await api.put(`/complaints/${complaintId}/status`, { repair_status });
      const updated: PotholeComplaint = res.data.complaint;
      setComplaints(prev => prev.map(item => item.id === updated.id ? updated : item));
      setMapComplaints(prev => prev.map(item => item.id === updated.id ? { ...item, ...updated } : item));
      toast.success(`Repair status updated to ${repair_status}`);
    } catch {
      toast.error('Failed to update repair status');
    }
  };

  const counts = {
    total: complaints.length,
    sent: complaints.filter(c => c.email_status === 'Sent').length,
    draftOrFailed: complaints.filter(c => c.email_status !== 'Sent').length,
    highRisk: complaints.filter(c => c.severity_level === 'critical' || c.severity_level === 'high').length,
  };

  const mapPoints: [number, number][] = mapComplaints
    .filter(c => c.latitude != null && c.longitude != null)
    .map(c => [Number(c.latitude), Number(c.longitude)]);

  const canManageRepair = user?.role === 'admin' || user?.role === 'responder';

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="page-header">Pothole Complaint History &amp; GIS Map</h1>
          <p className="text-gray-400 text-sm">
            Track authority email complaints, repair progress, and high-risk pothole hotspots
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={loadData} className="btn-secondary flex items-center gap-2 py-2.5 px-4 text-sm">
            <RefreshCw size={15} /> Refresh
          </button>
          <Link to="/pothole-complaint" className="btn-primary flex items-center gap-2 py-2.5 px-4 text-sm">
            <Plus size={16} /> New Authority Complaint
          </Link>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="glass-card p-4">
          <span className="text-gray-400 text-xs block">Total Complaints</span>
          <span className="text-2xl font-bold text-white">{counts.total}</span>
        </div>
        <div className="glass-card p-4">
          <span className="text-gray-400 text-xs block">Emails Sent</span>
          <span className="text-2xl font-bold text-green-400">{counts.sent}</span>
        </div>
        <div className="glass-card p-4">
          <span className="text-gray-400 text-xs block">Draft / Failed</span>
          <span className="text-2xl font-bold text-amber-400">{counts.draftOrFailed}</span>
        </div>
        <div className="glass-card p-4">
          <span className="text-gray-400 text-xs block">High / Critical Risk</span>
          <span className="text-2xl font-bold text-red-400">{counts.highRisk}</span>
        </div>
      </div>

      {/* View Mode Switcher + Filters */}
      <div className="glass-card p-4 mb-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-2 p-1 bg-white/5 rounded-xl border border-white/10">
            <button
              onClick={() => setViewMode('list')}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                viewMode === 'list' ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white' : 'text-gray-400 hover:text-white'
              )}
            >
              <FileText size={15} /> Complaint History
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={clsx(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                viewMode === 'map' ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white' : 'text-gray-400 hover:text-white'
              )}
            >
              <MapIcon size={15} /> GIS Complaint Map ({mapComplaints.length})
            </button>
          </div>

          <span className={clsx(
            'text-xs px-3 py-1.5 rounded-full border',
            emailConfig.configured
              ? 'bg-green-500/10 border-green-500/30 text-green-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          )}>
            SMTP: {emailConfig.configured ? 'Configured' : 'Draft Mode (SMTP Not Configured)'}
          </span>
        </div>

        <form onSubmit={handleSearchSubmit} className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={filters.search}
              onChange={e => setFilters(p => ({ ...p, search: e.target.value }))}
              className="input-field pl-9 py-2 text-sm"
              placeholder="Search ID, road, area, email..."
            />
          </div>

          <select
            className="select-field py-2 text-sm"
            value={filters.district}
            onChange={e => setFilters(p => ({ ...p, district: e.target.value }))}
          >
            <option value="">All Districts</option>
            {districts.map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <select
            className="select-field py-2 text-sm"
            value={filters.priority}
            onChange={e => setFilters(p => ({ ...p, priority: e.target.value }))}
          >
            <option value="">All Priorities</option>
            <option value="P1 - Critical">P1 - Critical</option>
            <option value="P2 - High">P2 - High</option>
            <option value="P3 - Medium">P3 - Medium</option>
            <option value="P4 - Low">P4 - Low</option>
          </select>

          <select
            className="select-field py-2 text-sm"
            value={filters.email_status}
            onChange={e => setFilters(p => ({ ...p, email_status: e.target.value }))}
          >
            <option value="">All Email Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Failed">Failed</option>
          </select>

          <select
            className="select-field py-2 text-sm"
            value={filters.repair_status}
            onChange={e => setFilters(p => ({ ...p, repair_status: e.target.value }))}
          >
            <option value="">All Repair Statuses</option>
            <option value="Reported">Reported</option>
            <option value="Assigned">Assigned</option>
            <option value="Repairing">Repairing</option>
            <option value="Completed">Completed</option>
          </select>
        </form>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><LoadingSpinner size="lg" label="Loading complaints..." /></div>
      ) : viewMode === 'map' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400">
            <span className="font-medium text-gray-300 flex items-center gap-1"><Filter size={12} /> Severity / Risk:</span>
            {Object.entries(SEVERITY_COLORS).map(([sev, color]) => (
              <div key={sev} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                <span className="capitalize">{sev}</span>
              </div>
            ))}
            <span className="text-cyan-400 ml-auto">High-risk potholes are highlighted with larger pulsing rings</span>
          </div>

          <div className="rounded-2xl overflow-hidden border border-white/10" style={{ height: '540px' }}>
            <MapContainer
              center={mapPoints[0] || [11.0183, 76.9685]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {mapPoints.length > 0 && <FitBounds points={mapPoints} />}

              {mapComplaints.filter(c => c.latitude != null && c.longitude != null).map(c => {
                const isHighRisk = c.severity_level === 'critical' || c.risk_score >= 80;
                const color = SEVERITY_COLORS[c.severity_level] || '#f97316';
                return (
                  <CircleMarker
                    key={c.id}
                    center={[Number(c.latitude), Number(c.longitude)]}
                    radius={isHighRisk ? 14 : 9}
                    fillColor={color}
                    color={isHighRisk ? '#ffffff' : color}
                    weight={isHighRisk ? 3 : 2}
                    opacity={0.95}
                    fillOpacity={0.7}
                  >
                    <Popup maxWidth={300}>
                      <div className="text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-cyan-400">{c.complaint_code}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ backgroundColor: `${color}33`, color }}>
                            {c.repair_priority}
                          </span>
                        </div>
                        <p className="font-semibold text-white">{c.road_name}</p>
                        <p className="text-gray-400">📍 {c.area}, {c.district} ({c.municipality})</p>
                        <p className="text-gray-300">{c.detection_result} · Risk {c.risk_score}/100</p>
                        <div className="flex items-center justify-between pt-1 border-t border-white/10">
                          <span>Email: <strong>{c.email_status}</strong></span>
                          <span>Repair: <strong>{c.repair_status}</strong></span>
                        </div>
                        {c.image_url && (
                          <img src={getImageUrl(c.image_url)} alt={c.complaint_code} className="w-full h-24 object-cover rounded-lg mt-1" />
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>
        </div>
      ) : complaints.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <FileText size={44} className="text-gray-600 mx-auto mb-3" />
          <h3 className="text-white font-semibold mb-2">No complaints match your filters</h3>
          <p className="text-gray-400 text-sm mb-5">Analyze a pothole image and submit your first authority complaint.</p>
          <Link to="/pothole-complaint" className="btn-primary inline-flex items-center gap-2">
            <Plus size={16} /> Create Pothole Complaint
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {complaints.map(c => (
            <div key={c.id} className="glass-card overflow-hidden hover:border-white/20 transition-all">
              <div
                className="p-5 cursor-pointer"
                onClick={() => setExpandedId(expandedId === c.id ? null : c.id)}
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="space-y-1.5 flex-1 min-w-[240px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        {c.complaint_code}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full severity-${c.severity_level}`}>
                        {c.repair_priority}
                      </span>
                      <span className="text-xs text-gray-400">Risk {c.risk_score}/100</span>
                    </div>

                    <p className="text-white font-semibold text-sm">{c.road_name} — {c.area}, {c.district}</p>

                    <div className="flex items-center gap-4 flex-wrap text-xs text-gray-400">
                      <span className="flex items-center gap-1"><Mail size={12} /> {c.recipient_email}</span>
                      <span className="flex items-center gap-1"><Clock size={12} /> {format(new Date(c.created_at), 'PPp')}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={clsx('text-xs px-2.5 py-1 rounded-full border font-medium', EMAIL_STATUS_BADGES[c.email_status])}>
                      Email: {c.email_status}
                    </span>
                    <span className={clsx('text-xs px-2.5 py-1 rounded-full border font-medium', REPAIR_STATUS_BADGES[c.repair_status])}>
                      Repair: {c.repair_status}
                    </span>
                    <ChevronDown size={16} className={clsx('text-gray-400 transition-transform', expandedId === c.id && 'rotate-180')} />
                  </div>
                </div>
              </div>

              {expandedId === c.id && (
                <div className="px-5 pb-5 pt-4 border-t border-white/10 space-y-4 animate-fade-in">
                  <div className="grid md:grid-cols-3 gap-4 text-xs">
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <span className="text-gray-500 block font-medium">Location &amp; GIS</span>
                      <p className="text-white">{c.road_name}</p>
                      <p className="text-gray-300">{c.area}, {c.municipality}</p>
                      <p className="text-gray-400">{c.district}, {c.state}</p>
                      {c.latitude != null && c.longitude != null && (
                        <p className="text-cyan-400 font-mono flex items-center gap-1">
                          <MapPin size={11} /> {Number(c.latitude).toFixed(5)}, {Number(c.longitude).toFixed(5)}
                        </p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <span className="text-gray-500 block font-medium">AI Assessment</span>
                      <p className="text-white">{c.detection_result}</p>
                      <p className="text-gray-300">Severity Score: {c.severity_score}/100 · Risk: {c.risk_score}/100</p>
                      <p className="text-gray-400">Est. Cost: {c.estimated_repair_cost || 'N/A'}</p>
                      <p className="text-amber-300">{c.suggested_urgency}</p>
                    </div>

                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1">
                      <span className="text-gray-500 block font-medium">Authority &amp; Delivery</span>
                      <p className="text-white">{c.recipient_name || 'Concerned Official'}</p>
                      <p className="text-gray-300">{c.recipient_designation}</p>
                      <p className="text-cyan-400 font-mono">{c.recipient_email}</p>
                      {c.email_error && (
                        <p className="text-red-400 mt-1 flex items-start gap-1">
                          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" /> {c.email_error}
                        </p>
                      )}
                      {c.sent_at && (
                        <p className="text-green-400 flex items-center gap-1">
                          <CheckCircle size={12} /> Sent {format(new Date(c.sent_at), 'PPp')}
                        </p>
                      )}
                    </div>
                  </div>

                  {c.image_url && (
                    <div>
                      <span className="text-xs text-gray-500 block mb-1.5">Pothole Evidence Photo:</span>
                      <img src={getImageUrl(c.image_url)} alt={c.complaint_code} className="max-h-48 rounded-xl border border-white/10 object-cover" />
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                    <p className="text-xs text-gray-400 font-medium mb-1">Subject: <span className="text-white">{c.email_subject}</span></p>
                    <pre className="text-xs text-gray-300 whitespace-pre-wrap font-mono max-h-48 overflow-y-auto">{c.email_body}</pre>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2">
                      {(c.user_id === user?.id || user?.role === 'admin') && c.email_status !== 'Sent' && (
                        <button
                          onClick={() => openSendModal(c)}
                          className="btn-primary py-2 px-4 text-xs flex items-center gap-1.5"
                        >
                          <Send size={13} /> {c.email_status === 'Failed' ? 'Retry Send Email' : 'Edit & Send Email'}
                        </button>
                      )}
                    </div>

                    {canManageRepair && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400">Update Repair Status:</span>
                        <select
                          value={c.repair_status}
                          onChange={e => handleRepairStatusChange(c.id, e.target.value as RepairStatus)}
                          className="select-field py-1.5 px-3 text-xs w-auto"
                        >
                          <option value="Reported">Reported</option>
                          <option value="Assigned">Assigned</option>
                          <option value="Repairing">Repairing</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Edit & Send / Retry Modal */}
      {sendModalComplaint && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-2xl p-6 space-y-4 bg-[#0a1224] border border-cyan-500/30">
            <div className="flex items-center justify-between">
              <h3 className="text-white font-semibold flex items-center gap-2">
                <Mail size={18} className="text-cyan-400" />
                Send Complaint {sendModalComplaint.complaint_code}
              </h3>
              <button onClick={() => setSendModalComplaint(null)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            {!emailConfig.configured && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                SMTP email credentials are not configured in `backend/.env`. Clicking send will validate and keep the complaint as <strong>Draft</strong> until SMTP is configured.
              </div>
            )}

            <div>
              <label className="text-xs text-gray-400 block mb-1">Recipient Email</label>
              <input
                type="email"
                value={sendForm.recipient_email}
                onChange={e => setSendForm(p => ({ ...p, recipient_email: e.target.value }))}
                className="input-field py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="text-xs text-gray-400 block mb-1">Email Subject</label>
              <input
                value={sendForm.email_subject}
                onChange={e => setSendForm(p => ({ ...p, email_subject: e.target.value }))}
                className="input-field py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-gray-400 block mb-1">Email Body</label>
              <textarea
                rows={10}
                value={sendForm.email_body}
                onChange={e => setSendForm(p => ({ ...p, email_body: e.target.value }))}
                className="input-field text-xs font-mono"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button onClick={() => setSendModalComplaint(null)} className="btn-secondary py-2 px-4 text-sm">Cancel</button>
              <button onClick={handleRetrySend} disabled={sendingEmail} className="btn-primary py-2 px-5 text-sm flex items-center gap-2">
                {sendingEmail ? <Loader size={14} className="animate-spin" /> : <Send size={14} />}
                Send Complaint to Authority
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
