import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Upload, CheckCircle, AlertTriangle, X, Info, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import api from '../lib/api';
import type { VisionAnalysis } from '../types';
import { clsx } from 'clsx';

const SEVERITY_CLASSES: Record<string, string> = {
  low: 'severity-low',
  moderate: 'severity-moderate',
  high: 'severity-high',
  critical: 'severity-critical',
};

export default function RoadAnalyzerPage() {
  const navigate = useNavigate();
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VisionAnalysis | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const handleFile = (file: File) => {
    if (file.size > 15 * 1024 * 1024) { setError('Image must be under 15MB'); return; }
    setImage(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setError('');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleFile(file);
  };

  const analyze = async () => {
    if (!image) return;
    setLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', image);
      const res = await api.post('/vision/analyze', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(res.data);
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Analysis failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setPreview('');
    setResult(null);
    setError('');
  };

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">Vision Road Hazard Analyzer</h1>
        <p className="text-gray-400 text-sm">Upload a road image for AI-assisted hazard detection</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upload area */}
        <div className="space-y-4">
          <div className="glass-card p-5">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} className="hidden" />

            {preview ? (
              <div className="relative">
                <img src={preview} alt="Road image" className="w-full max-h-80 object-cover rounded-xl" />
                <button onClick={reset} className="absolute top-2 right-2 p-2 bg-red-500/80 rounded-full text-white hover:bg-red-500 transition-colors">
                  <X size={14} />
                </button>
                <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded-lg">
                  {image?.name} ({((image?.size || 0) / 1024 / 1024).toFixed(1)}MB)
                </div>
              </div>
            ) : (
              <div
                ref={dropRef}
                onDrop={handleDrop}
                onDragOver={e => e.preventDefault()}
                onClick={() => fileRef.current?.click()}
                className="h-64 border-2 border-dashed border-white/20 rounded-xl flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-cyan-500/50 hover:bg-white/3 transition-all duration-200"
              >
                <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 flex items-center justify-center">
                  <Camera size={28} className="text-cyan-400" />
                </div>
                <div className="text-center">
                  <p className="text-white font-medium">Drop road image here</p>
                  <p className="text-gray-400 text-sm mt-1">or click to browse</p>
                  <p className="text-gray-500 text-xs mt-2">JPG, PNG, WebP · Max 15MB</p>
                </div>
                <Upload size={16} className="text-gray-500" />
              </div>
            )}
          </div>

          {preview && !loading && !result && (
            <button id="analyze-btn" onClick={analyze} className="btn-primary w-full flex items-center justify-center gap-2 py-4">
              <Camera size={18} /> Analyze for Hazards
            </button>
          )}

          {loading && (
            <div className="glass-card p-8 text-center">
              <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-3 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" style={{ borderWidth: 3 }} />
                <div>
                  <p className="text-white font-medium">Analyzing Image...</p>
                  <p className="text-gray-400 text-sm mt-1">AI is examining road conditions</p>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="glass-card p-4 border-red-500/30">
              <div className="flex items-center gap-2 text-red-400 text-sm">
                <AlertTriangle size={16} /><span>{error}</span>
              </div>
            </div>
          )}

          {/* Tips */}
          <div className="glass-card p-5">
            <h3 className="text-white font-medium text-sm mb-3 flex items-center gap-2">
              <Info size={14} className="text-cyan-400" /> Tips for Better Analysis
            </h3>
            <ul className="space-y-2 text-gray-400 text-xs">
              <li>• Use clear, well-lit road images</li>
              <li>• Capture the hazard from a safe distance</li>
              <li>• Avoid blurry or obscured images</li>
              <li>• Include road markings and surroundings when possible</li>
            </ul>
          </div>
        </div>

        {/* Results */}
        <div>
          {result ? (
            <div className="space-y-4 animate-slide-up">
              {/* Mode badge */}
              <div className={clsx(
                'flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium',
                result.mode === 'ai_powered'
                  ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400'
                  : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
              )}>
                {result.mode === 'ai_powered' ? <CheckCircle size={12} /> : <Info size={12} />}
                {result.mode === 'ai_powered' ? 'AI-Powered Analysis' : '⚠️ Demo Mode'}
              </div>

              {/* Main result */}
              <div className="glass-card p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-white font-bold text-lg">{result.detected}</h3>
                    <div className="flex items-center gap-3 mt-2">
                      <span className={`text-xs px-2 py-1 rounded-full ${SEVERITY_CLASSES[result.severity]}`}>
                        {result.severity.charAt(0).toUpperCase() + result.severity.slice(1)} Risk
                      </span>
                      {result.confidence && (
                        <span className="text-gray-400 text-xs">
                          {result.confidence}% confidence
                        </span>
                      )}
                    </div>
                  </div>
                  {result.hazard_type ? (
                    <AlertTriangle size={28} className="text-orange-400" />
                  ) : (
                    <CheckCircle size={28} className="text-green-400" />
                  )}
                </div>

                <p className="text-gray-300 text-sm leading-relaxed mb-4">{result.description}</p>

                {/* Risk & Repair Assessment Metrics */}
                {(result.severity_score !== undefined || result.risk_score !== undefined) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4 p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs">
                    <div>
                      <span className="text-gray-500 block">Severity Score</span>
                      <span className="text-white font-semibold">{result.severity_score ?? '--'}/100</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Risk Score</span>
                      <span className="text-orange-400 font-semibold">{result.risk_score ?? '--'}/100</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Repair Priority</span>
                      <span className="text-cyan-400 font-semibold">{result.repair_priority ?? 'P2 - High'}</span>
                    </div>
                    {result.estimated_repair_cost && (
                      <div>
                        <span className="text-gray-500 block">Est. Repair Cost</span>
                        <span className="text-white font-medium">{result.estimated_repair_cost}</span>
                      </div>
                    )}
                    {result.suggested_urgency && (
                      <div className="col-span-2">
                        <span className="text-gray-500 block">Suggested Urgency</span>
                        <span className="text-amber-300 font-medium">{result.suggested_urgency}</span>
                      </div>
                    )}
                  </div>
                )}

                {result.recommendations?.length > 0 && (
                  <div>
                    <p className="text-gray-400 text-xs font-medium uppercase tracking-wider mb-2">Recommendations</p>
                    <ul className="space-y-2">
                      {result.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                          <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
                          {rec}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Report to Authority CTA */}
              {result.hazard_type && (
                <div className="glass-card p-5 border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 to-teal-500/5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <h4 className="text-white font-semibold text-sm flex items-center gap-2">
                        <ShieldAlert size={16} className="text-cyan-400" />
                        Smart Pothole Complaint &amp; Authority Email Agent
                      </h4>
                      <p className="text-gray-400 text-xs mt-1">
                        Submit a formal road damage complaint with this photo, AI risk scores, GPS location, and auto-mapped authority email.
                      </p>
                    </div>
                    <button
                      id="report-to-authority-btn"
                      onClick={() => navigate('/pothole-complaint', { state: { analysis: result } })}
                      className="btn-primary flex items-center gap-2 py-2.5 px-4 text-sm whitespace-nowrap"
                    >
                      <Send size={15} /> Report to Authority
                    </button>
                  </div>
                </div>
              )}

              {/* Disclaimer */}
              <div className="glass-card p-4 border-amber-500/20">
                <div className="flex items-start gap-2 text-xs">
                  <Info size={12} className="text-amber-400 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1 text-amber-400/80">
                    <p>{result.disclaimer}</p>
                    <p className="text-gray-500">{result.legal_notice}</p>
                  </div>
                </div>
              </div>

              <button onClick={reset} className="btn-secondary w-full flex items-center justify-center gap-2">
                <RefreshCw size={16} /> Analyze Another Image
              </button>
            </div>
          ) : !loading && (
            <div className="glass-card p-8 h-full flex flex-col items-center justify-center text-center">
              <div className="w-20 h-20 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mb-4">
                <Camera size={32} className="text-purple-400" />
              </div>
              <h3 className="text-white font-semibold mb-2">Vision Analysis Ready</h3>
              <p className="text-gray-400 text-sm max-w-xs">
                Upload a road image to receive AI-assisted hazard detection and safety recommendations.
              </p>
              <div className="mt-6 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 text-xs max-w-xs">
                Analysis is for informational purposes only and does not replace professional road inspection.
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
