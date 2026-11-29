import { useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import { divIcon } from 'leaflet';
import { AlertTriangle, Upload, MapPin, Calendar, Camera, CheckCircle, Loader, X } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import api from '../lib/api';
import toast from 'react-hot-toast';
import 'leaflet/dist/leaflet.css';

const HAZARD_TYPES = [
  { value: 'pothole', label: 'Pothole / Road Damage' },
  { value: 'accident', label: 'Traffic Accident' },
  { value: 'waterlogging', label: 'Waterlogging / Flooding' },
  { value: 'poor_lighting', label: 'Poor Lighting' },
  { value: 'roadblock', label: 'Roadblock / Obstruction' },
  { value: 'debris', label: 'Debris on Road' },
  { value: 'construction', label: 'Construction Zone' },
  { value: 'animal', label: 'Animal on Road' },
  { value: 'other', label: 'Other Hazard' },
];

const SEVERITIES = [
  { value: 'low', label: 'Low — Minor inconvenience', color: 'text-green-400' },
  { value: 'moderate', label: 'Moderate — Careful driving needed', color: 'text-yellow-400' },
  { value: 'high', label: 'High — Significant danger', color: 'text-orange-400' },
  { value: 'critical', label: 'Critical — Immediate attention required', color: 'text-red-400' },
];

function LocationPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) { onPick(e.latlng.lat, e.latlng.lng); }
  });
  return null;
}

export default function ReportIncidentPage() {
  const [form, setForm] = useState({
    hazardType: '', severity: '', description: '', locationAddress: '',
    latitude: '', longitude: '', incidentTime: new Date().toISOString().slice(0, 16),
  });
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [markerPos, setMarkerPos] = useState<[number, number] | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error('Image must be under 10MB'); return; }
    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleMapClick = (lat: number, lng: number) => {
    setMarkerPos([lat, lng]);
    setForm(prev => ({ ...prev, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }));
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.hazardType) errs.hazardType = 'Select a hazard type';
    if (!form.severity) errs.severity = 'Select severity level';
    if (!form.description || form.description.length < 10) errs.description = 'Description must be at least 10 characters';
    if (!form.locationAddress || form.locationAddress.length < 5) errs.locationAddress = 'Location address is required';
    if (!form.incidentTime) errs.incidentTime = 'Incident time is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v) fd.append(k === 'hazardType' ? 'hazardType' : k, v); });
      if (image) fd.append('image', image);

      await api.post('/incidents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setSuccess(true);
      toast.success('Incident reported successfully!');
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string }; status?: number } };
      if (apiErr?.response?.status === 409) {
        toast('A similar report exists in this area. Consider upvoting it instead.', { icon: '⚠️' });
      } else {
        toast.error(apiErr?.response?.data?.error || 'Failed to submit report');
      }
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-24 text-center animate-scale-in">
          <div className="w-20 h-20 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center mb-6">
            <CheckCircle size={36} className="text-green-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">Report Submitted!</h2>
          <p className="text-gray-400 max-w-md mb-8">
            Your incident report has been submitted and will be reviewed. Thank you for helping keep the community safe.
          </p>
          <div className="flex gap-4">
            <button onClick={() => setSuccess(false)} className="btn-primary">Submit Another Report</button>
            <a href="/my-reports" className="btn-secondary">View My Reports</a>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">Report Road Incident</h1>
        <p className="text-gray-400 text-sm">Help keep the community safe by reporting hazards</p>
      </div>

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-2 gap-6">
        {/* Left column */}
        <div className="space-y-5">
          {/* Hazard type */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-3">Hazard Type *</label>
            <div className="grid grid-cols-2 gap-2">
              {HAZARD_TYPES.map(ht => (
                <button type="button" key={ht.value}
                  onClick={() => { setForm(p => ({ ...p, hazardType: ht.value })); setErrors(p => ({ ...p, hazardType: '' })); }}
                  className={`p-2.5 text-xs rounded-xl border text-left transition-all duration-200 ${
                    form.hazardType === ht.value
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-cyan-300'
                      : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-white'
                  }`}>
                  {ht.label}
                </button>
              ))}
            </div>
            {errors.hazardType && <p className="text-red-400 text-xs mt-2">{errors.hazardType}</p>}
          </div>

          {/* Severity */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-3">Severity Level *</label>
            <div className="space-y-2">
              {SEVERITIES.map(sev => (
                <button type="button" key={sev.value}
                  onClick={() => { setForm(p => ({ ...p, severity: sev.value })); setErrors(p => ({ ...p, severity: '' })); }}
                  className={`w-full p-3 text-sm rounded-xl border text-left transition-all duration-200 ${
                    form.severity === sev.value
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-white/10 hover:border-white/20'
                  }`}>
                  <span className={sev.color}>{sev.label}</span>
                </button>
              ))}
            </div>
            {errors.severity && <p className="text-red-400 text-xs mt-2">{errors.severity}</p>}
          </div>

          {/* Description */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-2">Description *</label>
            <textarea
              value={form.description}
              onChange={e => { setForm(p => ({ ...p, description: e.target.value })); setErrors(p => ({ ...p, description: '' })); }}
              className={`input-field min-h-24 ${errors.description ? 'border-red-500/50' : ''}`}
              placeholder="Describe the hazard in detail — location, size, what you observed..."
              maxLength={1000}
            />
            <div className="flex justify-between mt-1">
              {errors.description ? <p className="text-red-400 text-xs">{errors.description}</p> : <span />}
              <span className="text-gray-500 text-xs">{form.description.length}/1000</span>
            </div>
          </div>

          {/* Time */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
              <Calendar size={14} /> Incident Date & Time *
            </label>
            <input type="datetime-local" value={form.incidentTime}
              onChange={e => setForm(p => ({ ...p, incidentTime: e.target.value }))}
              className={`input-field ${errors.incidentTime ? 'border-red-500/50' : ''}`}
              max={new Date().toISOString().slice(0, 16)}
            />
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Location */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
              <MapPin size={14} /> Location *
            </label>
            <input value={form.locationAddress}
              onChange={e => { setForm(p => ({ ...p, locationAddress: e.target.value })); setErrors(p => ({ ...p, locationAddress: '' })); }}
              className={`input-field mb-3 ${errors.locationAddress ? 'border-red-500/50' : ''}`}
              placeholder="Enter street address or landmark"
            />
            {errors.locationAddress && <p className="text-red-400 text-xs mb-2">{errors.locationAddress}</p>}
            <p className="text-gray-500 text-xs mb-2">Or click on the map to pin the location:</p>
            <div className="rounded-xl overflow-hidden" style={{ height: '220px' }}>
              <MapContainer center={[40.7128, -74.006]} zoom={12} style={{ height: '100%', width: '100%' }}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <LocationPicker onPick={handleMapClick} />
                {markerPos && (
                  <Marker position={markerPos}
                    icon={divIcon({ html: '<div style="background:#06b6d4;width:14px;height:14px;border-radius:50%;border:3px solid white;box-shadow:0 0 8px rgba(6,182,212,0.6);"></div>', iconSize: [14, 14], className: '' })} />
                )}
              </MapContainer>
            </div>
            {markerPos && (
              <p className="text-cyan-400 text-xs mt-1">
                📍 Pinned: {markerPos[0].toFixed(4)}, {markerPos[1].toFixed(4)}
              </p>
            )}
          </div>

          {/* Photo upload */}
          <div className="glass-card p-5">
            <label className="block text-sm font-medium text-gray-300 mb-2 flex items-center gap-2">
              <Camera size={14} /> Photo Evidence <span className="text-gray-500">(optional)</span>
            </label>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleImageChange} className="hidden" />

            {imagePreview ? (
              <div className="relative">
                <img src={imagePreview} alt="Preview" className="w-full h-40 object-cover rounded-xl" />
                <button type="button" onClick={() => { setImage(null); setImagePreview(''); }}
                  className="absolute top-2 right-2 p-1 bg-red-500/80 rounded-full text-white hover:bg-red-500">
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()}
                className="w-full h-32 border-2 border-dashed border-white/20 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-cyan-500/40 hover:text-cyan-400 transition-all duration-200">
                <Upload size={24} />
                <span className="text-sm">Click to upload image</span>
                <span className="text-xs">JPG, PNG, WebP — max 10MB</span>
              </button>
            )}
          </div>

          {/* Submit */}
          <button id="report-submit" type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2 py-4 text-base">
            {loading ? (
              <><Loader size={18} className="animate-spin" /> Submitting Report...</>
            ) : (
              <><AlertTriangle size={18} /> Submit Incident Report</>
            )}
          </button>

          <p className="text-gray-500 text-xs text-center">
            Your report will be reviewed and may be visible to other community members. Do not submit false or misleading reports.
          </p>
        </div>
      </form>
    </DashboardLayout>
  );
}
