import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { Filter, RefreshCw, AlertTriangle, Info } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { Incident, HazardType, Severity, PotholeComplaint } from '../types';
import { formatDistanceToNow } from 'date-fns';
import 'leaflet/dist/leaflet.css';

const SEVERITY_COLORS: Record<Severity, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole', accident: 'Accident', waterlogging: 'Flooding',
  poor_lighting: 'Poor Lighting', roadblock: 'Roadblock', debris: 'Debris',
  construction: 'Construction', animal: 'Animal', other: 'Other',
};

const HAZARD_TYPES: HazardType[] = ['pothole', 'accident', 'waterlogging', 'poor_lighting', 'roadblock', 'debris', 'construction', 'animal', 'other'];
const SEVERITIES: Severity[] = ['low', 'moderate', 'high', 'critical'];

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 13);
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
    }
  }, [points.length, map]);
  return null;
}

export default function HazardMapPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [complaints, setComplaints] = useState<PotholeComplaint[]>([]);
  const [showComplaints, setShowComplaints] = useState(true);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ hazard_type: '', severity: '', days: '30' });
  const [showFilters, setShowFilters] = useState(false);
  const [mapCenter] = useState<[number, number]>([40.7128, -74.006]);

  const loadIncidents = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.hazard_type) params.append('hazard_type', filters.hazard_type);
      if (filters.severity) params.append('severity', filters.severity);
      params.append('days', filters.days);
      const [incRes, compRes] = await Promise.all([
        api.get(`/incidents/map?${params}`),
        api.get('/complaints/map'),
      ]);
      setIncidents(incRes.data.incidents);
      setComplaints(compRes.data.complaints || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadIncidents(); }, [filters]);

  const counts = {
    total: incidents.length,
    critical: incidents.filter(i => i.severity === 'critical').length,
    high: incidents.filter(i => i.severity === 'high').length,
  };

  const allMapPoints: [number, number][] = [
    ...incidents.filter(i => i.latitude != null && i.longitude != null).map(i => [Number(i.latitude), Number(i.longitude)] as [number, number]),
    ...(showComplaints ? complaints.filter(c => c.latitude != null && c.longitude != null).map(c => [Number(c.latitude), Number(c.longitude)] as [number, number]) : [])
  ];

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="page-header">Guardian Risk Radar</h1>
          <p className="text-gray-400 text-sm">Live interactive hazard map — powered by community reports</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setShowFilters(!showFilters)} className="btn-secondary flex items-center gap-2">
            <Filter size={16} /> Filters
          </button>
          <button onClick={loadIncidents} className="btn-secondary flex items-center gap-2">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Active Reports', value: counts.total, color: 'text-cyan-400' },
          { label: 'High Severity', value: counts.high, color: 'text-orange-400' },
          { label: 'Critical', value: counts.critical, color: 'text-red-400' },
        ].map(stat => (
          <div key={stat.label} className="glass-card p-4 text-center">
            <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
            <div className="text-gray-400 text-xs mt-1">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="glass-card p-5 mb-6 animate-slide-up">
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="text-sm text-gray-400 mb-2 block">Hazard Type</label>
              <select className="select-field" value={filters.hazard_type} onChange={e => setFilters(p => ({ ...p, hazard_type: e.target.value }))}>
                <option value="">All Types</option>
                {HAZARD_TYPES.map(t => <option key={t} value={t}>{HAZARD_LABELS[t]}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-2 block">Severity</label>
              <select className="select-field" value={filters.severity} onChange={e => setFilters(p => ({ ...p, severity: e.target.value }))}>
                <option value="">All Severities</option>
                {SEVERITIES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-2 block">Time Period</label>
              <select className="select-field" value={filters.days} onChange={e => setFilters(p => ({ ...p, days: e.target.value }))}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Severity legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 text-xs text-gray-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-medium text-gray-300">Severity:</span>
          {Object.entries(SEVERITY_COLORS).map(([sev, color]) => (
            <div key={sev} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
              <span className="capitalize">{sev}</span>
            </div>
          ))}
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-cyan-300">
          <input
            type="checkbox"
            checked={showComplaints}
            onChange={e => setShowComplaints(e.target.checked)}
            className="rounded border-white/20 bg-white/10 text-cyan-500"
          />
          <span>Show Authority Pothole Complaints ({complaints.length})</span>
        </label>
      </div>

      {/* Map */}
      <div className="relative rounded-2xl overflow-hidden" style={{ height: '520px' }}>
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0a0f1e]/80 rounded-2xl">
            <LoadingSpinner size="lg" label="Loading hazard data..." />
          </div>
        )}

        <MapContainer
          center={mapCenter}
          zoom={12}
          style={{ height: '100%', width: '100%' }}
          className="rounded-2xl"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {allMapPoints.length > 0 && <FitBounds points={allMapPoints} />}

          {incidents.filter(i => i.latitude && i.longitude).map(incident => (
            <CircleMarker
              key={incident.id}
              center={[incident.latitude!, incident.longitude!]}
              radius={incident.severity === 'critical' ? 14 : incident.severity === 'high' ? 11 : 8}
              fillColor={SEVERITY_COLORS[incident.severity]}
              color={SEVERITY_COLORS[incident.severity]}
              weight={2}
              opacity={0.9}
              fillOpacity={0.6}
            >
              <Popup maxWidth={280}>
                <div className="text-sm space-y-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={14} style={{ color: SEVERITY_COLORS[incident.severity] }} />
                    <strong>{HAZARD_LABELS[incident.hazard_type]}</strong>
                  </div>
                  <p className="text-gray-300">{incident.description}</p>
                  <div className="grid grid-cols-2 gap-1 text-xs">
                    <div>
                      <span className="text-gray-500">Severity: </span>
                      <span style={{ color: SEVERITY_COLORS[incident.severity] }} className="font-medium capitalize">
                        {incident.severity}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Status: </span>
                      <span className="text-white capitalize">{incident.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <p className="text-gray-500 text-xs border-t border-white/10 pt-1">
                    📍 {incident.location_address}
                  </p>
                  <p className="text-gray-500 text-xs">
                    🕐 {formatDistanceToNow(new Date(incident.created_at), { addSuffix: true })}
                  </p>
                  <div className="flex items-start gap-1 text-xs text-amber-400/70 bg-amber-500/10 rounded p-1.5">
                    <Info size={10} className="mt-0.5 flex-shrink-0" />
                    <span>Community report — not officially verified</span>
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          ))}

          {showComplaints && complaints.filter(c => c.latitude != null && c.longitude != null).map(c => (
            <CircleMarker
              key={`complaint-${c.id}`}
              center={[Number(c.latitude), Number(c.longitude)]}
              radius={c.severity_level === 'critical' || c.risk_score >= 80 ? 15 : 10}
              fillColor={SEVERITY_COLORS[c.severity_level] || '#f97316'}
              color="#22d3ee"
              weight={3}
              opacity={0.95}
              fillOpacity={0.75}
            >
              <Popup maxWidth={290}>
                <div className="text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-cyan-400">{c.complaint_code}</span>
                    <span className="text-orange-300 font-semibold">{c.repair_priority}</span>
                  </div>
                  <p className="font-semibold text-white">{c.road_name}</p>
                  <p className="text-gray-400">📍 {c.area}, {c.district}</p>
                  <p className="text-gray-300">{c.detection_result} (Risk {c.risk_score}/100)</p>
                  <p className="text-gray-400">Email: {c.email_status} · Repair: {c.repair_status}</p>
                </div>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>

      <p className="text-gray-500 text-xs mt-3 flex items-center gap-1.5">
        <Info size={12} /> Hazard markers represent community-submitted reports. Unverified reports are labelled accordingly. Always exercise caution on the road regardless of reported data.
      </p>
    </DashboardLayout>
  );
}
