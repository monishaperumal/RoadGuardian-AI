import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import {
  Camera, MapPin, Building2, Mail, Send, CheckCircle, AlertTriangle,
  Crosshair, Sparkles, FileText, ArrowRight, Loader, Info, Edit3, Save, ShieldCheck, Map as MapIcon
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import api, { getImageUrl } from '../lib/api';
import type { VisionAnalysis, Authority, DistrictOption, EmailConfigStatus, PotholeComplaint } from '../types';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';
import 'leaflet/dist/leaflet.css';

const PIPELINE_STEPS = [
  'Image Upload',
  'Pothole Detection',
  'Severity Analysis',
  'Risk Assessment',
  'GIS Location',
  'Authority Mapping',
  'Complaint Generation',
  'Email Preview',
  'Confirmation',
  'Email Notification',
  'Complaint Tracking',
];

function LocationPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) { onPick(e.latlng.lat, e.latlng.lng); }
  });
  return null;
}

function RecenterMap({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => { map.setView(center, 14); }, [center, map]);
  return null;
}

export default function PotholeComplaintPage() {
  const routerLocation = useLocation();
  const navigate = useNavigate();
  const stateAnalysis = (routerLocation.state as { analysis?: VisionAnalysis } | null)?.analysis || null;

  const [analysis, setAnalysis] = useState<VisionAnalysis | null>(stateAnalysis);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [districts, setDistricts] = useState<DistrictOption[]>([]);
  const [emailConfig, setEmailConfig] = useState<EmailConfigStatus>({ configured: false, provider: 'Checking...', from: null });

  const [locForm, setLocForm] = useState({
    state: 'Tamil Nadu',
    district: 'Coimbatore',
    municipality: 'Coimbatore City Municipal Corporation',
    area: 'Gandhipuram',
    road_name: '',
    latitude: '',
    longitude: '',
  });
  const [customDistrict, setCustomDistrict] = useState(false);
  const [customArea, setCustomArea] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [mapCenter, setMapCenter] = useState<[number, number]>([11.0183, 76.9685]);

  const [matchedAuthority, setMatchedAuthority] = useState<Authority | null>(null);
  const [authorityMatched, setAuthorityMatched] = useState<boolean>(false);
  const [manualMode, setManualMode] = useState(false);

  const [draft, setDraft] = useState({
    preview_complaint_code: '',
    recipient_name: '',
    recipient_designation: '',
    recipient_department: '',
    recipient_email: '',
    email_subject: '',
    email_body: '',
    severity_score: stateAnalysis?.severity_score || 78,
    risk_score: stateAnalysis?.risk_score || 82,
    repair_priority: stateAnalysis?.repair_priority || 'P2 - High',
    suggested_urgency: stateAnalysis?.suggested_urgency || 'High (Within 48–72 Hours)',
    estimated_repair_cost: stateAnalysis?.estimated_repair_cost || '₹18,000 – ₹34,000',
    recommended_repair_action: stateAnalysis?.recommended_repair_action || 'Full-depth asphalt patching and compaction.',
    traffic_info: stateAnalysis?.traffic_info || '',
    weather_impact: stateAnalysis?.weather_impact || '',
  });

  const [preparing, setPreparing] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    complaint: PotholeComplaint;
    emailDelivery: { attempted: boolean; delivered: boolean; status: string; error?: string | null };
  } | null>(null);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [authRes, emailRes] = await Promise.all([
          api.get('/authorities'),
          api.get('/complaints/email-status'),
        ]);
        setDistricts(authRes.data.districts || []);
        setEmailConfig(emailRes.data);
      } catch {
        toast.error('Failed to load authority directory');
      }
    };
    loadInitial();
  }, []);

  // Automatically match authority when district/area changes
  useEffect(() => {
    if (!locForm.district && !locForm.area) return;
    const matchAuthority = async () => {
      try {
        const params = new URLSearchParams({
          state: locForm.state,
          district: locForm.district,
          municipality: locForm.municipality,
          area: locForm.area,
        });
        const res = await api.get(`/authorities/match?${params}`);
        if (res.data.matched && res.data.authority) {
          setMatchedAuthority(res.data.authority);
          setAuthorityMatched(true);
          if (!manualMode) {
            setDraft(prev => ({
              ...prev,
              recipient_name: res.data.authority.officer_name,
              recipient_designation: res.data.authority.officer_designation,
              recipient_department: res.data.authority.department,
              recipient_email: res.data.authority.official_email,
            }));
          }
        } else {
          setMatchedAuthority(null);
          setAuthorityMatched(false);
        }
      } catch {
        // ignore transient match lookup error
      }
    };
    matchAuthority();
  }, [locForm.district, locForm.area, locForm.municipality, locForm.state]);

  const selectedDistrictObj = districts.find(d => d.district === locForm.district);

  const handleDistrictSelect = (val: string) => {
    if (val === '__custom__') {
      setCustomDistrict(true);
      setCustomArea(true);
      setLocForm(p => ({ ...p, district: '', area: '', municipality: '' }));
      setManualMode(true);
      return;
    }
    setCustomDistrict(false);
    setCustomArea(false);
    setManualMode(false);
    const found = districts.find(d => d.district === val);
    setLocForm(p => ({
      ...p,
      state: found?.state || p.state,
      district: val,
      municipality: found?.municipalities[0] || '',
      area: found?.areas[0] || '',
    }));
  };

  const handleAreaSelect = (val: string) => {
    if (val === '__custom__') {
      setCustomArea(true);
      setLocForm(p => ({ ...p, area: '' }));
      return;
    }
    setCustomArea(false);
    setLocForm(p => ({ ...p, area: val }));
  };

  const handleImageUpload = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      toast.error('Image must be under 15MB');
      return;
    }
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      if (locForm.latitude && locForm.longitude) {
        fd.append('latitude', locForm.latitude);
        fd.append('longitude', locForm.longitude);
      }
      const res = await api.post('/vision/analyze', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setAnalysis(res.data);
      toast.success('Pothole AI analysis complete!');
    } catch {
      toast.error('Failed to analyze image');
    } finally {
      setUploadingImage(false);
    }
  };

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser. Please enter coordinates or pick on the map.');
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocForm(p => ({ ...p, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }));
        setMapCenter([lat, lng]);
        setCapturingGps(false);
        toast.success(`GPS captured: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      },
      () => {
        setCapturingGps(false);
        toast.error('Unable to capture GPS. You can click the map or enter location manually.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleMapClick = (lat: number, lng: number) => {
    setLocForm(p => ({ ...p, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }));
    setMapCenter([lat, lng]);
  };

  const handleGeneratePreview = async () => {
    if (!analysis) {
      toast.error('Please upload and analyze a pothole image first.');
      return;
    }
    if (!locForm.state.trim() || !locForm.district.trim() || !locForm.municipality.trim() || !locForm.area.trim() || !locForm.road_name.trim()) {
      toast.error('Please complete State, District, Municipality, Area, and Road Name.');
      return;
    }

    setPreparing(true);
    try {
      const res = await api.post('/complaints/prepare', {
        analysis,
        location: locForm,
        manualAuthority: manualMode || !authorityMatched ? {
          officer_name: draft.recipient_name,
          officer_designation: draft.recipient_designation,
          department: draft.recipient_department,
          official_email: draft.recipient_email,
        } : null,
      });

      const data = res.data;
      setEmailConfig(data.email_config);
      if (data.location) {
        setLocForm(p => ({
          ...p,
          state: data.location.state || p.state,
          district: data.location.district || p.district,
          municipality: data.location.municipality || p.municipality,
          area: data.location.area || p.area,
          road_name: data.location.road_name || p.road_name,
        }));
      }

      setDraft(prev => ({
        ...prev,
        preview_complaint_code: data.preview_complaint_code,
        recipient_name: (manualMode ? prev.recipient_name : data.draft.recipient_name) || prev.recipient_name || 'Concerned Road Engineer',
        recipient_designation: (manualMode ? prev.recipient_designation : data.draft.recipient_designation) || prev.recipient_designation || 'Municipal Road Maintenance Authority',
        recipient_department: (manualMode ? prev.recipient_department : data.draft.recipient_department) || prev.recipient_department || 'Road Maintenance Department',
        recipient_email: (manualMode ? prev.recipient_email : data.draft.recipient_email) || prev.recipient_email,
        email_subject: data.draft.subject,
        email_body: data.draft.body,
        severity_score: data.risk.severity_score,
        risk_score: data.risk.risk_score,
        repair_priority: data.risk.repair_priority,
        suggested_urgency: data.risk.suggested_urgency,
        estimated_repair_cost: data.risk.estimated_repair_cost,
        recommended_repair_action: data.risk.recommended_repair_action,
        traffic_info: data.risk.traffic_info,
        weather_impact: data.risk.weather_impact,
      }));
      setPreviewReady(true);
      toast.success('Complaint email draft generated! Review and confirm before sending.');
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to generate complaint draft');
    } finally {
      setPreparing(false);
    }
  };

  const handleSubmitComplaint = async (sendEmail: boolean) => {
    if (!draft.recipient_email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.recipient_email.trim())) {
      toast.error('Please enter a valid recipient email address.');
      return;
    }
    if (!draft.email_subject.trim() || !draft.email_body.trim()) {
      toast.error('Email subject and body cannot be empty.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/complaints', {
        image_url: analysis?.image_url || null,
        detection_result: analysis?.detected || 'Pothole / Road Surface Damage',
        confidence: analysis?.confidence || 80,
        severity_level: analysis?.severity || 'high',
        severity_score: draft.severity_score,
        risk_score: draft.risk_score,
        traffic_info: draft.traffic_info,
        weather_impact: draft.weather_impact,
        estimated_repair_cost: draft.estimated_repair_cost,
        recommended_repair_action: draft.recommended_repair_action,
        repair_priority: draft.repair_priority,
        suggested_urgency: draft.suggested_urgency,
        state: locForm.state,
        district: locForm.district,
        municipality: locForm.municipality,
        area: locForm.area,
        road_name: locForm.road_name,
        latitude: locForm.latitude || null,
        longitude: locForm.longitude || null,
        authority_id: manualMode ? null : matchedAuthority?.id || null,
        recipient_department: draft.recipient_department,
        recipient_designation: draft.recipient_designation,
        recipient_name: draft.recipient_name,
        recipient_email: draft.recipient_email.trim(),
        is_manual_recipient: manualMode || !authorityMatched,
        email_subject: draft.email_subject,
        email_body: draft.email_body,
        send_email: sendEmail,
        ai_analysis: analysis || {},
      });

      setSubmittedResult({
        complaint: res.data.complaint,
        emailDelivery: res.data.emailDelivery,
      });

      if (res.data.emailDelivery.delivered) {
        toast.success(`Complaint ${res.data.complaint.complaint_code} sent to authority!`);
      } else if (res.data.complaint.email_status === 'Failed') {
        toast.error(`Saved as ${res.data.complaint.complaint_code}, but email failed: ${res.data.emailDelivery.error}`);
      } else {
        toast(`Saved as Draft (${res.data.complaint.complaint_code}). SMTP delivery is not configured.`, { icon: '📝' });
      }
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to submit complaint');
    } finally {
      setSubmitting(false);
    }
  };

  // Current active stage for visual stepper
  const activePipelineIdx = submittedResult
    ? 10
    : previewReady
      ? 7
      : analysis
        ? 4
        : 0;

  if (submittedResult) {
    const { complaint, emailDelivery } = submittedResult;
    return (
      <DashboardLayout>
        <div className="max-w-3xl mx-auto py-8 animate-scale-in">
          <div className="glass-card p-8 text-center">
            <div className={clsx(
              'w-20 h-20 rounded-full mx-auto flex items-center justify-center mb-5 border',
              emailDelivery.delivered
                ? 'bg-green-500/20 border-green-500/40 text-green-400'
                : complaint.email_status === 'Failed'
                  ? 'bg-red-500/20 border-red-500/40 text-red-400'
                  : 'bg-amber-500/20 border-amber-500/40 text-amber-400'
            )}>
              {emailDelivery.delivered ? <CheckCircle size={36} /> : <AlertTriangle size={36} />}
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-mono mb-3">
              Complaint ID: {complaint.complaint_code}
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">
              {emailDelivery.delivered
                ? 'Complaint Sent to Authority!'
                : complaint.email_status === 'Failed'
                  ? 'Complaint Recorded — Email Delivery Failed'
                  : 'Complaint Saved as Draft'}
            </h2>

            <p className="text-gray-400 text-sm max-w-xl mx-auto mb-6">
              {emailDelivery.delivered
                ? `Your formal pothole complaint was emailed to ${complaint.recipient_email} and is now tracked in Complaint History.`
                : complaint.email_status === 'Failed'
                  ? `Delivery error: ${emailDelivery.error || 'Unknown SMTP error'}. Your complaint is saved and can be retried from Complaint History.`
                  : 'Actual email delivery is not enabled because SMTP credentials are not configured on the server. Your complete email draft and tracking record have been saved.'}
            </p>

            <div className="grid sm:grid-cols-4 gap-3 text-left mb-6">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="text-gray-500 text-xs block">Complaint ID</span>
                <span className="text-cyan-400 font-mono text-sm font-semibold">{complaint.complaint_code}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="text-gray-500 text-xs block">Email Status</span>
                <span className={clsx('text-sm font-semibold',
                  complaint.email_status === 'Sent' ? 'text-green-400' :
                  complaint.email_status === 'Failed' ? 'text-red-400' : 'text-amber-400'
                )}>{complaint.email_status}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="text-gray-500 text-xs block">Priority</span>
                <span className="text-orange-400 text-sm font-semibold">{complaint.repair_priority}</span>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="text-gray-500 text-xs block">Repair Status</span>
                <span className="text-white text-sm font-semibold">{complaint.repair_status}</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/complaints" className="btn-primary flex items-center gap-2">
                <FileText size={16} /> View Complaint History &amp; GIS Map
              </Link>
              <button
                onClick={() => {
                  setSubmittedResult(null);
                  setPreviewReady(false);
                  setAnalysis(null);
                  navigate('/road-analyzer');
                }}
                className="btn-secondary flex items-center gap-2"
              >
                <Camera size={16} /> Analyze Another Road
              </button>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="page-header">Smart Pothole Complaint &amp; Authority Email Agent</h1>
          <p className="text-gray-400 text-sm">
            Multi-agent pipeline: detection, risk scoring, GIS mapping, authority routing, and formal email dispatch
          </p>
        </div>
        <Link to="/complaints" className="btn-secondary flex items-center gap-2 text-sm py-2.5 px-4">
          <FileText size={15} /> Complaint History
        </Link>
      </div>

      {/* Multi-agent workflow stepper */}
      <div className="glass-card p-4 mb-6 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {PIPELINE_STEPS.map((label, idx) => {
            const done = idx < activePipelineIdx;
            const current = idx === activePipelineIdx;
            return (
              <div key={label} className="flex items-center gap-2">
                <div className={clsx(
                  'px-2.5 py-1 rounded-lg text-xs font-medium border transition-all',
                  done ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300' :
                  current ? 'bg-teal-500/20 border-teal-400 text-white' :
                  'bg-white/5 border-white/10 text-gray-500'
                )}>
                  {idx + 1}. {label}
                </div>
                {idx < PIPELINE_STEPS.length - 1 && <ArrowRight size={12} className="text-gray-600" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* SMTP delivery mode banner */}
      <div className={clsx(
        'mb-6 p-4 rounded-xl border flex items-start gap-3 text-xs',
        emailConfig.configured
          ? 'bg-green-500/10 border-green-500/30 text-green-300'
          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
      )}>
        <Info size={16} className="flex-shrink-0 mt-0.5" />
        <div>
          {emailConfig.configured ? (
            <p><strong>Email Notification Agent Ready:</strong> Live email delivery enabled via {emailConfig.provider}.</p>
          ) : (
            <p>
              <strong>Draft / Preview Mode (SMTP Not Configured):</strong> Actual email delivery is not enabled because SMTP credentials (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) are not configured in `backend/.env`. You can still generate, edit, preview, and track complaints as <strong>Draft</strong>.
            </p>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Image + AI Analysis + Location + Authority */}
        <div className="lg:col-span-6 space-y-5">
          {/* 1. Pothole Image & AI Detection */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                <Camera size={16} className="text-cyan-400" /> 1. Pothole Evidence &amp; AI Analysis
              </h3>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={e => e.target.files?.[0] && handleImageUpload(e.target.files[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingImage}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
              >
                {uploadingImage ? 'Analyzing...' : analysis ? 'Replace Image' : 'Upload Image'}
              </button>
            </div>

            {analysis ? (
              <div className="space-y-3">
                {analysis.image_url && (
                  <img
                    src={getImageUrl(analysis.image_url)}
                    alt="Detected pothole"
                    className="w-full h-48 object-cover rounded-xl border border-white/10"
                  />
                )}
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-white font-semibold text-sm">{analysis.detected}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full severity-${analysis.severity}`}>
                      {analysis.severity.toUpperCase()} ({analysis.confidence}% conf.)
                    </span>
                  </div>
                  <p className="text-gray-400 text-xs">{analysis.description}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-xs">
                    <div><span className="text-gray-500 block">Severity</span><span className="text-white font-semibold">{draft.severity_score}/100</span></div>
                    <div><span className="text-gray-500 block">Risk Score</span><span className="text-orange-400 font-semibold">{draft.risk_score}/100</span></div>
                    <div><span className="text-gray-500 block">Priority</span><span className="text-cyan-400 font-semibold">{draft.repair_priority}</span></div>
                    <div><span className="text-gray-500 block">Est. Cost</span><span className="text-white font-medium">{draft.estimated_repair_cost}</span></div>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingImage}
                className="w-full h-36 border-2 border-dashed border-white/20 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-cyan-500/40 hover:text-cyan-400 transition-all"
              >
                {uploadingImage ? <Loader size={24} className="animate-spin text-cyan-400" /> : <Camera size={24} />}
                <span className="text-sm">{uploadingImage ? 'Running Detection & Risk Agents...' : 'Upload Pothole Image for AI Analysis'}</span>
              </button>
            )}
          </div>

          {/* 2. District, Area & GIS Location */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                <MapPin size={16} className="text-cyan-400" /> 2. District, Area &amp; GIS Location
              </h3>
              <button
                type="button"
                onClick={captureGps}
                disabled={capturingGps}
                className="text-xs px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 flex items-center gap-1.5"
              >
                {capturingGps ? <Loader size={12} className="animate-spin" /> : <Crosshair size={12} />}
                {capturingGps ? 'Capturing...' : 'Capture GPS'}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">State *</label>
                <input
                  value={locForm.state}
                  onChange={e => setLocForm(p => ({ ...p, state: e.target.value }))}
                  className="input-field py-2.5 text-sm"
                  placeholder="e.g. Tamil Nadu"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 mb-1 block">District *</label>
                {!customDistrict && districts.length > 0 ? (
                  <select
                    value={locForm.district}
                    onChange={e => handleDistrictSelect(e.target.value)}
                    className="select-field py-2.5 text-sm"
                  >
                    {districts.map(d => (
                      <option key={d.district} value={d.district}>{d.district} ({d.state})</option>
                    ))}
                    <option value="__custom__">+ Enter Custom District</option>
                  </select>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={locForm.district}
                      onChange={e => setLocForm(p => ({ ...p, district: e.target.value }))}
                      className="input-field py-2.5 text-sm"
                      placeholder="Enter district"
                    />
                    {districts.length > 0 && (
                      <button type="button" onClick={() => setCustomDistrict(false)} className="text-xs text-cyan-400 px-2">List</button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs text-gray-400 mb-1 block">City / Municipality *</label>
                <input
                  value={locForm.municipality}
                  onChange={e => setLocForm(p => ({ ...p, municipality: e.target.value }))}
                  className="input-field py-2.5 text-sm"
                  placeholder="e.g. Coimbatore City Municipal Corporation"
                />
              </div>

              <div>
                <label className="text-xs text-gray-400 mb-1 block">Area / Locality *</label>
                {!customArea && selectedDistrictObj && selectedDistrictObj.areas.length > 0 ? (
                  <select
                    value={locForm.area}
                    onChange={e => handleAreaSelect(e.target.value)}
                    className="select-field py-2.5 text-sm"
                  >
                    {selectedDistrictObj.areas.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                    <option value="__custom__">+ Enter Custom Area</option>
                  </select>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={locForm.area}
                      onChange={e => setLocForm(p => ({ ...p, area: e.target.value }))}
                      className="input-field py-2.5 text-sm"
                      placeholder="e.g. Gandhipuram"
                    />
                    {selectedDistrictObj && selectedDistrictObj.areas.length > 0 && (
                      <button type="button" onClick={() => setCustomArea(false)} className="text-xs text-cyan-400 px-2">List</button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-400 mb-1 block">Road Name / Street Landmark *</label>
              <input
                value={locForm.road_name}
                onChange={e => setLocForm(p => ({ ...p, road_name: e.target.value }))}
                className="input-field py-2.5 text-sm"
                placeholder="e.g. 100 Feet Road near Cross Cut Junction"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">GPS Latitude (optional)</label>
                <input
                  value={locForm.latitude}
                  onChange={e => setLocForm(p => ({ ...p, latitude: e.target.value }))}
                  className="input-field py-2 text-xs font-mono"
                  placeholder="11.018300"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">GPS Longitude (optional)</label>
                <input
                  value={locForm.longitude}
                  onChange={e => setLocForm(p => ({ ...p, longitude: e.target.value }))}
                  className="input-field py-2 text-xs font-mono"
                  placeholder="76.968500"
                />
              </div>
            </div>

            <div>
              <p className="text-xs text-gray-500 mb-1.5">Click map to pin/adjust GPS coordinates:</p>
              <div className="rounded-xl overflow-hidden border border-white/10" style={{ height: '170px' }}>
                <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
                  <TileLayer
                    attribution='&copy; OpenStreetMap'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <RecenterMap center={mapCenter} />
                  <LocationPicker onPick={handleMapClick} />
                  {locForm.latitude && locForm.longitude && !isNaN(Number(locForm.latitude)) && !isNaN(Number(locForm.longitude)) && (
                    <Marker
                      position={[Number(locForm.latitude), Number(locForm.longitude)]}
                      icon={divIcon({
                        html: '<div style="background:#ef4444;width:14px;height:14px;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(239,68,68,0.8);"></div>',
                        iconSize: [14, 14],
                        className: '',
                      })}
                    />
                  )}
                </MapContainer>
              </div>
            </div>
          </div>

          {/* 3. Authority Mapping Agent */}
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                <Building2 size={16} className="text-cyan-400" /> 3. Authority Identification Agent
              </h3>
              <button
                type="button"
                onClick={() => setManualMode(m => !m)}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
              >
                <Edit3 size={12} /> {manualMode ? 'Use Matched Directory' : 'Enter Manually'}
              </button>
            </div>

            {authorityMatched && matchedAuthority && !manualMode ? (
              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-cyan-300 font-semibold flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Matched Authority
                  </span>
                  {matchedAuthority.is_demo === 1 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px]">
                      Demo Directory Entry
                    </span>
                  )}
                </div>
                <p className="text-white font-medium">{matchedAuthority.officer_name} — {matchedAuthority.officer_designation}</p>
                <p className="text-gray-300">{matchedAuthority.department}</p>
                <p className="text-gray-400">{matchedAuthority.municipality} ({matchedAuthority.area}, {matchedAuthority.district})</p>
                <p className="text-cyan-400 font-mono">{matchedAuthority.official_email}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {!authorityMatched && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                    No matching authority found for this district/area. Enter the recipient authority email manually below.
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    value={draft.recipient_name}
                    onChange={e => setDraft(p => ({ ...p, recipient_name: e.target.value }))}
                    className="input-field py-2 text-xs"
                    placeholder="Officer Name (optional)"
                  />
                  <input
                    value={draft.recipient_designation}
                    onChange={e => setDraft(p => ({ ...p, recipient_designation: e.target.value }))}
                    className="input-field py-2 text-xs"
                    placeholder="Designation (e.g. Municipal Engineer)"
                  />
                  <input
                    value={draft.recipient_department}
                    onChange={e => setDraft(p => ({ ...p, recipient_department: e.target.value }))}
                    className="input-field py-2 text-xs"
                    placeholder="Department"
                  />
                  <input
                    type="email"
                    value={draft.recipient_email}
                    onChange={e => setDraft(p => ({ ...p, recipient_email: e.target.value }))}
                    className="input-field py-2 text-xs"
                    placeholder="Official Recipient Email *"
                  />
                </div>
              </div>
            )}

            <button
              id="generate-complaint-btn"
              type="button"
              onClick={handleGeneratePreview}
              disabled={preparing || !analysis}
              className="btn-primary w-full flex items-center justify-center gap-2 py-3.5"
            >
              {preparing ? <Loader size={17} className="animate-spin" /> : <Sparkles size={17} />}
              {preparing ? 'Running Complaint Generation Agent...' : 'Generate Complaint & Preview Email'}
            </button>
          </div>
        </div>

        {/* Right Column: Email Preview Interface */}
        <div className="lg:col-span-6">
          {previewReady ? (
            <div className="glass-card p-6 space-y-4 animate-slide-up">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-white/10 pb-3">
                <h3 className="text-white font-semibold flex items-center gap-2">
                  <Mail size={18} className="text-cyan-400" /> Email Preview &amp; Confirmation
                </h3>
                <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Ref: {draft.preview_complaint_code}
                </span>
              </div>

              {/* Recipient info */}
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-gray-500 block mb-1">Recipient Officer / Designation</span>
                  <p className="text-white font-medium">{draft.recipient_name || 'Concerned Official'}</p>
                  <p className="text-gray-400">{draft.recipient_designation}</p>
                  <p className="text-gray-500">{draft.recipient_department}</p>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <label className="text-gray-500 block mb-1">Recipient Email *</label>
                  <input
                    type="email"
                    value={draft.recipient_email}
                    onChange={e => setDraft(p => ({ ...p, recipient_email: e.target.value }))}
                    className="input-field py-1.5 px-2.5 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Editable Subject */}
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Email Subject (Editable)</label>
                <input
                  value={draft.email_subject}
                  onChange={e => setDraft(p => ({ ...p, email_subject: e.target.value }))}
                  className="input-field py-2.5 text-sm font-medium"
                />
              </div>

              {/* AI Summary & Attachment Preview */}
              <div className="grid sm:grid-cols-3 gap-3 p-3 rounded-xl bg-white/5 border border-white/10 items-center">
                {analysis?.image_url && (
                  <img
                    src={getImageUrl(analysis.image_url)}
                    alt="Pothole attachment"
                    className="w-full h-24 object-cover rounded-lg border border-white/10"
                  />
                )}
                <div className={clsx('text-xs space-y-1', analysis?.image_url ? 'sm:col-span-2' : 'sm:col-span-3')}>
                  <p className="text-cyan-400 font-semibold">Attachment &amp; AI Risk Summary</p>
                  <p className="text-gray-300">
                    <strong>{analysis?.detected}</strong> · Severity: {draft.severity_score}/100 · Risk: {draft.risk_score}/100
                  </p>
                  <p className="text-gray-400">
                    Priority: <span className="text-orange-300">{draft.repair_priority}</span> · Cost: {draft.estimated_repair_cost}
                  </p>
                  <p className="text-gray-500 truncate">
                    📍 {locForm.road_name}, {locForm.area}, {locForm.district}
                  </p>
                </div>
              </div>

              {/* Editable Email Body */}
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Email Body (Editable)</label>
                <textarea
                  value={draft.email_body}
                  onChange={e => setDraft(p => ({ ...p, email_body: e.target.value }))}
                  rows={14}
                  className="input-field text-xs font-mono leading-relaxed"
                />
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  id="send-complaint-btn"
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitComplaint(true)}
                  className="btn-primary flex-1 flex items-center justify-center gap-2 py-3.5"
                >
                  {submitting ? <Loader size={17} className="animate-spin" /> : <Send size={17} />}
                  {submitting ? 'Dispatching...' : 'Send Complaint to Authority'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitComplaint(false)}
                  className="btn-secondary flex items-center justify-center gap-2 py-3.5 px-5 text-sm"
                >
                  <Save size={15} /> Save Draft
                </button>
              </div>
            </div>
          ) : (
            <div className="glass-card p-10 h-full flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mb-4">
                <Mail size={28} className="text-cyan-400" />
              </div>
              <h3 className="text-white font-semibold mb-2">Email Preview Ready After Generation</h3>
              <p className="text-gray-400 text-sm max-w-sm mb-4">
                Confirm the detected pothole image, select District &amp; Area, enter the Road Name, and click <strong>Generate Complaint &amp; Preview Email</strong> to review and edit the formal notice before sending.
              </p>
              <div className="text-xs text-gray-500 flex items-center gap-1.5">
                <MapIcon size={13} /> All submitted complaints are tracked with unique IDs and plotted on the GIS Complaint Map.
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
